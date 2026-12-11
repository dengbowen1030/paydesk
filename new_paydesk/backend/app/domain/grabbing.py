"""三轮抢班：北京时间、跨店同班合并、事务内检查额度及名额。"""
import json
import secrets
import time
from datetime import date, datetime, timedelta, timezone
import scheduling

Error = scheduling.ScheduleError
TZ = timezone(timedelta(hours=8))


def initialize(db):
    db.executescript('''
      CREATE TABLE IF NOT EXISTS grab_plans (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, start_date TEXT NOT NULL, end_date TEXT NOT NULL,
        rounds_json TEXT NOT NULL, cells_json TEXT NOT NULL, version INTEGER NOT NULL,
        closed INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS grab_units (
        id INTEGER PRIMARY KEY AUTOINCREMENT, plan_id TEXT NOT NULL REFERENCES grab_plans(id),
        employee_id TEXT NOT NULL REFERENCES users(id), date TEXT NOT NULL, slot TEXT NOT NULL,
        round_number INTEGER NOT NULL, schedule_id TEXT NOT NULL REFERENCES schedules(id),
        shop_ids_json TEXT NOT NULL, created_at INTEGER NOT NULL,
        UNIQUE(plan_id,employee_id,date,slot));
      CREATE TABLE IF NOT EXISTS grab_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT, plan_id TEXT NOT NULL REFERENCES grab_plans(id),
        actor_id TEXT NOT NULL REFERENCES users(id), action TEXT NOT NULL, reason TEXT NOT NULL,
        before_json TEXT, after_json TEXT NOT NULL, created_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS grab_requests (
        request_id TEXT PRIMARY KEY, actor_id TEXT NOT NULL, payload_json TEXT NOT NULL, response_json TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS grab_seats (
        id INTEGER PRIMARY KEY AUTOINCREMENT, unit_id INTEGER NOT NULL REFERENCES grab_units(id),
        shop_id TEXT NOT NULL REFERENCES shops(id), schedule_id TEXT NOT NULL REFERENCES schedules(id),
        employee_id TEXT NOT NULL REFERENCES users(id), charge_quota INTEGER NOT NULL DEFAULT 1);
      CREATE TABLE IF NOT EXISTS grab_migrations (name TEXT PRIMARY KEY);
    ''')
    if 'retired' not in {r['name'] for r in db.execute('PRAGMA table_info(grab_seats)')}:
        db.execute('ALTER TABLE grab_seats ADD COLUMN retired INTEGER NOT NULL DEFAULT 0')
    if not db.execute("SELECT 1 FROM grab_migrations WHERE name='seats_v1'").fetchone():
        for unit in db.execute('SELECT * FROM grab_units').fetchall():
            for shop in json.loads(unit['shop_ids_json']):
                db.execute('INSERT INTO grab_seats(unit_id,shop_id,schedule_id,employee_id) VALUES (?,?,?,?)',
                           (unit['id'],shop,unit['schedule_id'],unit['employee_id']))
        db.execute("INSERT INTO grab_migrations VALUES ('seats_v1')")


def boss(user):
    if user['role'] != 'boss':
        raise Error(403, '仅老板可以设置抢班计划')


def clock_value(value):
    try:
        if not isinstance(value, str) or len(value) != 16:
            raise ValueError()
        parsed = datetime.strptime(value, '%Y-%m-%dT%H:%M')
        if parsed.strftime('%Y-%m-%dT%H:%M') != value:
            raise ValueError()
        return int(parsed.replace(tzinfo=TZ).timestamp())
    except (ValueError, OverflowError, OSError):
        raise Error(400, '请填写有效的北京时间（精确到分钟）')


def document(row):
    return {'id': row['id'], 'name': row['name'], 'startDate': row['start_date'],
            'endDate': row['end_date'], 'rounds': json.loads(row['rounds_json']),
            'cells': json.loads(row['cells_json']), 'version': row['version'], 'closed': bool(row['closed'])}


def get_plan(db, plan_id):
    if not isinstance(plan_id, str):
        raise Error(400, '抢班计划编号无效')
    row = db.execute('SELECT * FROM grab_plans WHERE id=?', (plan_id,)).fetchone()
    if not row:
        raise Error(404, '抢班计划不存在')
    return row


def live_units(db, plan_id):
    seats = live_seats(db,plan_id)
    result = []
    for unit in db.execute('SELECT * FROM grab_units WHERE plan_id=?',(plan_id,)):
        shops = {s['shop_id'] for s in seats if s['unit_id']==unit['id'] and s['charge_quota'] and s['employee_id']==unit['employee_id']}
        if shops: result.append({**dict(unit),'shops':shops})
    return result


def live_seats(db,plan_id):
    result=[]
    for seat in db.execute('''SELECT s.*,u.date,u.slot FROM grab_seats s JOIN grab_units u ON u.id=s.unit_id
                              WHERE u.plan_id=? AND s.retired=0''',(plan_id,)):
        shift=db.execute('SELECT * FROM schedules WHERE id=?',(seat['schedule_id'],)).fetchone()
        if (shift['status']=='active' and shift['employee_id']==seat['employee_id']
                and shift['date']==seat['date'] and shift['slot']==seat['slot']
                and seat['shop_id'] in json.loads(shift['shop_ids_json'])):
            result.append(dict(seat))
    return result


def log(db, user, plan_id, action, reason, before, after):
    db.execute('INSERT INTO grab_events(plan_id,actor_id,action,reason,before_json,after_json,created_at) VALUES (?,?,?,?,?,?,?)',
               (plan_id,user['id'],action,reason,json.dumps(before,ensure_ascii=False),json.dumps(after,ensure_ascii=False),int(time.time())))


def save(db, user, body):
    boss(user)
    reason = body.get('reason')
    if not isinstance(reason,str) or not 1 <= len(reason.strip()) <= 500:
        raise Error(400, '请填写操作原因（1至500字）')
    db.execute('BEGIN IMMEDIATE')
    row = get_plan(db,body['id']) if body.get('id') else None
    before = document(row) if row else None
    now = int(time.time())
    if row:
        if type(body.get('version')) is not int or body['version'] != row['version']:
            raise Error(409, '抢班计划已变化，请刷新')
        if row['closed'] or now >= before['rounds'][0]['opensAt']:
            raise Error(409, '已开始或已关闭的计划不能修改；可关闭计划后由老板补排')
    name = body.get('name')
    if not isinstance(name,str) or not 1 <= len(name.strip()) <= 80:
        raise Error(400, '请填写计划名称（1至80字）')
    start, end = scheduling.valid_date(body.get('startDate')), scheduling.valid_date(body.get('endDate'))
    if not 0 <= (date.fromisoformat(end)-date.fromisoformat(start)).days <= 30 or end == date.max.isoformat():
        raise Error(400, '排班范围须为1至31天，且须能表示凌晨班次结束日期')
    rounds = body.get('rounds')
    if not isinstance(rounds,list) or len(rounds) != 3:
        raise Error(400, '请设置三轮抢班')
    parsed = []
    for r in rounds:
        if not isinstance(r,dict) or type(r.get('quota')) is not int or not 0 <= r['quota'] <= 1000:
            raise Error(400, '每轮每人额度须为0至1000的整数')
        opens, closes = clock_value(r.get('opens')), clock_value(r.get('closes'))
        if opens >= closes or (parsed and opens < parsed[-1]['closesAt']):
            raise Error(400, '每轮结束须晚于开始，三轮须依次开放且不能重叠')
        parsed.append({**r, 'opensAt':opens, 'closesAt':closes})
    if parsed[0]['opensAt'] <= now:
        raise Error(400, '第一轮须设置在当前时间之后')
    if parsed[-1]['closesAt'] > clock_value(start+'T00:00'):
        raise Error(400, '三轮须在排班范围开始前结束')
    cells = body.get('cells')
    if not isinstance(cells,list) or not 1 <= len(cells) <= 2000:
        raise Error(400, '请设置1至2000个店铺班次名额')
    seen = set()
    for cell in cells:
        if not isinstance(cell,dict):
            raise Error(400, '班次名额格式无效')
        day = scheduling.valid_date(cell.get('date'))
        shop, slot, capacity = cell.get('shopId'), cell.get('slot'), cell.get('capacity')
        if not isinstance(shop,str) or not isinstance(slot,str) or slot not in scheduling.SLOTS or not start <= day <= end:
            raise Error(400, '班次日期、店铺或类型无效')
        if type(capacity) is not int or not 0 <= capacity <= 1000:
            raise Error(400, '名额须为0至1000的整数，0表示不开放')
        if not db.execute("SELECT 1 FROM shops WHERE id=? AND status='active'", (shop,)).fetchone():
            raise Error(400, '只能选择经营中的店铺')
        key = (day,shop,slot)
        if key in seen:
            raise Error(400, '同店同日同班名额不能重复设置')
        seen.add(key)
    # 不允许同一日期范围重复开计划，避免跨计划重复计数和超售。
    if db.execute('SELECT 1 FROM grab_plans WHERE start_date<=? AND end_date>=? AND id<>?', (end,start,row['id'] if row else '')).fetchone():
        raise Error(409, '该日期范围已有抢班计划，请使用原计划')
    plan_id = row['id'] if row else 'grab_'+secrets.token_hex(8)
    if row:
        db.execute('UPDATE grab_plans SET name=?,start_date=?,end_date=?,rounds_json=?,cells_json=?,version=version+1 WHERE id=?',
                   (name.strip(),start,end,json.dumps(parsed),json.dumps(cells),plan_id))
    else:
        db.execute('INSERT INTO grab_plans VALUES (?,?,?,?,?,?,1,0,?)', (plan_id,name.strip(),start,end,json.dumps(parsed),json.dumps(cells),now))
    log(db,user,plan_id,'update' if row else 'create',reason.strip(),before,document(get_plan(db,plan_id)))
    return {'ok':True,'id':plan_id}


def close(db,user,body):
    boss(user)
    reason = body.get('reason')
    if not isinstance(reason,str) or not 1 <= len(reason.strip()) <= 500:
        raise Error(400, '请填写关闭原因（1至500字）')
    db.execute('BEGIN IMMEDIATE')
    row = get_plan(db,body.get('id'))
    if type(body.get('version')) is not int or body['version'] != row['version'] or row['closed']:
        raise Error(409, '计划已变化或已关闭，请刷新')
    db.execute('UPDATE grab_plans SET closed=1,version=version+1 WHERE id=?',(row['id'],))
    log(db,user,row['id'],'close',reason.strip(),document(row),document(get_plan(db,row['id'])))
    return {'ok':True}


def overview(db,user):
    now = int(time.time())
    plans = []
    for row in db.execute('SELECT * FROM grab_plans ORDER BY start_date DESC,id'):
        plan = document(row)
        units = live_units(db,row['id'])
        seats = live_seats(db,row['id'])
        plan['currentRound'] = next((i+1 for i,r in enumerate(plan['rounds']) if r['opensAt'] <= now < r['closesAt']),None) if not row['closed'] else None
        plan['used'] = [sum(u['employee_id']==user['id'] and u['round_number']==i for u in units) for i in (1,2,3)]
        active = {r['id'] for r in db.execute("SELECT id FROM shops WHERE status='active'")}
        for cell in plan['cells']:
            cell['used'] = sum(s['date']==cell['date'] and s['slot']==cell['slot'] and s['shop_id']==cell['shopId'] for s in seats)
            cell['mine'] = any(s['employee_id']==user['id'] and s['date']==cell['date'] and s['slot']==cell['slot'] and s['shop_id']==cell['shopId'] for s in seats)
            cell['active'] = cell['shopId'] in active
        if user['role']=='boss':
            plan['history'] = [{'action':r['action'],'reason':r['reason'],'actorName':r['name'],'createdAt':r['created_at']}
                               for r in db.execute('SELECT e.*,u.name FROM grab_events e JOIN users u ON u.id=e.actor_id WHERE plan_id=? ORDER BY e.id DESC LIMIT 100',(row['id'],))]
        plans.append(plan)
    return {'serverNow':now,'plans':plans}


def claim(db,user,body):
    if user['role'] != 'employee':
        raise Error(403, '仅审核通过的员工可以抢班')
    key = body.get('requestId')
    if not isinstance(key,str) or not 16 <= len(key) <= 100:
        raise Error(400, '提交编号无效')
    payload = json.dumps(body,sort_keys=True)
    db.execute('BEGIN IMMEDIATE')
    old = db.execute('SELECT * FROM grab_requests WHERE request_id=?',(key,)).fetchone()
    if old:
        if old['actor_id'] != user['id'] or old['payload_json'] != payload:
            raise Error(409, '重复请求内容不一致')
        return json.loads(old['response_json'])
    row = get_plan(db,body.get('planId'))
    plan = document(row)
    now = int(time.time())
    if type(body.get('version')) is not int or body['version'] != row['version']:
        raise Error(409, '抢班设置已变化，请刷新')
    current = next((i+1 for i,r in enumerate(plan['rounds']) if r['opensAt'] <= now < r['closesAt']),None)
    if row['closed'] or not current:
        raise Error(409, '当前不在抢班开放时间内')
    day, slot, ids = scheduling.valid_date(body.get('date')), body.get('slot'), body.get('shopIds')
    if not isinstance(slot,str) or slot not in scheduling.SLOTS or not isinstance(ids,list) or not ids or any(not isinstance(i,str) for i in ids) or len(ids)>100 or len(set(ids))!=len(ids):
        raise Error(400, '请选择有效班次和不重复的店铺')
    shift = db.execute("SELECT * FROM schedules WHERE employee_id=? AND date=? AND slot=? AND status='active'", (user['id'],day,slot)).fetchone()
    if shift and shift['work_started']:
        raise Error(409, '已上班或已产生业务，不能通过抢班修改店铺')
    existing = set(json.loads(shift['shop_ids_json'])) if shift else set()
    if existing & set(ids):
        raise Error(409, '已负责所选店铺，请仅选择要增加的店铺')
    units = live_units(db,row['id'])
    seats = live_seats(db,row['id'])
    own = next((u for u in units if u['employee_id']==user['id'] and u['date']==day and u['slot']==slot),None)
    if not own and sum(u['employee_id']==user['id'] and u['round_number']==current for u in units) >= plan['rounds'][current-1]['quota']:
        raise Error(409, '本轮每人额度已用完')
    for shop in ids:
        cell = next((c for c in plan['cells'] if c['date']==day and c['slot']==slot and c['shopId']==shop),None)
        if not cell or not db.execute("SELECT 1 FROM shops WHERE id=? AND status='active'",(shop,)).fetchone():
            raise Error(409, '所选店铺班次未开放')
        used = sum(s['date']==day and s['slot']==slot and s['shop_id']==shop for s in seats)
        if used >= cell['capacity']:
            raise Error(409, '所选店铺班次名额已满，请刷新选择')
    before = scheduling.snapshot(db,shift) if shift else None
    shift_id = shift['id'] if shift else 'shift_'+secrets.token_hex(8)
    merged = sorted(existing | set(ids))
    if shift:
        db.execute('UPDATE schedules SET shop_ids_json=?,version=version+1,updated_at=? WHERE id=?',(json.dumps(merged),now,shift_id))
    else:
        db.execute('INSERT INTO schedules(id,date,slot,employee_id,shop_ids_json,created_at,updated_at) VALUES (?,?,?,?,?,?,?)',(shift_id,day,slot,user['id'],json.dumps(merged),now,now))
    # 一个日期/班次只占首次成功轮次的一份额度；后续增加店铺不再计份数。
    previous = db.execute('SELECT * FROM grab_units WHERE plan_id=? AND employee_id=? AND date=? AND slot=?',(row['id'],user['id'],day,slot)).fetchone()
    if previous:
        shops = sorted((own['shops'] if own else set()) | set(ids))
        db.execute('UPDATE grab_units SET schedule_id=?,round_number=?,shop_ids_json=? WHERE id=?',
                   (shift_id,own['round_number'] if own else current,json.dumps(shops),previous['id']))
    else:
        db.execute('INSERT INTO grab_units(plan_id,employee_id,date,slot,round_number,schedule_id,shop_ids_json,created_at) VALUES (?,?,?,?,?,?,?,?)',
                   (row['id'],user['id'],day,slot,current,shift_id,json.dumps(ids),now))
    unit_id = db.execute('SELECT id FROM grab_units WHERE plan_id=? AND employee_id=? AND date=? AND slot=?',
                         (row['id'],user['id'],day,slot)).fetchone()['id']
    for shop in ids:
        db.execute('UPDATE grab_seats SET retired=1 WHERE schedule_id=? AND shop_id=?',(shift_id,shop))
        db.execute('INSERT INTO grab_seats(unit_id,shop_id,schedule_id,employee_id) VALUES (?,?,?,?)',(unit_id,shop,shift_id,user['id']))
    after = scheduling.snapshot(db,db.execute('SELECT * FROM schedules WHERE id=?',(shift_id,)).fetchone())
    reason = f"三轮抢班：{plan['name']} · 第{current}轮"
    db.execute('INSERT INTO schedule_history(schedule_id,actor_id,action,reason,before_json,after_json,created_at) VALUES (?,?,?,?,?,?,?)',
               (shift_id,user['id'],'update' if shift else 'create',reason,json.dumps(before,ensure_ascii=False),json.dumps(after,ensure_ascii=False),now))
    log(db,user,row['id'],'claim',reason,None,{'scheduleId':shift_id,'date':day,'slot':slot,'shopIds':ids,'round':current})
    result = {'ok':True,'scheduleId':shift_id,'round':current}
    db.execute('INSERT INTO grab_requests VALUES (?,?,?,?)',(key,user['id'],payload,json.dumps(result)))
    return result
