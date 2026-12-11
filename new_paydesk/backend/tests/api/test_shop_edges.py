"""Route-level shop regressions with real seeded sessions and SQLite state."""
from contextlib import closing
import hashlib
import time

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.db import connect_db
from app.core.locks import write_lock, write_tx
from app.core.migrate import migrate
from app.main import create_app


@pytest.fixture
def seeded_client(tmp_path):
    settings = Settings(db_path=tmp_path / 'shops.sqlite3')
    with closing(connect_db(settings.db_path)) as connection:
        migrate(connection)
        with write_lock, write_tx(connection):
            connection.execute("INSERT INTO users (id, username, name, password_hash, role, status, created_at) VALUES ('manager', '店长', '店长', 'unused', 'manager', 'approved', 1)")
            connection.execute('INSERT INTO sessions VALUES (?, ?, ?, ?)',
                               (hashlib.sha256(b'route-test-session').hexdigest(), 'manager', 'route-test-csrf', int(time.time()) + 3600))
            for identifier in ('shop-a', 'shop-b'):
                connection.execute("INSERT INTO shops (id,name,created_at) VALUES (?,?,1)", (identifier, identifier))
    with TestClient(create_app(settings)) as client:
        client.cookies.set('paydesk_session', 'route-test-session', path='/api')
        client.headers['X-CSRF-Token'] = 'route-test-csrf'
        yield client


@pytest.mark.parametrize(('method', 'path', 'payload', 'status'), [
    ('get', '/shops', None, 200),
    ('post', '/shops', {'name': '新店', 'version': 0}, 201),
    ('patch', '/shops/shop-a', {'name': '改名', 'version': 1}, 200),
    ('post', '/shops/shop-a/disable', {'version': 1}, 200),
    ('post', '/shops/missing/enable', {'version': 1}, 404),
    ('get', '/shift-slots', None, 200),
    ('get', '/time', None, 200),
    ('get', '/settings/payroll-defaults', None, 200),
    ('put', '/settings/payroll-defaults', {'version': 0, 'rateBp': 0, 'adCents': {'morning': 0, 'afternoon': 0, 'evening': 0, 'overnight': 0}}, 200),
    ('get', '/shops/shop-a/settings', None, 200),
    ('put', '/shops/shop-a/settings', {'version': 0, 'rateBp': None, 'adCents': {'morning': None, 'afternoon': None, 'evening': None, 'overnight': None}}, 200),
    ('get', '/audit-logs', None, 200),
])
def test_seeded_shop_routes_use_real_business_handlers(seeded_client, method, path, payload, status):
    response = seeded_client.request(method, '/api/v1' + path, **({'json': payload} if payload else {}))
    assert response.status_code == status, response.text


def test_shop_change_rolls_back_when_audit_insert_fails(seeded_client):
    with closing(connect_db(seeded_client.app.state.settings.db_path)) as connection:
        with write_lock, write_tx(connection):
            connection.execute("CREATE TRIGGER fail_audit BEFORE INSERT ON audit_logs BEGIN SELECT RAISE(ABORT, 'audit unavailable'); END")
    with TestClient(seeded_client.app, raise_server_exceptions=False) as failing_client:
        failing_client.cookies.update(seeded_client.cookies)
        failing_client.headers.update(seeded_client.headers)
        assert failing_client.patch('/api/v1/shops/shop-a', json={'name': 'must roll back', 'version': 1}).status_code == 500
    with closing(connect_db(seeded_client.app.state.settings.db_path)) as connection:
        row = connection.execute("SELECT name,version FROM shops WHERE id='shop-a'").fetchone()
        assert tuple(row) == ('shop-a', 1)


def test_shop_and_payroll_changes_preserve_historical_snapshots(seeded_client):
    with closing(connect_db(seeded_client.app.state.settings.db_path)) as connection:
        with write_lock, write_tx(connection):
            connection.execute('''INSERT INTO schedules (id,date,slot,employee_id,shop_ids_json,created_at,updated_at)
                VALUES ('frozen-shift','2026-01-01','morning','manager','["shop-a"]',1,1)''')
            connection.execute('''INSERT INTO payroll_inputs (shift_id,rate_bp,ad_cents,version,actor_id,updated_at)
                VALUES ('frozen-shift',6200,123,1,'manager',1)''')
            connection.execute('''INSERT INTO payroll_snapshots (shift_id,employee_id,date,slot,revision,source_hash,
                input_version,amount_cents,snapshot_json,actor_id,reason,created_at)
                VALUES ('frozen-shift','manager','2026-01-01','morning',1,'frozen-source',1,9876,
                '{"name":"历史姓名","rateBp":6200}','manager','已公布',1)''')
            connection.execute('''INSERT INTO proof_files (id,shift_id,shop_id,phase,uploader_id,content_hash,
                content_type,extension,size,created_at) VALUES ('frozen-proof','frozen-shift','shop-a','start',
                'manager','frozen-content','image/png','png',123,1)''')
        before = {table: [dict(row) for row in connection.execute('SELECT * FROM ' + table)]
                  for table in ('schedules', 'payroll_inputs', 'payroll_snapshots', 'proof_files')}
    assert seeded_client.post('/api/v1/shops/shop-a/disable', json={'version': 1}).status_code == 200
    defaults = {'version': 0, 'rateBp': 9000, 'adCents': {'morning': 1, 'afternoon': 2, 'evening': 3, 'overnight': 4}}
    assert seeded_client.put('/api/v1/settings/payroll-defaults', json=defaults).status_code == 200
    assert seeded_client.put('/api/v1/shops/shop-a/settings', json=defaults).status_code == 200
    assert seeded_client.put('/api/v1/shops/shop-a/settings', json={
        'version': 1, 'rateBp': None,
        'adCents': {'morning': None, 'afternoon': None, 'evening': None, 'overnight': None},
    }).status_code == 200
    with closing(connect_db(seeded_client.app.state.settings.db_path)) as connection:
        after = {table: [dict(row) for row in connection.execute('SELECT * FROM ' + table)] for table in before}
        assert after == before
        assert connection.execute('PRAGMA foreign_key_check').fetchall() == []


def test_audit_cursor_orders_by_time_then_id_and_rejects_changed_filters(seeded_client):
    with closing(connect_db(seeded_client.app.state.settings.db_path)) as connection:
        with write_lock, write_tx(connection):
            for timestamp in (30, 10, 30, 20):
                connection.execute('''INSERT INTO audit_logs
                    (actor_id,action,target_type,target_id,created_at) VALUES ('manager','shop.test','shop','shop-a',?)''',
                    (timestamp,))
    first = seeded_client.get('/api/v1/audit-logs', params={'action': 'shop.test', 'limit': 2})
    assert first.status_code == 200
    assert [item['id'] for item in first.json()['items']] == [3, 1]
    cursor = first.json()['nextCursor']
    second = seeded_client.get('/api/v1/audit-logs', params={'action': 'shop.test', 'limit': 2, 'cursor': cursor})
    assert [item['id'] for item in second.json()['items']] == [4, 2]
    assert second.json()['nextCursor'] is None
    changed = seeded_client.get('/api/v1/audit-logs', params={'action': 'different', 'cursor': cursor})
    assert changed.status_code == 422 and changed.json()['error']['code'] == 'VALIDATION_ERROR'
    corrupt = seeded_client.get('/api/v1/audit-logs', params={'action': 'shop.test', 'cursor': '!' + cursor})
    assert corrupt.status_code == 422


def test_simultaneous_settings_updates_have_one_version_winner(seeded_client):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier
    barrier = Barrier(2)
    def update(rate):
        barrier.wait(timeout=10)
        return seeded_client.put('/api/v1/shops/shop-a/settings', json={
            'version': 0, 'rateBp': rate,
            'adCents': {'morning': None, 'afternoon': None, 'evening': None, 'overnight': None},
        })
    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(pool.map(update, (5000, 7000)))
    assert sorted(response.status_code for response in responses) == [200, 409]
    winner = next(response for response in responses if response.status_code == 200).json()
    assert winner['version'] == 1
    stored = seeded_client.get('/api/v1/shops/shop-a/settings').json()
    assert stored['rateBp'] == winner['rateBp'] and stored['version'] == 1
