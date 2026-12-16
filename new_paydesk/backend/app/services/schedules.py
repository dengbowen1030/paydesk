"""Contract projections and transactional scheduling rules for the FastAPI API.

The legacy domain modules retain their original call signatures. This adapter
uses bulk lookups for roster/check-in/payroll data and never owns a transaction.
"""
from collections import defaultdict
from datetime import date, datetime, timedelta
import hashlib
import json
from uuid import uuid4

from app.core.errors import AppError
from app.schemas.schedules import EmployeeScheduleItem, ManagerScheduleItem
from app.services.m2_common import BEIJING


SLOTS = {
    'morning': ('06:00', '13:00'), 'afternoon': ('13:00', '18:00'),
    'evening': ('18:00', '23:00'), 'overnight': ('23:00', '06:00'),
}


def shift_times(day, slot):
    end_day = date.fromisoformat(day) + timedelta(days=slot == 'overnight')
    return f'{day}T{SLOTS[slot][0]}:00+08:00', f'{end_day.isoformat()}T{SLOTS[slot][1]}:00+08:00'


def epoch_iso(value):
    return datetime.fromtimestamp(value, BEIJING).isoformat()


def _dump(data, manager=False):
    model = ManagerScheduleItem if manager else EmployeeScheduleItem
    return model.model_validate(data).model_dump(mode='json', by_alias=True)


def normalize_snapshot(connection, snapshot, *, manager=False):
    """Project a frozen legacy snapshot without leaking extra fields.

    Old snapshots predate true check-in fields. Missing check-ins remain unknown
    (false/null), rather than incorrectly borrowing today's state from the DB.
    """
    if snapshot is None:
        return None
    data = {key: snapshot[key] for key in (
        'id', 'date', 'slot', 'employeeId', 'employeeName', 'shopIds', 'shopNames',
        'status', 'version', 'workStarted', 'shopCheckins', 'startsAt', 'endsAt',
    ) if key in snapshot}
    historical = bool(snapshot.get('isHistorical') or snapshot.get('status') == 'historical')
    data['isHistorical'] = historical
    data['status'] = 'historical' if historical else snapshot.get('status', 'active')
    data['version'] = None if historical else snapshot.get('version', 1)
    data['workStarted'] = False if historical else bool(snapshot.get('workStarted', False))
    ids = data['shopIds']
    if 'shopNames' not in data:
        names = {r['id']: r['name'] for r in connection.execute('SELECT id,name FROM shops')}
        data['shopNames'] = [names.get(identifier, '历史店铺') for identifier in ids]
    data['startsAt'], data['endsAt'] = shift_times(data['date'], data['slot'])
    checkins = {i['shopId']: i for i in data.get('shopCheckins', [])} if not historical else {}
    data['shopCheckins'] = [
        {'shopId': identifier, 'shopName': name,
         'checkedIn': bool(checkins.get(identifier, {}).get('checkedIn', False)),
         'enteredAt': checkins.get(identifier, {}).get('enteredAt'),
         'checkedOut': bool(checkins.get(identifier, {}).get('checkedOut', False)),
         'exitedAt': checkins.get(identifier, {}).get('exitedAt')}
        for identifier, name in zip(ids, data['shopNames'])
    ]
    if manager:
        for key in ('wageDisplay', 'historyDigest', 'legacyEmployeeId', 'historyWages', 'sourceRowCount'):
            data[key] = snapshot.get(key)
    return _dump(data, manager)


def _legacy_digest(value):
    # Identical serialization to domain/payroll.digest; historical source hashes
    # must not change just because the API now uses manager rather than boss.
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def _wage_displays(connection, items):
    if not items:
        return
    placeholders = ','.join('?' for _ in items)
    ids = [item['id'] for item in items]
    snapshots = {r['shift_id']: r for r in connection.execute(
        f'''SELECT p.* FROM payroll_snapshots p WHERE p.shift_id IN ({placeholders})
            AND p.revision=(SELECT MAX(p2.revision) FROM payroll_snapshots p2 WHERE p2.shift_id=p.shift_id)''', ids)}
    if not snapshots:
        return
    # Only schedules with a displayed snapshot need payroll source inspection.
    selected = [item for item in items if item['id'] in snapshots]
    ids = [item['id'] for item in selected]
    placeholders = ','.join('?' for _ in ids)
    inputs = {r['shift_id']: r for r in connection.execute(f'SELECT * FROM payroll_inputs WHERE shift_id IN ({placeholders})', ids)}
    bookings = {r['shift_id']: r['shop_id'] for r in connection.execute(f'SELECT * FROM payroll_booking WHERE shift_id IN ({placeholders})', ids)}
    reviews = {(r['shift_id'], r['shop_id']): r for r in connection.execute(f'SELECT * FROM review_shops WHERE shift_id IN ({placeholders})', ids)}
    proofs = defaultdict(list)
    for r in connection.execute(f'SELECT * FROM proofs WHERE shift_id IN ({placeholders}) ORDER BY phase,id', ids):
        proofs[(r['shift_id'], r['shop_id'])].append(r)
    entries = defaultdict(list)
    for r in connection.execute(f"""SELECT * FROM active_business_entries
            WHERE type <> 'salaryTransfer' AND target_shift_id IN ({placeholders}) ORDER BY id""", ids):
        entries[r['target_shift_id']].append(r)
    for item in selected:
        latest = snapshots[item['id']]
        frozen = json.loads(latest['snapshot_json'])
        booking = frozen.get('inputs', {}).get('bookingShopId')
        if booking not in item['shopIds']:
            continue
        shops, issues = [], item['status'] != 'active'
        for shop_id in item['shopIds']:
            review = reviews.get((item['id'], shop_id))
            materials = proofs[(item['id'], shop_id)]
            versions = {p['phase']: p['version'] for p in materials}
            checked = bool(review and review['status'] == 'checked' and
                           json.loads(review['proof_versions_json']) == versions and set(versions) == {'start', 'end'})
            start = review['start_cents'] if review else None
            end = review['end_cents'] if review else None
            issues |= not checked or start is None or end is None
            shops.append({'shopId': shop_id, 'startCents': start, 'endCents': end,
                          'reviewVersion': review['version'] if review else 0,
                          'checked': checked, 'proofs': [(p['id'], p['version']) for p in materials]})
        business = []
        for entry in entries[item['id']]:
            issues |= entry['shop_id'] not in item['shopIds'] or entry['checked_status'] != 'confirmed'
            business.append({'id': entry['id'], 'version': entry['version'], 'type': entry['type'],
                             'amountCents': entry['amount_cents'], 'sourceShiftId': entry['source_shift_id'],
                             'targetShiftId': entry['target_shift_id'], 'shopId': entry['shop_id'],
                             'checkedStatus': entry['checked_status']})
        fingerprint = _legacy_digest({'shift': {key: item[key] for key in ('id', 'employeeId', 'date', 'slot', 'shopIds', 'status')},
                                      'shops': shops, 'entries': business})
        current_booking = bookings.get(item['id'])
        if current_booking is not None:
            fingerprint = _legacy_digest({'sourceHash': fingerprint, 'bookingShopId': current_booking})
        current_inputs = inputs.get(item['id'])
        stale = bool(issues or current_inputs is None or latest['source_hash'] != fingerprint or
                     latest['input_version'] != current_inputs['version'] or
                     (len(item['shopIds']) > 1 and current_booking not in item['shopIds']))
        item['wageDisplay'] = {'bookingShopId': booking, 'amountCents': frozen['calculation']['amountCents'], 'stale': stale}


def schedule_items(connection, rows, *, manager=False):
    """Batch project schedules/history_roster rows; preserve each row's shop order."""
    rows = list(rows)
    if not rows:
        return []
    shop_names = {r['id']: r['name'] for r in connection.execute('SELECT id,name FROM shops')}
    employee_names = {r['id']: r['name'] for r in connection.execute('SELECT id,name FROM users')}
    normal_ids = [r['id'] for r in rows if 'import_digest' not in r.keys()]
    checkins = {}
    if normal_ids:
        placeholders = ','.join('?' for _ in normal_ids)
        checkins = {(r['shift_id'], r['shop_id'], r['employee_id']): r for r in connection.execute(
            f'SELECT shift_id,shop_id,employee_id,entered_at,exited_at FROM work_entries WHERE shift_id IN ({placeholders})', normal_ids)}
    result = []
    for row in rows:
        historical = 'import_digest' in row.keys()
        shop_ids = json.loads(row['shop_ids_json'])
        names = [shop_names.get(identifier, '历史店铺') for identifier in shop_ids]
        starts_at, ends_at = shift_times(row['date'], row['slot'])
        item = {
            'id': row['id'], 'date': row['date'], 'slot': row['slot'],
            'employeeId': row['user_id'] if historical else row['employee_id'],
            'employeeName': row['employee_name'] if historical else employee_names[row['employee_id']],
            'shopIds': shop_ids, 'shopNames': names, 'status': 'historical' if historical else row['status'],
            'isHistorical': historical, 'version': None if historical else row['version'],
            'workStarted': False if historical else bool(row['work_started']),
            'shopCheckins': [], 'startsAt': starts_at, 'endsAt': ends_at,
        }
        for identifier, name in zip(shop_ids, names):
            attendance = None if historical else checkins.get((row['id'], identifier, row['employee_id']))
            entered_at = attendance['entered_at'] if attendance is not None else None
            exited_at = attendance['exited_at'] if attendance is not None else None
            item['shopCheckins'].append({'shopId': identifier, 'shopName': name,
                                        'checkedIn': entered_at is not None,
                                         'enteredAt': epoch_iso(entered_at) if entered_at is not None else None,
                                         'checkedOut': exited_at is not None,
                                         'exitedAt': epoch_iso(exited_at) if exited_at is not None else None})
        if manager and historical:
            item.update(historyDigest=row['import_digest'], legacyEmployeeId=row['legacy_employee_id'],
                        historyWages=json.loads(row['wages_json']), sourceRowCount=len(json.loads(row['ordinals_json'])))
            item.update(historicalCompletionStatus='unknown', historicalPublicationStatus='unknown', historicalPaymentStatus='unknown')
            if row['id'].startswith('m5hist_'):
                source_ids = json.loads(row['ordinals_json'])
                source_rows = list(connection.execute('SELECT completion_state,date FROM m5_legacy_records WHERE id IN (' + ','.join('?' for _ in source_ids) + ')', source_ids)) if source_ids else []
                from app.services.m3_common import today_beijing
                item['historicalIncompleteCount'] = sum(source['completion_state'] != 'recorded' for source in source_rows)
                item['historicalFutureCount'] = sum(source['date'] > today_beijing() for source in source_rows)
        result.append(item)
    if manager:
        _wage_displays(connection, [item for item in result if not item['isHistorical']])
        from app.services.payroll import wage_displays
        wage_displays(connection, [item for item in result if not item['isHistorical']])
    return [_dump(item, manager) for item in result]


def schedule_item(connection, row, *, manager=False):
    return schedule_items(connection, [row], manager=manager)[0]


def write_history(connection, actor_id, action, before, after, reason, now):
    cursor = connection.execute('''INSERT INTO schedule_history(schedule_id,actor_id,action,reason,before_json,after_json,created_at)
                          VALUES (?,?,?,?,?,?,?)''',
                       (after['id'], actor_id, action, reason, json.dumps(before, ensure_ascii=False),
                        json.dumps(after, ensure_ascii=False), now))
    from app.services.schedule_cells import record_notices
    record_notices(connection, cursor.lastrowid, before, after, now)


def find_schedules(connection, actor, start, end, *, shop_id=None, employee_id=None, slot=None, include_historical=True):
    if actor['role'] == 'employee':
        employee_id = actor['id']
    args = [start, end]
    predicate = 'date>=? AND date<=?'
    if slot is not None:
        predicate += ' AND slot=?'
        args.append(slot)
    normal_sql = f"SELECT * FROM schedules WHERE {predicate} AND status='active'"
    historical_sql = f'SELECT * FROM history_roster WHERE {predicate}'
    if employee_id is not None:
        normal_sql += ' AND employee_id=?'
        historical_sql += ' AND user_id=?'
        args.append(employee_id)
    rows = list(connection.execute(normal_sql + ' ORDER BY date,slot,created_at,id', args))
    if include_historical:
        rows.extend(connection.execute(historical_sql + ' ORDER BY date,slot,employee_name,id', args))
    if shop_id is not None:
        rows = [row for row in rows if shop_id in json.loads(row['shop_ids_json'])]
    rows.sort(key=lambda row: (row['date'], list(SLOTS).index(row['slot']), row['id']))
    return schedule_items(connection, rows, manager=actor['role'] == 'manager')


def history_items(connection, actor, selected_date):
    rows = connection.execute('''SELECT h.*,u.name actor_name FROM schedule_history h JOIN users u ON u.id=h.actor_id
                                 WHERE json_extract(h.before_json,'$.date')=? OR json_extract(h.after_json,'$.date')=?
                                 ORDER BY h.id DESC''', (selected_date, selected_date))
    result = []
    for row in rows:
        before = json.loads(row['before_json']) if row['before_json'] else None
        after = json.loads(row['after_json'])
        if actor['role'] == 'employee' and not any(item and item.get('employeeId') == actor['id'] for item in (before, after)):
            continue
        result.append({'id': row['id'], 'scheduleId': row['schedule_id'], 'actorId': row['actor_id'],
                       'actorName': row['actor_name'], 'action': row['action'], 'reason': row['reason'],
                       'before': normalize_snapshot(connection, before), 'after': normalize_snapshot(connection, after),
                       'createdAt': epoch_iso(row['created_at'])})
    return result


def save_schedule(connection, actor_id, action, body, now, identifier=None):
    """Validate and mutate within the caller's write lock and transaction."""
    before = None
    if action != 'create':
        row = connection.execute('SELECT * FROM schedules WHERE id=?', (identifier,)).fetchone()
        if row is None:
            raise AppError('NOT_FOUND', 404, '排班不存在')
        if row['version'] != body.version:
            raise AppError('VERSION_CONFLICT', 409, '排班已更新，请刷新后重试')
        if row['status'] != 'active':
            raise AppError('SCHEDULE_CONFLICT', 409, '该排班已取消')
        if row['work_started']:
            raise AppError('SCHEDULE_LOCKED', 409, '该排班已锁定，不能直接调整或取消')
        before = schedule_item(connection, row)
    if action == 'cancel':
        connection.execute("UPDATE schedules SET status='cancelled',version=version+1,updated_at=? WHERE id=?", (now, identifier))
    else:
        if connection.execute("SELECT 1 FROM users WHERE id=? AND role='employee' AND status='approved'", (body.employee_id,)).fetchone() is None:
            raise AppError('VALIDATION_ERROR', 422, '请选择审核通过且未停用的员工')
        shops = {r['id']: r['status'] for r in connection.execute('SELECT id,status FROM shops')}
        for shop_id in body.shop_ids:
            # Existing legacy collisions may shrink. Never add a new occupant.
            retained = (before and before['date'] == body.date and before['slot'] == body.slot
                        and shop_id in before['shopIds'] and before['employeeId'] == body.employee_id)
            if not retained and connection.execute(
                    """SELECT 1 FROM schedules s, json_each(s.shop_ids_json) j
                       WHERE s.status='active' AND s.date=? AND s.slot=? AND j.value=? AND s.id<>?""",
                    (body.date, body.slot, shop_id, identifier or '')).fetchone():
                raise AppError('SCHEDULE_CONFLICT', 409, '该门店班次已有负责人，请刷新后换人')
            if shop_id not in shops or (shops[shop_id] != 'active' and (before is None or shop_id not in before['shopIds'])):
                raise AppError('VALIDATION_ERROR', 422, '不能新增不存在或已停用的店铺')
            if connection.execute("SELECT 1 FROM m5_legacy_records WHERE kind='shifts' AND voided=0 AND employee_id=? AND date=? AND slot=? AND shop_id=?", (body.employee_id, body.date, body.slot, shop_id)).fetchone():
                raise AppError('SCHEDULE_CONFLICT', 409, '同店同人同班已有历史来源，请修订历史记录，避免重复计薪')
        if connection.execute("SELECT 1 FROM schedules WHERE employee_id=? AND date=? AND slot=? AND status='active' AND id<>?",
                              (body.employee_id, body.date, body.slot, identifier or '')).fetchone():
            raise AppError('SCHEDULE_CONFLICT', 409, '该员工同日同班已有排班，请编辑原排班')
        if action == 'create':
            identifier = 'shift_' + uuid4().hex
            connection.execute('''INSERT INTO schedules(id,date,slot,employee_id,shop_ids_json,created_at,updated_at)
                                  VALUES (?,?,?,?,?,?,?)''',
                               (identifier, body.date, body.slot, body.employee_id, json.dumps(body.shop_ids), now, now))
        else:
            connection.execute('''UPDATE schedules SET date=?,slot=?,employee_id=?,shop_ids_json=?,version=version+1,updated_at=? WHERE id=?''',
                               (body.date, body.slot, body.employee_id, json.dumps(body.shop_ids), now, identifier))
    row = connection.execute('SELECT * FROM schedules WHERE id=?', (identifier,)).fetchone()
    after = schedule_item(connection, row)
    if before:
        if after['status'] != 'active' or any(before[key] != after[key] for key in ('employeeId', 'date', 'slot')):
            connection.execute('UPDATE grab_seats SET retired=1 WHERE schedule_id=?', (identifier,))
        else:
            for shop_id in set(before['shopIds']) - set(after['shopIds']):
                connection.execute('UPDATE grab_seats SET retired=1 WHERE schedule_id=? AND shop_id=?', (identifier, shop_id))
    write_history(connection, actor_id, action, before, after, body.reason, now)
    return before, after, row
