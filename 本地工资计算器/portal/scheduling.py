"""基础排班：明确日期、多店同班、版本校验和可见的变更历史。"""
import json
import secrets
import time
from datetime import date, datetime, timedelta, timezone

SLOTS = {
    'morning': ('早班', '06:00', '13:00'),
    'afternoon': ('下午班', '13:00', '18:00'),
    'evening': ('晚班', '18:00', '23:00'),
    'overnight': ('凌晨班', '23:00', '06:00'),
}


class ScheduleError(Exception):
    def __init__(self, status, message):
        self.status, self.message = status, message


def today_beijing():
    return datetime.now(timezone(timedelta(hours=8))).date().isoformat()


def valid_date(value):
    try:
        if not isinstance(value, str) or date.fromisoformat(value).isoformat() != value:
            raise ValueError()
        return value
    except ValueError:
        raise ScheduleError(400, '请选择有效的排班日期')


def initialize(db):
    db.executescript('''
      CREATE TABLE IF NOT EXISTS schedules (
        id TEXT PRIMARY KEY, date TEXT NOT NULL, slot TEXT NOT NULL,
        employee_id TEXT NOT NULL REFERENCES users(id),
        shop_ids_json TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active',
        version INTEGER NOT NULL DEFAULT 1, work_started INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
      CREATE UNIQUE INDEX IF NOT EXISTS one_employee_slot
        ON schedules(employee_id,date,slot) WHERE status='active';
      CREATE TABLE IF NOT EXISTS schedule_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT, schedule_id TEXT NOT NULL REFERENCES schedules(id),
        actor_id TEXT NOT NULL REFERENCES users(id), action TEXT NOT NULL,
        reason TEXT NOT NULL, before_json TEXT, after_json TEXT NOT NULL, created_at INTEGER NOT NULL);
    ''')


def snapshot(db, row):
    ids = json.loads(row['shop_ids_json'])
    names = {r['id']: r['name'] for r in db.execute('SELECT id,name FROM shops')}
    employee = db.execute('SELECT name FROM users WHERE id=?', (row['employee_id'],)).fetchone()
    start = f"{row['date']}T{SLOTS[row['slot']][1]}:00+08:00"
    end_date = date.fromisoformat(row['date']) + timedelta(days=row['slot'] == 'overnight')
    end = f"{end_date.isoformat()}T{SLOTS[row['slot']][2]}:00+08:00"
    return {'id':row['id'], 'date':row['date'], 'slot':row['slot'],
            'employeeId':row['employee_id'], 'employeeName':employee['name'],
            'shopIds':ids, 'shopNames':[names.get(i,'历史店铺') for i in ids],
            'status':row['status'], 'version':row['version'],
            'workStarted':bool(row['work_started']), 'startsAt':start, 'endsAt':end}


def list_rows(db, user, selected_date):
    valid_date(selected_date)
    sql, args = "SELECT * FROM schedules WHERE date=? AND status='active'", [selected_date]
    if user['role'] != 'boss':
        sql += ' AND employee_id=?'
        args.append(user['id'])
    return [snapshot(db,r) for r in db.execute(sql+' ORDER BY slot,created_at,id', args)]


def week_rows(db, user, selected_date):
    valid_date(selected_date)
    selected = date.fromisoformat(selected_date)
    monday = selected - timedelta(days=selected.weekday())
    try:
        sunday = monday + timedelta(days=6)
    except OverflowError:
        raise ScheduleError(400, '所选日期超出可查询的完整周范围')
    sql = "SELECT * FROM schedules WHERE date>=? AND date<=? AND status='active'"
    args = [monday.isoformat(), sunday.isoformat()]
    if user['role'] != 'boss':
        sql += ' AND employee_id=?'
        args.append(user['id'])
    rows=[snapshot(db,r) for r in db.execute(sql+' ORDER BY date,slot,created_at,id',args)]
    if user['role']=='boss':
        import payroll
        for shift in rows:
            latest=db.execute('SELECT snapshot_json FROM payroll_snapshots WHERE shift_id=? ORDER BY revision DESC LIMIT 1',(shift['id'],)).fetchone()
            if latest:
                frozen=json.loads(latest['snapshot_json'])
                booking=frozen['inputs'].get('bookingShopId')
                if booking in shift['shopIds']:
                    current=payroll.unit(db,user,shift['id'])
                    shift['wageDisplay']={'bookingShopId':booking,'amountCents':frozen['calculation']['amountCents'],'stale':current['stale'] or bool(current['issues'])}
    import history_roster
    historical=history_roster.week_rows(db,user,monday.isoformat(),sunday.isoformat())
    return {'start':monday.isoformat(),'end':sunday.isoformat(),'rows':rows+historical}


def history(db, user, selected_date):
    valid_date(selected_date)
    # 日期匹配变更前或变更后，因此跨日期调整也能在原日期找到。
    rows = db.execute('''SELECT h.*,u.name actor_name FROM schedule_history h
                         JOIN users u ON u.id=h.actor_id
                         WHERE json_extract(h.before_json,'$.date')=?
                            OR json_extract(h.after_json,'$.date')=? ORDER BY h.id DESC''',
                      (selected_date,selected_date)).fetchall()
    result = []
    for row in rows:
        before, after = json.loads(row['before_json']), json.loads(row['after_json'])
        if user['role'] != 'boss' and not any(s and s['employeeId']==user['id'] for s in (before,after)):
            continue
        result.append({'id':row['id'],'scheduleId':row['schedule_id'],'actorName':row['actor_name'],
                       'action':row['action'],'reason':row['reason'],'before':before,'after':after,
                       'createdAt':row['created_at']})
    return result


def save(db, actor, action, body, reason):
    if action not in ('create', 'update', 'cancel'):
        raise ScheduleError(400, '排班操作无效')
    if action != 'create' and (not isinstance(body.get('id'), str) or not body['id']):
        raise ScheduleError(400, '排班编号无效')
    db.execute('BEGIN IMMEDIATE')
    row, before = None, None
    if action != 'create':
        row = db.execute('SELECT * FROM schedules WHERE id=?', (body.get('id'),)).fetchone()
        if not row:
            raise ScheduleError(404,'排班不存在')
        if type(body.get('version')) is not int or body['version'] != row['version']:
            raise ScheduleError(409,'排班已被修改，请关闭弹窗并刷新后重试')
        if row['status'] != 'active':
            raise ScheduleError(409,'该排班已取消')
        if row['work_started']:
            raise ScheduleError(409,'该班已产生业务，需单独处理交接及工资归属，不能直接调整或取消')
        before = snapshot(db,row)
    now = int(time.time())
    if action == 'cancel':
        db.execute("UPDATE schedules SET status='cancelled',version=version+1,updated_at=? WHERE id=?", (now,row['id']))
        target_id = row['id']
    else:
        selected_date, slot = valid_date(body.get('date')), body.get('slot')
        if not isinstance(slot,str) or slot not in SLOTS:
            raise ScheduleError(400,'班次无效')
        if slot == 'overnight' and selected_date == date.max.isoformat():
            raise ScheduleError(400, '凌晨班结束日期超出有效范围')
        if not isinstance(body.get('employeeId'), str) or not body['employeeId']:
            raise ScheduleError(400, '请选择有效员工')
        employee = db.execute("SELECT id FROM users WHERE id=? AND role='employee' AND status='approved'", (body.get('employeeId'),)).fetchone()
        if not employee:
            raise ScheduleError(400,'请选择审核通过且未停用的员工')
        ids = body.get('shopIds')
        if not isinstance(ids,list) or not ids or len(ids)>100 or any(not isinstance(i,str) for i in ids) or len(set(ids))!=len(ids):
            raise ScheduleError(400,'请至少选择一家店铺，且不要重复选择')
        for shop_id in ids:
            shop = db.execute('SELECT status FROM shops WHERE id=?', (shop_id,)).fetchone()
            # 已停用店铺可在原排班中保留，不可新增关联。
            if not shop or (shop['status']!='active' and (not before or shop_id not in before['shopIds'])):
                raise ScheduleError(400,'不能安排不存在或已停用的店铺')
        duplicate = db.execute("SELECT id FROM schedules WHERE date=? AND slot=? AND employee_id=? AND status='active' AND id<>?",
                               (selected_date,slot,employee['id'],row['id'] if row else '')).fetchone()
        if duplicate:
            raise ScheduleError(409,'该员工同日同班已有排班，请编辑原记录添加负责店铺')
        if row:
            target_id=row['id']
            db.execute('''UPDATE schedules SET date=?,slot=?,employee_id=?,shop_ids_json=?,
                          version=version+1,updated_at=? WHERE id=?''',
                       (selected_date,slot,employee['id'],json.dumps(ids),now,target_id))
        else:
            target_id='shift_'+secrets.token_hex(8)
            db.execute('''INSERT INTO schedules(id,date,slot,employee_id,shop_ids_json,created_at,updated_at)
                          VALUES (?,?,?,?,?,?,?)''',(target_id,selected_date,slot,employee['id'],json.dumps(ids),now,now))
    after = snapshot(db,db.execute('SELECT * FROM schedules WHERE id=?',(target_id,)).fetchone())
    if before and db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='grab_seats'").fetchone():
        # 老板调整导致占位失效时永久释放；之后手工加回不复活旧抢班占位。
        if after['status']!='active' or any(before[k]!=after[k] for k in ('employeeId','date','slot')):
            db.execute('UPDATE grab_seats SET retired=1 WHERE schedule_id=?',(target_id,))
        else:
            for shop in set(before['shopIds'])-set(after['shopIds']):
                db.execute('UPDATE grab_seats SET retired=1 WHERE schedule_id=? AND shop_id=?',(target_id,shop))
    db.execute('''INSERT INTO schedule_history(schedule_id,actor_id,action,reason,before_json,after_json,created_at)
                  VALUES (?,?,?,?,?,?,?)''',
               (target_id,actor['id'],action,reason,json.dumps(before,ensure_ascii=False),json.dumps(after,ensure_ascii=False),now))
    return target_id, before, after
