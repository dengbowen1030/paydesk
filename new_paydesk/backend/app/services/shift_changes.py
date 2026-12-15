"""Self-service shift changes; every mutation uses the caller's write transaction."""
import json
import time
from datetime import datetime
from uuid import uuid4

from app.core.audit import record_audit
from app.core.errors import AppError
from app.services.m2_common import BEIJING
from app.services.schedules import normalize_snapshot, schedule_item, schedule_items, write_history


def iso(value):
    return datetime.fromtimestamp(value, BEIJING).isoformat() if value is not None else None


def row_by_id(connection, shift_id):
    row = connection.execute('SELECT * FROM schedules WHERE id=?', (shift_id,)).fetchone()
    if row is None:
        raise AppError('NOT_FOUND', 404, '排班不存在')
    return row


def approved_employee(connection, user_id):
    return connection.execute("SELECT id,name FROM users WHERE id=? AND role='employee' AND status='approved'", (user_id,)).fetchone()


def starts_at(row):
    hours = {'morning': 6, 'afternoon': 13, 'evening': 18, 'overnight': 23}
    return datetime.fromisoformat(row['date']).replace(hour=hours[row['slot']], tzinfo=BEIJING).timestamp()


def eligible(connection, row, now):
    if row['work_started']:
        raise AppError('SCHEDULE_LOCKED', 409, '班次已锁定，不能退转换班')
    if row['status'] != 'active':
        raise AppError('SHIFT_CHANGE_NOT_ELIGIBLE', 409, '班次已取消')
    if now >= starts_at(row):
        raise AppError('SHIFT_CHANGE_NOT_ELIGIBLE', 409, '班次已到开班时间')
    if not approved_employee(connection, row['employee_id']):
        raise AppError('SHIFT_CHANGE_NOT_ELIGIBLE', 409, '相关员工已停用或不再是员工')


def check_version(row, version):
    if row['version'] != version:
        raise AppError('VERSION_CONFLICT', 409, '排班已变化，请刷新后重新发起')


def check_shops(row, ids):
    if not set(ids) <= set(json.loads(row['shop_ids_json'])):
        raise AppError('VALIDATION_ERROR', 422, '只能选择原排班负责的店铺')


def destination(connection, owner, source, selected, removals, now):
    row = connection.execute(
        "SELECT * FROM schedules WHERE employee_id=? AND date=? AND slot=? AND status='active'",
        (owner, source['date'], source['slot']),
    ).fetchone()
    if row:
        if row['work_started']:
            raise AppError('SCHEDULE_CONFLICT', 409, '接班员工同日同班排班已锁定')
        eligible(connection, row, now)
        remaining = set(json.loads(row['shop_ids_json'])) - removals.get(row['id'], set())
        if remaining & set(selected):
            raise AppError('SCHEDULE_CONFLICT', 409, '接班员工已负责所选店铺')
        if len(remaining | set(selected)) > 100:
            raise AppError('SCHEDULE_CONFLICT', 409, '接班员工本班已达到门店上限')
    placeholders = ','.join('?' for _ in selected)
    # A transfer can remove this source's assignment only. In a valid same-slot
    # swap the two selected shop sets are disjoint. Any other owner at this
    # date/slot therefore represents an unresolved pre-existing collision.
    if connection.execute(
        "SELECT 1 FROM schedules s, json_each(s.shop_ids_json) j "
        "WHERE s.date=? AND s.slot=? AND s.status='active' AND s.id<>? "
        f"AND j.value IN ({placeholders}) LIMIT 1",
        (source['date'], source['slot'], source['id'], *selected),
    ).fetchone():
        raise AppError('SCHEDULE_CONFLICT', 409, '该店班次有多名负责人，请先取消多余排班')
    count = connection.execute(
        f"SELECT COUNT(*) FROM shops WHERE status='active' AND id IN ({placeholders})", selected,
    ).fetchone()[0]
    if count != len(selected):
        raise AppError('SHIFT_CHANGE_NOT_ELIGIBLE', 409, '所选店铺已停用或不可用')
    return row


def revalidate(connection, request_row, now):
    source = row_by_id(connection, request_row['source_id'])
    check_version(source, request_row['source_version'])
    eligible(connection, source, now)
    if source['employee_id'] != request_row['applicant_id']:
        raise AppError('SHIFT_CHANGE_NOT_ELIGIBLE', 409, '原班次归属已变化')
    target = None
    if request_row['kind'] == 'swap':
        target = row_by_id(connection, request_row['target_id'])
        check_version(target, request_row['target_version'])
        eligible(connection, target, now)
        if target['employee_id'] != request_row['recipient_id']:
            raise AppError('SHIFT_CHANGE_NOT_ELIGIBLE', 409, '对方班次归属已变化')
    recipient = request_row['recipient_id']
    if recipient and not approved_employee(connection, recipient):
        raise AppError('SHIFT_CHANGE_NOT_ELIGIBLE', 409, '接班员工已停用或不再是员工')
    selected = json.loads(request_row['source_shops_json'])
    target_selected = json.loads(request_row['target_shops_json'])
    check_shops(source, selected)
    removals = {source['id']: set(selected)}
    if target:
        check_shops(target, target_selected)
        removals[target['id']] = set(target_selected)
    if recipient:
        destination(connection, recipient, source, selected, removals, now)
    if target:
        destination(connection, request_row['applicant_id'], target, target_selected, removals, now)
    return source, target


def event(connection, actor_id, request_id, action, reason, details, now):
    connection.execute(
        'INSERT INTO shift_request_events(request_id,actor_id,action,reason,details_json,created_at) VALUES (?,?,?,?,?,?)',
        (request_id, actor_id, action, reason, json.dumps(details, ensure_ascii=False), int(now)),
    )


def request_item(connection, row, now):
    frozen = json.loads(row['snapshot_json'])
    source = normalize_snapshot(connection, frozen['source'])
    target = normalize_snapshot(connection, frozen.get('target'))
    stale_reason = None
    if row['status'] == 'pending':
        try:
            revalidate(connection, row, now)
        except AppError as error:
            stale_reason = error.message
    events = connection.execute(
        'SELECT e.*,u.name AS actor_name FROM shift_request_events e JOIN users u ON u.id=e.actor_id WHERE request_id=? ORDER BY e.id',
        (row['id'],),
    ).fetchall()
    return {
        'id': row['id'], 'kind': row['kind'], 'applicantId': row['applicant_id'], 'applicantName': source['employeeName'],
        'recipientId': row['recipient_id'], 'recipientName': frozen.get('recipientName'), 'source': source, 'target': target,
        'shopIds': json.loads(row['source_shops_json']), 'targetShopIds': json.loads(row['target_shops_json']),
        'status': row['status'], 'reason': row['reason'], 'responseReason': row['response_reason'], 'staleReason': stale_reason,
        'version': row['version'], 'createdAt': iso(row['created_at']), 'resolvedAt': iso(row['resolved_at']),
        'events': [{'id': item['id'], 'actorId': item['actor_id'], 'actorName': item['actor_name'], 'action': item['action'],
                    'reason': item['reason'], 'createdAt': iso(item['created_at'])} for item in events],
    }


def eligible_items(connection, employee_id, now):
    rows = connection.execute(
        "SELECT s.* FROM schedules s WHERE s.employee_id=? AND s.status='active' AND s.work_started=0 "
        "AND NOT EXISTS (SELECT 1 FROM shift_requests r WHERE r.status='pending' "
        "AND (r.source_id=s.id OR r.target_id=s.id)) ORDER BY s.date,s.slot,s.id",
        (employee_id,),
    ).fetchall()
    if not approved_employee(connection, employee_id):
        return []
    return schedule_items(connection, [row for row in rows if now < starts_at(row)])


def overview(connection, actor, status=None, kind=None):
    now = time.time()
    conditions, params = [], []
    if actor['role'] == 'employee':
        conditions.append('(applicant_id=? OR recipient_id=?)')
        params.extend([actor['id'], actor['id']])
    for column, value in [('status', status), ('kind', kind)]:
        if value is not None:
            conditions.append(f'{column}=?')
            params.append(value)
    query = 'SELECT * FROM shift_requests' + (' WHERE ' + ' AND '.join(conditions) if conditions else '')
    rows = connection.execute(query + ' ORDER BY created_at DESC,id DESC', params).fetchall()
    result = {'role': actor['role'], 'serverNowEpochMs': int(now * 1000), 'items': [request_item(connection, row, now) for row in rows]}
    if actor['role'] == 'employee':
        result['myEligibleShifts'] = eligible_items(connection, actor['id'], now)
        result['colleagues'] = [dict(row) for row in connection.execute(
            "SELECT id,name FROM users WHERE role='employee' AND status='approved' AND id<>? ORDER BY name,id", (actor['id'],),
        )]
    return result


def colleague_items(connection, actor, colleague_id):
    if colleague_id == actor['id']:
        raise AppError('VALIDATION_ERROR', 422, '请选择另一位员工')
    if not approved_employee(connection, colleague_id):
        raise AppError('NOT_FOUND', 404, '接班员工不存在或不可用')
    from app.services.public_weeks import is_published
    return {'items': [item for item in eligible_items(connection, colleague_id, time.time()) if is_published(connection,item['date'])]}


def apply_moves(connection, actor_id, request_id, reason, moves, now, *, ip: str):
    """Compute both final shop sets before writing and move each original seat once."""
    removals = {source['id']: set(ids) for source, ids, _ in moves}
    source_ids = list(removals)
    placeholders = ','.join('?' for _ in source_ids)
    seats = connection.execute(
        'SELECT s.*,sch.shop_ids_json FROM grab_seats s JOIN grab_units u ON u.id=s.unit_id '
        'JOIN schedules sch ON sch.id=s.schedule_id '
        f"WHERE s.schedule_id IN ({placeholders}) AND s.retired=0 AND sch.status='active' "
        'AND sch.employee_id=s.employee_id AND sch.date=u.date AND sch.slot=u.slot', source_ids,
    ).fetchall()
    seats = [seat for seat in seats if seat['shop_id'] in json.loads(seat['shop_ids_json'])]
    before, changed, destinations = {}, {}, []

    def include(row):
        if row['id'] not in changed:
            before[row['id']] = schedule_item(connection, row)
            changed[row['id']] = {'id': row['id'], 'owner': row['employee_id'], 'date': row['date'], 'slot': row['slot'],
                                  'shops': [shop for shop in json.loads(row['shop_ids_json']) if shop not in removals.get(row['id'], set())]}

    for source, _, _ in moves:
        include(source)
    for source, ids, owner in moves:
        if owner is None:
            destinations.append(None)
            continue
        dest = destination(connection, owner, source, ids, removals, now)
        if dest:
            include(dest)
            dest_id = dest['id']
        else:
            existing = next((row for row in changed.values() if (row['owner'], row['date'], row['slot']) == (owner, source['date'], source['slot'])), None)
            dest_id = existing['id'] if existing else 'shift_' + uuid4().hex
            if not existing:
                before[dest_id] = None
                changed[dest_id] = {'id': dest_id, 'owner': owner, 'date': source['date'], 'slot': source['slot'], 'shops': []}
        changed[dest_id]['shops'].extend(shop for shop in ids if shop not in changed[dest_id]['shops'])
        destinations.append(dest_id)
    for shift_id, data in changed.items():
        shops = data['shops']
        if before[shift_id] is None:
            connection.execute(
                'INSERT INTO schedules(id,date,slot,employee_id,shop_ids_json,created_at,updated_at) VALUES (?,?,?,?,?,?,?)',
                (shift_id, data['date'], data['slot'], data['owner'], json.dumps(shops), int(now), int(now)),
            )
        else:
            connection.execute(
                'UPDATE schedules SET shop_ids_json=?,status=?,version=version+1,updated_at=? WHERE id=?',
                (json.dumps(shops or before[shift_id]['shopIds']), 'active' if shops else 'cancelled', int(now), shift_id),
            )
    for (source, ids, owner), dest_id in zip(moves, destinations):
        if dest_id is None:
            markers = ','.join('?' for _ in ids)
            connection.execute(f'UPDATE grab_seats SET charge_quota=0,retired=1 WHERE schedule_id=? AND shop_id IN ({markers})', [source['id'], *ids])
        else:
            for seat in seats:
                if seat['schedule_id'] == source['id'] and seat['employee_id'] == source['employee_id'] and seat['shop_id'] in ids:
                    connection.execute('UPDATE grab_seats SET schedule_id=?,employee_id=?,charge_quota=0 WHERE id=?', (dest_id, owner, seat['id']))
    snapshots = []
    for shift_id in changed:
        old = before[shift_id]
        after = schedule_item(connection, row_by_id(connection, shift_id))
        action = 'create' if old is None else 'cancel' if after['status'] == 'cancelled' else 'update'
        write_history(connection, actor_id, action, old, after, reason, int(now))
        record_audit(connection, actor_id=actor_id, action='schedule.' + action, target_type='schedule', target_id=shift_id, reason=reason, before=old, after=after, ip=ip)
        snapshots.append({'before': old, 'after': after})
    event(connection, actor_id, request_id, 'applied', reason, snapshots, now)


def create(connection, actor, body, *, ip: str):
    now = time.time()
    source = row_by_id(connection, body.source_id)
    if source['employee_id'] != actor['id']:
        raise AppError('FORBIDDEN', 403, '只能操作本人的排班')
    check_version(source, body.source_version)
    eligible(connection, source, now)
    check_shops(source, body.shop_ids)
    target, recipient = None, None
    target_ids = body.target_shop_ids or []
    if body.kind != 'withdraw':
        recipient = approved_employee(connection, body.recipient_id)
        if not recipient or body.recipient_id == actor['id']:
            raise AppError('VALIDATION_ERROR', 422, '请选择另一位可用员工')
    if body.kind == 'swap':
        target = row_by_id(connection, body.target_id)
        from app.services.public_weeks import is_published
        if not is_published(connection,target['date']):
            raise AppError('FORBIDDEN',403,'对方班次所在周尚未公开')
        if target['employee_id'] != body.recipient_id:
            raise AppError('VALIDATION_ERROR', 422, '换班目标不属于接收人')
        check_version(target, body.target_version)
        eligible(connection, target, now)
        check_shops(target, target_ids)
        if source['date'] == target['date'] and source['slot'] == target['slot']:
            shared = set(json.loads(source['shop_ids_json'])) & set(json.loads(target['shop_ids_json']))
            if shared & (set(body.shop_ids) | set(target_ids)):
                raise AppError('VALIDATION_ERROR', 422, '同日同班不能交换双方共同负责的店铺')
    for row in [source] + ([target] if target else []):
        if connection.execute("SELECT 1 FROM shift_requests WHERE status='pending' AND (source_id=? OR target_id=?)", (row['id'], row['id'])).fetchone():
            raise AppError('SHIFT_CHANGE_CONFLICT', 409, '班次已有待确认申请')
    removals = {source['id']: set(body.shop_ids)}
    if target:
        removals[target['id']] = set(target_ids)
    if recipient:
        destination(connection, body.recipient_id, source, body.shop_ids, removals, now)
    if target:
        destination(connection, actor['id'], target, target_ids, removals, now)
    request_id = 'exchange_' + uuid4().hex
    frozen = {'source': schedule_item(connection, source), 'target': schedule_item(connection, target) if target else None,
              'recipientName': recipient['name'] if recipient else None}
    status = 'completed' if body.kind == 'withdraw' else 'pending'
    connection.execute(
        'INSERT INTO shift_requests(id,kind,applicant_id,recipient_id,source_id,target_id,source_version,target_version,'
        'source_shops_json,target_shops_json,snapshot_json,status,reason,created_at,resolved_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        (request_id, body.kind, actor['id'], body.recipient_id, source['id'], target['id'] if target else None,
         source['version'], target['version'] if target else None, json.dumps(body.shop_ids), json.dumps(target_ids),
         json.dumps(frozen, ensure_ascii=False), status, body.reason, int(now), int(now) if status == 'completed' else None),
    )
    event(connection, actor['id'], request_id, 'create', body.reason, frozen, now)
    if body.kind == 'withdraw':
        apply_moves(connection, actor['id'], request_id, body.reason, [(source, body.shop_ids, None)], now, ip=ip)
    result = request_item(connection, connection.execute('SELECT * FROM shift_requests WHERE id=?', (request_id,)).fetchone(), now)
    record_audit(connection, actor_id=actor['id'], action='shift_change.create', target_type='shift_request', target_id=request_id, reason=body.reason, after=result, ip=ip)
    return {'request': result}


def respond(connection, actor, request_id, body, action, *, ip: str):
    now = time.time()
    row = connection.execute('SELECT * FROM shift_requests WHERE id=?', (request_id,)).fetchone()
    if not row:
        raise AppError('NOT_FOUND', 404, '申请不存在')
    owner = row['applicant_id'] if action == 'cancel' else row['recipient_id']
    if owner != actor['id']:
        raise AppError('FORBIDDEN', 403, '没有处理该申请的权限')
    if row['status'] != 'pending':
        raise AppError('SHIFT_CHANGE_CONFLICT', 409, '申请已被处理')
    if row['version'] != body.version:
        raise AppError('VERSION_CONFLICT', 409, '申请版本已变化')
    before = request_item(connection, row, now)
    status, reason = {'accept': 'completed', 'reject': 'rejected', 'cancel': 'cancelled'}[action], body.reason
    if action == 'accept':
        try:
            source, target = revalidate(connection, row, now)
        except AppError as error:
            status, reason, action = 'invalid', error.message, 'invalid'
        else:
            moves = [(source, json.loads(row['source_shops_json']), row['recipient_id'])]
            if target:
                moves.append((target, json.loads(row['target_shops_json']), row['applicant_id']))
            apply_moves(connection, actor['id'], request_id, reason, moves, now, ip=ip)
    connection.execute('UPDATE shift_requests SET status=?,response_reason=?,resolved_at=?,version=version+1 WHERE id=?', (status, reason, int(now), request_id))
    event(connection, actor['id'], request_id, action, reason, {}, now)
    result = request_item(connection, connection.execute('SELECT * FROM shift_requests WHERE id=?', (request_id,)).fetchone(), now)
    record_audit(connection, actor_id=actor['id'], action='shift_change.' + action, target_type='shift_request', target_id=request_id, reason=reason, before=before, after=result, ip=ip)
    return {'request': result}
