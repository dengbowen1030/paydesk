"""Schedule integration coverage against real sessions and SQLite transactions."""
from contextlib import closing
import json
from uuid import uuid4

import pytest

from app.core.db import connect_db
from m1_helpers import create_user, db_rows, login


def execute(client, sql, params=()):
    with closing(connect_db(client.app.state.settings.db_path)) as connection:
        connection.execute(sql, params)


@pytest.fixture
def roster(client, manager):
    employees = [create_user(client, name=f'排班员工{i}') for i in range(2)]
    shops = [client.post('/api/v1/shops', json={'name': f'排班门店{i}', 'version': 0}).json()['shop']['id'] for i in range(2)]
    return employees, shops


def create_schedule(client, employee, shops, **changes):
    body = {'date': '2030-12-01', 'slot': 'overnight', 'employeeId': employee['id'],
            'shopIds': shops, 'reason': '排班测试', **changes}
    return client.post('/api/v1/schedules', json=body, headers={'X-Request-Id': str(uuid4())})


def edit_body(shift, **changes):
    return {key: shift[key] for key in ('date', 'slot', 'employeeId', 'shopIds', 'version')} | {'reason': '修改测试', **changes}


def test_create_history_audit_idempotency_and_same_slot_conflict(client, roster):
    employees, shops = roster
    body = {'date': '2030-12-01', 'slot': 'overnight', 'employeeId': employees[0]['id'], 'shopIds': shops[::-1], 'reason': '跨店排班'}
    headers = {'X-Request-Id': 'req-schedule-replay-01'}
    first = client.post('/api/v1/schedules', json=body, headers=headers)
    assert first.status_code == 201, first.text
    shift = first.json()['schedule']
    assert shift['shopIds'] == shops[::-1]
    assert shift['version'] == 1
    assert (shift['startsAt'], shift['endsAt']) == ('2030-12-01T23:00:00+08:00', '2030-12-02T06:00:00+08:00')
    replay = client.post('/api/v1/schedules', json=dict(reversed(list(body.items()))), headers=headers)
    assert replay.status_code == 201 and replay.json() == first.json()
    conflict = client.post('/api/v1/schedules', json={**body, 'shopIds': shops[:1]}, headers=headers)
    assert conflict.status_code == 409 and conflict.json()['error']['code'] == 'VERSION_CONFLICT'
    duplicate = create_schedule(client, employees[0], shops)
    assert duplicate.status_code == 409 and duplicate.json()['error']['code'] == 'SCHEDULE_CONFLICT'
    for table in ('schedules', 'schedule_history', 'idempotency_keys'):
        assert db_rows(client, f'SELECT COUNT(*) n FROM {table}')[0]['n'] == 1
    assert db_rows(client, 'SELECT endpoint FROM idempotency_keys')[0]['endpoint'] == 'POST /api/v1/schedules'
    assert len(db_rows(client, "SELECT * FROM audit_logs WHERE action='schedule.create'")) == 1


def test_checkin_is_batched_and_independent_from_work_lock(client, roster):
    employees, shops = roster
    created = create_schedule(client, employees[0], shops[::-1])
    assert created.status_code == 201, created.text
    shift = created.json()['schedule']
    execute(client, 'UPDATE schedules SET work_started=1 WHERE id=?', (shift['id'],))
    before = client.get('/api/v1/schedules?date=2030-12-01').json()['items'][0]
    assert before['workStarted'] is True
    assert [i['checkedIn'] for i in before['shopCheckins']] == [False, False]
    execute(client, 'INSERT INTO work_entries(shift_id,shop_id,employee_id,entered_at) VALUES (?,?,?,0)',
            (shift['id'], shops[0], employees[0]['id']))
    result = client.get('/api/v1/schedules?date=2030-12-01').json()['items'][0]
    assert result['shopCheckins'] == [
        {'shopId': shops[1], 'shopName': '排班门店1', 'checkedIn': False, 'enteredAt': None,
         'checkedOut': False, 'exitedAt': None},
        {'shopId': shops[0], 'shopName': '排班门店0', 'checkedIn': True, 'enteredAt': '1970-01-01T08:00:00+08:00',
         'checkedOut': False, 'exitedAt': None},
    ]
    for path, body in [(f"/schedules/{shift['id']}", edit_body(shift)),
                       (f"/schedules/{shift['id']}/cancel", {'version': 1, 'reason': '锁定测试'})]:
        response = client.request('PATCH' if path.endswith(shift['id']) else 'POST', '/api/v1' + path, json=body)
        assert response.status_code == 409 and response.json()['error']['code'] == 'SCHEDULE_LOCKED'


def seed_seats(client, shift, employee, shops):
    execute(client, "INSERT INTO grab_plans(id,name,start_date,end_date,rounds_json,cells_json,version,created_at) VALUES ('plan','计划','2030-12-01','2030-12-01','[]','[]',1,0)")
    execute(client, "INSERT INTO grab_units(id,plan_id,employee_id,date,slot,round_number,schedule_id,shop_ids_json,created_at) VALUES (1,'plan',?,'2030-12-01','overnight',1,?,?,0)", (employee['id'], shift['id'], json.dumps(shops)))
    for shop in shops:
        execute(client, 'INSERT INTO grab_seats(unit_id,shop_id,schedule_id,employee_id) VALUES (1,?,?,?)', (shop, shift['id'], employee['id']))


@pytest.mark.parametrize('change', ['remove', 'employee', 'date', 'slot', 'cancel'])
def test_mutations_retire_seats_permanently_and_keep_history(client, roster, change):
    employees, shops = roster
    created = create_schedule(client, employees[0], shops)
    assert created.status_code == 201, created.text
    shift = created.json()['schedule']
    seed_seats(client, shift, employees[0], shops)
    payload = {'remove': {'shopIds': shops[:1]}, 'employee': {'employeeId': employees[1]['id']},
               'date': {'date': '2030-12-02'}, 'slot': {'slot': 'morning'}}
    if change == 'cancel':
        result = client.post(f"/api/v1/schedules/{shift['id']}/cancel", json={'version': 1, 'reason': '取消班次'})
    else:
        result = client.patch(f"/api/v1/schedules/{shift['id']}", json=edit_body(shift, **payload[change]))
    assert result.status_code == 200, result.text
    after = result.json()['schedule']
    assert after['version'] == 2
    seats = db_rows(client, 'SELECT retired FROM grab_seats ORDER BY id')
    assert [s['retired'] for s in seats] == ([0, 1] if change == 'remove' else [1, 1])
    stale = client.patch(f"/api/v1/schedules/{shift['id']}", json=edit_body(shift))
    assert stale.status_code == 409 and stale.json()['error']['code'] == 'VERSION_CONFLICT'
    if change == 'remove':
        restored = client.patch(f"/api/v1/schedules/{shift['id']}", json=edit_body(after, shopIds=shops))
        assert restored.status_code == 200
        assert [s['retired'] for s in db_rows(client, 'SELECT retired FROM grab_seats ORDER BY id')] == [0, 1]
    if change == 'cancel':
        assert after['status'] == 'cancelled' and after['shopIds'] == shops
        again = client.post(f"/api/v1/schedules/{shift['id']}/cancel", json={'version': 2, 'reason': '再次取消'})
        assert again.status_code == 409 and again.json()['error']['code'] == 'SCHEDULE_CONFLICT'
    history = client.get('/api/v1/schedules/history?date=2030-12-01').json()['items']
    assert history[0]['before']['id'] == shift['id']
    assert len(db_rows(client, "SELECT * FROM audit_logs WHERE action LIKE 'schedule.%'")) == len(history)


def test_inactive_shops_may_be_retained_but_cannot_be_added(client, roster):
    employees, shops = roster
    created = create_schedule(client, employees[0], shops[:1])
    assert created.status_code == 201, created.text
    shift = created.json()['schedule']
    execute(client, "UPDATE shops SET status='inactive'")
    retain = client.patch(f"/api/v1/schedules/{shift['id']}", json=edit_body(shift, date='2030-12-02'))
    assert retain.status_code == 200, retain.text
    add = client.patch(f"/api/v1/schedules/{shift['id']}", json=edit_body(retain.json()['schedule'], shopIds=shops))
    assert add.status_code == 422 and add.json()['error']['code'] == 'VALIDATION_ERROR'
    missing = create_schedule(client, employees[1], ['missing'])
    assert missing.status_code == 422
    execute(client, "UPDATE users SET status='disabled' WHERE id=?", (employees[1]['id'],))
    invalid_employee = create_schedule(client, employees[1], shops)
    assert invalid_employee.status_code == 422


def seed_historical(client, employee, shops):
    # Every referenced archival row exists, as it does after a real legacy import.
    manager_id = db_rows(client, "SELECT id FROM users WHERE role='manager'")[0]['id']
    execute(client, "INSERT INTO legacy_archives(digest,name,data_json,report_json,actor_id,created_at) VALUES ('digest','fixture.json','{}','{}',?,0)", (manager_id,))
    execute(client, "INSERT INTO history_imports VALUES ('digest',?,0,'{}')", (manager_id,))
    execute(client, "INSERT INTO history_roster VALUES ('historical','digest','legacy-employee',?,?,'2030-12-02','overnight',?,'[0,1]',?,0)",
            (employee['id'], '历史冻结姓名', json.dumps(shops), json.dumps({shops[0]: 12345, shops[1]: -125})))


def test_week_history_filters_and_employee_privacy(client, roster):
    employees, shops = roster
    first = create_schedule(client, employees[0], shops, date='2030-12-02')
    assert first.status_code == 201, first.text
    other = create_schedule(client, employees[1], shops[:1], date='2030-12-03', slot='morning')
    assert other.status_code == 201
    seed_historical(client, employees[0], shops)
    result = client.get('/api/v1/schedules/week?date=2030-12-04').json()
    assert (result['startDate'], result['endDate']) == ('2030-12-02', '2030-12-08')
    assert len(result['items']) == 3
    historical = next(i for i in result['items'] if i['isHistorical'])
    assert historical['status'] == 'historical' and historical['version'] is None and not historical['workStarted']
    assert historical['sourceRowCount'] == 2 and historical['historyDigest'] == 'digest'
    assert historical['historyWages'] == {shops[0]: 12345, shops[1]: -125}
    assert historical['startsAt'] == '2030-12-02T23:00:00+08:00'
    assert historical['endsAt'] == '2030-12-03T06:00:00+08:00'
    assert all(not i['checkedIn'] and i['enteredAt'] is None for i in historical['shopCheckins'])
    filtered = client.get('/api/v1/schedules', params={'date': '2030-12-02', 'shopId': shops[1], 'employeeId': employees[0]['id'], 'slot': 'overnight', 'includeHistorical': False}).json()['items']
    assert [i['id'] for i in filtered] == [first.json()['schedule']['id']]
    week_filtered = client.get('/api/v1/schedules/week', params={'date': '2030-12-04', 'shopId': shops[1], 'employeeId': employees[0]['id']}).json()['items']
    assert len(week_filtered) == 2
    assert login(client, employees[0]['name']).status_code == 200
    for path in ['/schedules?startDate=2030-12-02&endDate=2030-12-08', '/schedules/week?date=2030-12-04']:
        response = client.get('/api/v1' + path + '&employeeId=' + employees[1]['id'])
        assert response.status_code == 200, response.text
        assert response.json()['role'] == 'employee'
        assert len(response.json()['items']) == 2
        assert all(i['employeeId'] == employees[0]['id'] for i in response.json()['items'])
        for key in ('wageDisplay', 'historyWages', 'historyDigest', 'legacyEmployeeId', 'sourceRowCount'):
            assert key not in response.text


def test_history_date_move_and_old_snapshot_privacy(client, roster):
    employees, shops = roster
    response = create_schedule(client, employees[0], shops)
    assert response.status_code == 201, response.text
    shift = response.json()['schedule']
    changed = client.patch(f"/api/v1/schedules/{shift['id']}", json=edit_body(shift, employeeId=employees[1]['id'], date='2030-12-02'))
    assert changed.status_code == 200
    # Legacy history lacks check-in/historical fields and can carry manager data.
    old = {k: v for k, v in shift.items() if k not in ('shopCheckins', 'isHistorical')}
    old['wageDisplay'] = {'bookingShopId': shops[0], 'amountCents': 99, 'stale': False}
    execute(client, 'UPDATE schedule_history SET before_json=? WHERE action=\'update\'', (json.dumps(old),))
    assert login(client, employees[0]['name']).status_code == 200
    history = client.get('/api/v1/schedules/history?date=2030-12-01')
    assert history.status_code == 200, history.text
    assert len(history.json()['items']) == 2
    assert history.json()['items'][0]['after']['employeeId'] == employees[1]['id']
    assert history.json()['items'][0]['before']['isHistorical'] is False
    assert history.json()['items'][0]['createdAt'].endswith('+08:00')
    for key in ('wageDisplay', 'historyWages', 'historyDigest', 'legacyEmployeeId', 'sourceRowCount'):
        assert key not in history.text


def test_queries_batch_checkins_in_one_sql(client, roster):
    employees, shops = roster
    for slot in ('morning', 'afternoon', 'evening'):
        response = create_schedule(client, employees[0], shops, slot=slot)
        assert response.status_code == 201, response.text
    from app.services.schedules import schedule_items
    with closing(connect_db(client.app.state.settings.db_path)) as connection:
        rows = connection.execute('SELECT * FROM schedules').fetchall()
        statements = []
        connection.set_trace_callback(statements.append)
        items = schedule_items(connection, rows)
    assert len(items) == 3
    assert sum('FROM work_entries' in sql for sql in statements) == 1


def test_payroll_latest_snapshot_compatibility(client, roster):
    employees, shops = roster
    response = create_schedule(client, employees[0], shops)
    assert response.status_code == 201, response.text
    shift = response.json()['schedule']
    actor = db_rows(client, "SELECT id FROM users WHERE role='manager'")[0]['id']
    for revision, booking, amount in [(1, shops[1], 500), (2, shops[0], -125)]:
        frozen = {'inputs': {'bookingShopId': booking}, 'calculation': {'amountCents': amount}}
        execute(client, 'INSERT INTO payroll_snapshots(shift_id,employee_id,date,slot,revision,source_hash,input_version,amount_cents,snapshot_json,actor_id,reason,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,0)',
                (shift['id'], employees[0]['id'], shift['date'], shift['slot'], revision, 'old-hash', 1, amount, json.dumps(frozen), actor, '快照'))
    result = client.get('/api/v1/schedules?date=2030-12-01')
    assert result.status_code == 200, result.text
    assert result.json()['items'][0]['wageDisplay'] == {'bookingShopId': shops[0], 'amountCents': -125, 'stale': True}
    execute(client, 'UPDATE schedules SET shop_ids_json=? WHERE id=?', (json.dumps([shops[1]]), shift['id']))
    assert client.get('/api/v1/schedules?date=2030-12-01').json()['items'][0]['wageDisplay'] is None


def test_payroll_staleness_matches_legacy_checked_inputs(client, roster, monkeypatch):
    """An unchanged legacy payroll unit remains current; changed inputs go stale."""
    from pathlib import Path
    monkeypatch.syspath_prepend(str(Path(__file__).resolve().parents[2] / 'app' / 'domain'))
    import payroll

    employees, shops = roster
    response = create_schedule(client, employees[0], shops)
    assert response.status_code == 201, response.text
    shift = response.json()['schedule']
    actor = db_rows(client, "SELECT id FROM users WHERE role='manager'")[0]['id']
    for shop_id in shops:
        for phase in ('start', 'end'):
            execute(client, 'INSERT INTO proofs VALUES (?,?,?,?,?,?,?,?,?,?,1)',
                    (shop_id + phase, shift['id'], shop_id, phase, employees[0]['id'], 'fixture-image', '[]', '', 0, 0))
        execute(client, 'INSERT INTO review_shops VALUES (?,?,0,10000,?,\'checked\',1,0,?)',
                (shift['id'], shop_id, '{"start":1,"end":1}', actor))
    execute(client, 'INSERT INTO payroll_inputs VALUES (?,1000,0,1,?,0)', (shift['id'], actor))
    execute(client, 'INSERT INTO payroll_booking VALUES (?,?)', (shift['id'], shops[0]))
    with closing(connect_db(client.app.state.settings.db_path)) as connection:
        old_unit = payroll.unit(connection, {'id': actor, 'role': 'boss'}, shift['id'])
    assert old_unit['issues'] == []
    frozen = {'inputs': {'bookingShopId': shops[0]}, 'calculation': {'amountCents': 2000}}
    execute(client, 'INSERT INTO payroll_snapshots(shift_id,employee_id,date,slot,revision,source_hash,input_version,amount_cents,snapshot_json,actor_id,reason,created_at) VALUES (?,?,?,?,1,?,1,2000,?,?,?,0)',
            (shift['id'], employees[0]['id'], shift['date'], shift['slot'], old_unit['sourceHash'], json.dumps(frozen), actor, '兼容旧快照'))
    assert client.get('/api/v1/schedules?date=2030-12-01').json()['items'][0]['wageDisplay'] == {
        'bookingShopId': shops[0], 'amountCents': 2000, 'stale': False,
    }
    execute(client, 'UPDATE payroll_inputs SET version=2 WHERE shift_id=?', (shift['id'],))
    assert client.get('/api/v1/schedules?date=2030-12-01').json()['items'][0]['wageDisplay']['stale'] is True
