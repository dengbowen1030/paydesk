"""Real transactional acceptance tests for employee shift changes."""
import json
import time
from datetime import datetime, timedelta, timezone
from uuid import uuid4

import pytest

from m1_helpers import create_user, db_rows, login


def seed(client):
    users = [create_user(client, name) for name in ('甲员工', '乙员工', '丙员工')]
    day = (datetime.now(timezone(timedelta(hours=8))) + timedelta(days=5)).date().isoformat()
    for shop in ('a', 'b', 'c'):
        db_rows(client, "INSERT INTO shops(id,name,created_at) VALUES (?,?,?)", (shop, shop, int(time.time())))
    for sid, user, shops in [('source', users[0], ['a', 'b']), ('target', users[1], ['c'])]:
        db_rows(client, 'INSERT INTO schedules(id,date,slot,employee_id,shop_ids_json,created_at,updated_at) VALUES (?,?,?,?,?,?,?)',
                (sid, day, 'morning', user['id'], json.dumps(shops), int(time.time()), int(time.time())))
    from app.services.public_weeks import week_range
    manager_id=db_rows(client,"SELECT id FROM users WHERE role='manager' LIMIT 1")[0]["id"]
    for offset in (0,7):
        published_day=(datetime.fromisoformat(day)+timedelta(days=offset)).date().isoformat()
        db_rows(client,"INSERT OR IGNORE INTO schedule_public_weeks VALUES(?,?,?)",(week_range(published_day)[0],int(time.time()),manager_id))
    return users, day


def change(client, kind='transfer', shops=None, recipient=None, **extra):
    body = dict(kind=kind, sourceId='source', sourceVersion=1, shopIds=shops or ['a', 'b'], reason='调整安排')
    if recipient:
        body['recipientId'] = recipient
    body.update(extra)
    return client.post('/api/v1/shift-changes', json=body, headers={'X-Request-Id': str(uuid4())})


def respond(client, rid, action='accept', key=None, version=1):
    return client.post(f'/api/v1/shift-changes/{rid}/{action}', json={'version': version, 'reason': '确认安排'},
                       headers={'X-Request-Id': key or str(uuid4())})


def assert_error(response, status, code):
    assert response.status_code == status, response.text
    assert response.json()['error']['code'] == code


def test_withdraw_keeps_frozen_snapshot_and_soft_cancels(client, manager):
    seed(client)
    login(client, '甲员工')
    response = change(client, 'withdraw')
    assert response.status_code == 201, response.text
    item = response.json()['request']
    assert item['status'] == 'completed' and item['resolvedAt'].endswith('+08:00')
    assert item['source']['shopIds'] == ['a', 'b'] and item['source']['status'] == 'active'
    row = db_rows(client, "SELECT * FROM schedules WHERE id='source'")[0]
    assert row['status'] == 'cancelled' and json.loads(row['shop_ids_json']) == ['a', 'b']
    assert len(db_rows(client, 'SELECT * FROM schedule_history')) == 1
    assert [e['action'] for e in item['events']] == ['create', 'applied']


def test_transfer_merges_target_and_accept_replay_is_identical(client, manager):
    users, _ = seed(client)
    login(client, '甲员工')
    response = change(client, recipient=users[1]['id'])
    assert response.status_code == 201, response.text
    rid = response.json()['request']['id']
    assert_error(respond(client, rid), 403, 'FORBIDDEN')
    login(client, '乙员工')
    key = str(uuid4())
    accepted = respond(client, rid, key=key)
    assert accepted.status_code == 200, accepted.text
    assert accepted.json()['request']['status'] == 'completed'
    assert respond(client, rid, key=key).json() == accepted.json()
    assert_error(respond(client, rid, key=key, version=2), 409, 'VERSION_CONFLICT')
    assert_error(respond(client, rid), 409, 'SHIFT_CHANGE_CONFLICT')
    rows = db_rows(client, 'SELECT * FROM schedules ORDER BY id')
    assert rows[0]['status'] == 'cancelled'
    assert set(json.loads(rows[1]['shop_ids_json'])) == {'a', 'b', 'c'}
    assert rows[1]['version'] == 2


@pytest.mark.parametrize('mutation', [
    "UPDATE schedules SET version=version+1 WHERE id='source'",
    "UPDATE schedules SET version=version+1 WHERE id='target'",
    "UPDATE schedules SET work_started=1 WHERE id='source'",
    "UPDATE schedules SET status='cancelled' WHERE id='target'",
    "UPDATE shops SET status='inactive' WHERE id='a'",
    "UPDATE users SET status='disabled' WHERE name='甲员工'",
    "UPDATE users SET role='manager' WHERE name='甲员工'",
    "UPDATE schedules SET shop_ids_json='[\"a\",\"c\"]' WHERE id='target'",
])
def test_accept_stale_commits_invalid_and_idempotency(client, manager, mutation):
    users, _ = seed(client)
    login(client, '甲员工')
    response = change(client, kind='swap', recipient=users[1]['id'], targetId='target', targetVersion=1, targetShopIds=['c'])
    assert response.status_code == 201, response.text
    rid = response.json()['request']['id']
    db_rows(client, mutation)
    login(client, '乙员工')
    overview = client.get('/api/v1/shift-changes').json()
    assert overview['items'][0]['staleReason']
    before = db_rows(client, 'SELECT * FROM schedules ORDER BY id')
    key = str(uuid4())
    response = respond(client, rid, key=key)
    assert response.status_code == 200, response.text
    item = response.json()['request']
    assert item['status'] == 'invalid' and item['responseReason'] and item['version'] == 2
    assert item['events'][-1]['action'] == 'invalid'
    assert respond(client, rid, key=key).json() == response.json()
    assert db_rows(client, 'SELECT * FROM schedules ORDER BY id') == before
    assert db_rows(client, 'SELECT status FROM shift_requests')[0]['status'] == 'invalid'
    assert db_rows(client, "SELECT * FROM audit_logs WHERE action='shift_change.invalid'")


def test_same_slot_swap_final_assignments_and_pending_conflict(client, manager):
    users, _ = seed(client)
    login(client, '甲员工')
    response = change(client, kind='swap', recipient=users[1]['id'], shops=['a'], targetId='target', targetVersion=1, targetShopIds=['c'])
    assert response.status_code == 201, response.text
    assert_error(change(client, 'withdraw'), 409, 'SHIFT_CHANGE_CONFLICT')
    login(client, '乙员工')
    assert_error(change(client, 'withdraw', sourceId='target', shops=['c']), 409, 'SHIFT_CHANGE_CONFLICT')
    accepted = respond(client, response.json()['request']['id'])
    assert accepted.status_code == 200, accepted.text
    rows = db_rows(client, 'SELECT * FROM schedules ORDER BY id')
    assert set(json.loads(rows[0]['shop_ids_json'])) == {'b', 'c'}
    assert json.loads(rows[1]['shop_ids_json']) == ['a']
    assert [row['version'] for row in rows] == [2, 2]


@pytest.mark.parametrize('source_shops,target_shops', [(['a'], ['c']), (['b'], ['a'])])
def test_same_slot_swap_rejects_either_selection_of_a_shared_shop(client, manager, source_shops, target_shops):
    users, _ = seed(client)
    db_rows(client, "UPDATE schedules SET shop_ids_json='[\"a\",\"c\"]' WHERE id='target'")
    before = db_rows(client, 'SELECT * FROM schedules ORDER BY id')
    login(client, users[0]['name'])
    response = change(client, kind='swap', shops=source_shops, recipient=users[1]['id'],
                      targetId='target', targetVersion=1, targetShopIds=target_shops)
    assert_error(response, 422, 'VALIDATION_ERROR')
    assert db_rows(client, 'SELECT * FROM schedules ORDER BY id') == before
    assert db_rows(client, 'SELECT * FROM shift_requests') == []
    assert db_rows(client, 'SELECT * FROM idempotency_keys') == []


def test_query_role_filter_and_colleagues_safe_projection(client, manager):
    users, _ = seed(client)
    login(client, '甲员工')
    response = change(client, recipient=users[1]['id'])
    assert response.status_code == 201, response.text
    result = client.get('/api/v1/shift-changes?status=pending&kind=transfer')
    assert result.status_code == 200
    assert len(result.json()['items']) == 1
    assert result.json()['myEligibleShifts'] == []
    assert all(set(p) == {'id', 'name'} for p in result.json()['colleagues'])
    targets = client.get(f"/api/v1/shift-changes/colleagues/{users[1]['id']}/shifts")
    assert targets.status_code == 200 and len(targets.json()['items']) == 1
    assert all(k not in result.text + targets.text for k in ['wageDisplay', 'historyWages', 'historyDigest', 'legacyEmployeeId'])
    assert_error(client.get(f"/api/v1/shift-changes/colleagues/{users[0]['id']}/shifts"), 422, 'VALIDATION_ERROR')
    login(client, '丙员工')
    assert client.get('/api/v1/shift-changes').json()['items'] == []


@pytest.mark.parametrize('action,name,status', [('cancel', '甲员工', 'cancelled'), ('reject', '乙员工', 'rejected')])
def test_cancel_reject_and_creation_idempotency(client, manager, action, name, status):
    users, _ = seed(client)
    login(client, '甲员工')
    key = str(uuid4())
    body = dict(kind='transfer', sourceId='source', sourceVersion=1, shopIds=['a'], recipientId=users[1]['id'], reason='转班')
    first = client.post('/api/v1/shift-changes', json=body, headers={'X-Request-Id': key})
    assert first.status_code == 201, first.text
    assert client.post('/api/v1/shift-changes', json=body, headers={'X-Request-Id': key}).json() == first.json()
    rid = first.json()['request']['id']
    assert_error(respond(client, rid, 'cancel', key=key), 409, 'VERSION_CONFLICT')
    login(client, name)
    assert_error(respond(client, rid, action, version=2), 409, 'VERSION_CONFLICT')
    key = str(uuid4())
    response = respond(client, rid, action, key=key)
    assert response.status_code == 200 and response.json()['request']['status'] == status
    assert respond(client, rid, action, key=key).json() == response.json()
    assert db_rows(client, "SELECT version FROM schedules WHERE id='source'")[0]['version'] == 1


def seat_fixture(client, users, day):
    db_rows(client, 'INSERT INTO grab_plans(id,name,start_date,end_date,rounds_json,cells_json,version,created_at) VALUES (?,?,?,?,?,?,?,?)',
            ('plan', '占位追踪', day, day, '[]', '[]', 1, int(time.time())))
    for sid, owner, shops in [('source', users[0], ['a', 'b']), ('target', users[1], ['c'])]:
        db_rows(client, 'INSERT INTO grab_units(plan_id,employee_id,date,slot,round_number,schedule_id,shop_ids_json,created_at) VALUES (?,?,?,?,?,?,?,?)',
                ('plan', owner['id'], day, 'morning', 1, sid, json.dumps(shops), int(time.time())))
        unit = db_rows(client, 'SELECT id FROM grab_units WHERE schedule_id=?', (sid,))[0]['id']
        for shop in shops:
            db_rows(client, 'INSERT INTO grab_seats(unit_id,shop_id,schedule_id,employee_id) VALUES (?,?,?,?)', (unit, shop, sid, owner['id']))


def test_partial_then_full_withdraw_retires_seats_and_releases_charge(client, manager):
    users, day = seed(client)
    seat_fixture(client, users, day)
    login(client, '甲员工')
    response = change(client, 'withdraw', shops=['a'])
    assert response.status_code == 201, response.text
    seats = db_rows(client, "SELECT shop_id,retired,charge_quota FROM grab_seats WHERE schedule_id='source' ORDER BY shop_id")
    assert seats == [{'shop_id': 'a', 'retired': 1, 'charge_quota': 0}, {'shop_id': 'b', 'retired': 0, 'charge_quota': 1}]
    response = change(client, 'withdraw', shops=['b'], sourceVersion=2)
    assert response.status_code == 201, response.text
    assert db_rows(client, "SELECT SUM(charge_quota) AS charged FROM grab_seats WHERE schedule_id='source'")[0]['charged'] == 0
    assert db_rows(client, "SELECT SUM(retired) AS retired FROM grab_seats WHERE schedule_id='source'")[0]['retired'] == 2


@pytest.mark.parametrize('kind', ['transfer', 'swap'])
def test_transferred_seats_remain_live_and_each_moves_once_without_quota(client, manager, kind):
    users, day = seed(client)
    seat_fixture(client, users, day)
    login(client, '甲员工')
    extra = dict(targetId='target', targetVersion=1, targetShopIds=['c']) if kind == 'swap' else {}
    response = change(client, kind, recipient=users[1]['id'], **extra)
    assert response.status_code == 201, response.text
    login(client, '乙员工')
    accepted = respond(client, response.json()['request']['id'])
    assert accepted.status_code == 200, accepted.text
    seats = db_rows(client, 'SELECT * FROM grab_seats ORDER BY shop_id')
    assert len(seats) == 3 and [seat['retired'] for seat in seats] == [0, 0, 0]
    assert [(seat['schedule_id'], seat['employee_id'], seat['charge_quota']) for seat in seats[:2]] == [('target', users[1]['id'], 0)] * 2
    assert (seats[2]['schedule_id'], seats[2]['employee_id'], seats[2]['charge_quota']) == (
        ('source', users[0]['id'], 0) if kind == 'swap' else ('target', users[1]['id'], 1))


@pytest.mark.parametrize('mutation,code', [
    ("UPDATE schedules SET version=2 WHERE id='source'", 'VERSION_CONFLICT'),
    ("UPDATE schedules SET work_started=1 WHERE id='source'", 'SCHEDULE_LOCKED'),
    ("UPDATE schedules SET status='cancelled' WHERE id='source'", 'SHIFT_CHANGE_NOT_ELIGIBLE'),
    ("UPDATE schedules SET date='2000-01-01' WHERE id='source'", 'SHIFT_CHANGE_NOT_ELIGIBLE'),
])
def test_ineligible_creation_leaves_no_application(client, manager, mutation, code):
    seed(client)
    db_rows(client, mutation)
    login(client, '甲员工')
    assert_error(change(client, 'withdraw'), 409, code)
    assert db_rows(client, 'SELECT * FROM shift_requests') == []
    assert db_rows(client, 'SELECT * FROM idempotency_keys') == []


def test_create_validates_owner_subset_recipient_and_target(client, manager):
    users, _ = seed(client)
    login(client, '丙员工')
    assert_error(change(client, 'withdraw'), 403, 'FORBIDDEN')
    login(client, '甲员工')
    assert_error(change(client, 'withdraw', shops=['c']), 422, 'VALIDATION_ERROR')
    assert_error(change(client, recipient=users[0]['id']), 422, 'VALIDATION_ERROR')
    assert_error(change(client, recipient='missing'), 422, 'VALIDATION_ERROR')
    assert_error(change(client, kind='swap', recipient=users[2]['id'], targetId='target', targetVersion=1, targetShopIds=['c']), 422, 'VALIDATION_ERROR')
    assert_error(change(client, kind='swap', recipient=users[1]['id'], targetId='target', targetVersion=2, targetShopIds=['c']), 409, 'VERSION_CONFLICT')
    db_rows(client, "UPDATE schedules SET work_started=1 WHERE id='target'")
    assert_error(change(client, kind='swap', recipient=users[1]['id'], targetId='target', targetVersion=1, targetShopIds=['c']), 409, 'SCHEDULE_LOCKED')
    assert_error(change(client, recipient=users[1]['id']), 409, 'SCHEDULE_CONFLICT')


def test_accept_at_exact_start_commits_invalid(client, manager, monkeypatch):
    from app.services import shift_changes
    users, day = seed(client)
    login(client, '甲员工')
    response = change(client, recipient=users[1]['id'])
    assert response.status_code == 201, response.text
    login(client, '乙员工')
    starts = datetime.fromisoformat(day).replace(hour=6, tzinfo=timezone(timedelta(hours=8))).timestamp()
    # Replace just the service clock: session expiry continues to use real time.
    from types import SimpleNamespace
    monkeypatch.setattr(shift_changes, 'time', SimpleNamespace(time=lambda: starts))
    accepted = respond(client, response.json()['request']['id'])
    assert accepted.status_code == 200, accepted.text
    assert accepted.json()['request']['status'] == 'invalid'
    assert '开班' in accepted.json()['request']['responseReason']


def test_concurrent_confirmation_changes_schedule_once(client, manager):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier
    from fastapi.testclient import TestClient
    users, _ = seed(client)
    login(client, '甲员工')
    response = change(client, recipient=users[1]['id'])
    assert response.status_code == 201, response.text
    login(client, '乙员工')
    rid = response.json()['request']['id']
    barrier = Barrier(2)
    def submit(_):
        with TestClient(client.app) as worker:
            worker.cookies.update(client.cookies)
            worker.headers.update(client.headers)
            barrier.wait()
            return respond(worker, rid).status_code
    with ThreadPoolExecutor(max_workers=2) as pool:
        assert sorted(pool.map(submit, range(2))) == [200, 409]
    assert db_rows(client, "SELECT version FROM schedules WHERE id='target'")[0]['version'] == 2
    assert len(db_rows(client, "SELECT * FROM shift_request_events WHERE action='accept'")) == 1


def test_different_date_swap_creates_two_destination_schedules_atomically(client, manager):
    users, day = seed(client)
    later = (datetime.fromisoformat(day) + timedelta(days=1)).date().isoformat()
    db_rows(client, "UPDATE schedules SET date=?,slot='overnight' WHERE id='target'", (later,))
    login(client, '甲员工')
    response = change(client, kind='swap', shops=['a'], recipient=users[1]['id'], targetId='target', targetVersion=1, targetShopIds=['c'])
    assert response.status_code == 201, response.text
    login(client, '乙员工')
    response = respond(client, response.json()['request']['id'])
    assert response.status_code == 200, response.text
    rows = db_rows(client, "SELECT employee_id,date,slot,shop_ids_json,status FROM schedules WHERE status='active'")
    assert len(rows) == 3
    assignments = {(r['employee_id'], r['date'], r['slot']): json.loads(r['shop_ids_json']) for r in rows}
    assert assignments == {(users[0]['id'], day, 'morning'): ['b'], (users[1]['id'], day, 'morning'): ['a'],
                           (users[0]['id'], later, 'overnight'): ['c']}
    assert db_rows(client, "SELECT status FROM schedules WHERE id='target'")[0]['status'] == 'cancelled'
    assert len(db_rows(client, 'SELECT * FROM schedule_history')) == 4


def test_legacy_frozen_snapshot_fields_are_normalized_and_sensitive_data_dropped(client, manager):
    users, _ = seed(client)
    login(client, '甲员工')
    response = change(client, recipient=users[1]['id'])
    assert response.status_code == 201, response.text
    row = db_rows(client, 'SELECT snapshot_json FROM shift_requests')[0]
    frozen = json.loads(row['snapshot_json'])
    frozen['source'].pop('shopCheckins')
    frozen['source'].pop('isHistorical')
    frozen['source']['wageDisplay'] = {'amountCents': 999}
    frozen['source']['historyWages'] = {'a': 999}
    frozen['source']['historyDigest'] = 'internal'
    db_rows(client, 'UPDATE shift_requests SET snapshot_json=?', (json.dumps(frozen),))
    response = client.get('/api/v1/shift-changes')
    assert response.status_code == 200, response.text
    source = response.json()['items'][0]['source']
    assert source['isHistorical'] is False
    assert [item['checkedIn'] for item in source['shopCheckins']] == [False, False]
    assert all(key not in response.text for key in ['wageDisplay', 'historyWages', 'historyDigest'])
