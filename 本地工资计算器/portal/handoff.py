"""上班进入与记录授权；点击时间确定业务归属窗口，不直接生成工资。"""
import json
import time
from datetime import datetime
import scheduling


class HandoffError(Exception):
    def __init__(self, status, message):
        self.status, self.message = status, message


def initialize(db):
    db.executescript('''
      CREATE TABLE IF NOT EXISTS record_admins (
        user_id TEXT PRIMARY KEY REFERENCES users(id));
      CREATE TABLE IF NOT EXISTS work_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        shift_id TEXT NOT NULL REFERENCES schedules(id),
        shop_id TEXT NOT NULL REFERENCES shops(id),
        employee_id TEXT NOT NULL REFERENCES users(id),
        entered_at INTEGER NOT NULL,
        UNIQUE(shift_id,shop_id));
    ''')


def is_manager(db, user):
    return user['role']=='boss' or db.execute('SELECT 1 FROM record_admins WHERE user_id=?',(user['id'],)).fetchone() is not None


def recent(db, shop_id):
    return [r['employee_id'] for r in db.execute('''SELECT employee_id,MAX(id) latest FROM work_entries
               WHERE shop_id=? GROUP BY employee_id ORDER BY latest DESC LIMIT 4''',(shop_id,))]


def can_read_shop(db, user, shop_id):
    return is_manager(db,user) or user['id'] in recent(db,shop_id)


def access_summary(db, user):
    ids=[s['id'] for s in db.execute('SELECT id FROM shops') if can_read_shop(db,user,s['id'])]
    manager=is_manager(db,user)
    if not ids and not manager:
        raise HandoffError(403,'你已不在各店最近上班的4位员工内，请从本人当前排班点击上班')
    return {'shopIds':sorted(ids),'recordsManager':manager}


def decorate(db, user, shift):
    started=[r['shop_id'] for r in db.execute('SELECT shop_id FROM work_entries WHERE shift_id=?',(shift['id'],))]
    now=time.time()
    return {**shift,'startedShopIds':started,'canStartWork':shift['employeeId']==user['id'] and shift['status']=='active'
            and datetime.fromisoformat(shift['startsAt']).timestamp()<=now<datetime.fromisoformat(shift['endsAt']).timestamp()}


def workspace_shifts(db, user):
    rows=scheduling.list_rows(db,user,scheduling.today_beijing())
    if user['role']!='boss':
        # 凌晨过零点仍可从首页进入昨日归属的凌晨班。
        for raw in db.execute("SELECT * FROM schedules WHERE employee_id=? AND date<? AND status='active' AND slot='overnight'",(user['id'],scheduling.today_beijing())):
            shift=scheduling.snapshot(db,raw)
            if datetime.fromisoformat(shift['startsAt']).timestamp()<=time.time()<datetime.fromisoformat(shift['endsAt']).timestamp():
                rows.append(shift)
    return [decorate(db,user,s) for s in rows]


def start(db, user, body):
    db.execute('BEGIN IMMEDIATE')
    row=db.execute('SELECT * FROM schedules WHERE id=?',(body.get('shiftId'),)).fetchone()
    if not row or row['employee_id']!=user['id']:
        raise HandoffError(403,'只能从本人的排班点击上班')
    if row['status']!='active':
        raise HandoffError(409,'该排班已取消')
    ids=body.get('shopIds')
    assigned=json.loads(row['shop_ids_json'])
    if not isinstance(ids,list) or not ids or any(not isinstance(i,str) for i in ids) or len(ids)!=len(set(ids)) or not set(ids)<=set(assigned):
        raise HandoffError(400,'请选择本班负责的店铺')
    # 已提交的重试不刷新排序；不同店铺独立开始。
    missing=[i for i in ids if not db.execute('SELECT 1 FROM work_entries WHERE shift_id=? AND shop_id=?',(row['id'],i)).fetchone()]
    if missing:
        snapshot=scheduling.snapshot(db,row)
        now=int(time.time())
        if not datetime.fromisoformat(snapshot['startsAt']).timestamp()<=now<datetime.fromisoformat(snapshot['endsAt']).timestamp():
            raise HandoffError(409,'请在本班开始后、结束前点击上班；凌晨班按开始日期归属')
        for shop_id in missing:
            shop=db.execute('SELECT status FROM shops WHERE id=?',(shop_id,)).fetchone()
            if not shop or shop['status']!='active':
                raise HandoffError(409,'该店铺已停用，不能开始上班')
            db.execute('INSERT INTO work_entries(shift_id,shop_id,employee_id,entered_at) VALUES (?,?,?,?)',
                       (row['id'],shop_id,user['id'],now))
        db.execute('UPDATE schedules SET work_started=1,version=version+1 WHERE id=? AND work_started=0',(row['id'],))
    permitted=[i for i in ids if can_read_shop(db,user,i)]
    if not permitted:
        raise HandoffError(403,'这次上班已不在该店最近4位员工内，不能重新点击恢复权限')
    return {'ok':True,'shopIds':permitted}


def redact_shift(shift, allowed):
    ids=[s for s in shift['shopIds'] if s in allowed]
    return {**shift,'shopIds':ids,'shopNames':[n for s,n in zip(shift['shopIds'],shift['shopNames']) if s in allowed]}


def records(db, user, selected_date):
    import proofs
    import business
    scheduling.valid_date(selected_date)
    shops=[dict(s) for s in db.execute('SELECT * FROM shops ORDER BY created_at,id') if can_read_shop(db,user,s['id'])]
    if not shops and not is_manager(db,user):
        raise HandoffError(403,'仅各店最近点击上班的4位不同员工可进入，请先从本人排班点击上班；老板和记录管理员可随时查看')
    allowed={s['id'] for s in shops}
    bundles=[]
    for raw in db.execute("SELECT * FROM schedules WHERE date=? AND status='active' ORDER BY slot,created_at,id",(selected_date,)):
        if not set(json.loads(raw['shop_ids_json'])) & allowed:
            continue
        shift=redact_shift(scheduling.snapshot(db,raw),allowed)
        own=raw['employee_id']==user['id']
        proof_rows=[]
        for p in db.execute('SELECT * FROM proofs WHERE shift_id=? ORDER BY first_submitted_at,id',(raw['id'],)):
            if p['shop_id'] not in allowed:
                continue
            item=proofs.document(p)
            checked=db.execute('SELECT status,proof_versions_json FROM review_shops WHERE shift_id=? AND shop_id=?',(raw['id'],p['shop_id'])).fetchone()
            current={r['phase']:r['version'] for r in db.execute('SELECT phase,version FROM proofs WHERE shift_id=? AND shop_id=?',(raw['id'],p['shop_id']))}
            item['checkedStatus']='confirmed' if checked and checked['status']=='checked' and json.loads(checked['proof_versions_json'])==current else 'pending'
            item['submitterName']=db.execute('SELECT name FROM users WHERE id=?',(p['submitter_id'],)).fetchone()['name']
            item['canEdit']=user['role']=='boss' or own and int(time.time())<p['first_submitted_at']+86400
            proof_rows.append(item)
        business_rows=[]
        for b in db.execute('SELECT * FROM business_entries WHERE source_shift_id=? OR target_shift_id=? ORDER BY first_submitted_at,id',(raw['id'],raw['id'])):
            if b['shop_id'] not in allowed:
                continue
            item=business.snapshot(db,b)
            item['source']=redact_shift(item['source'],allowed)
            item['target']=redact_shift(item['target'],allowed)
            item['canEdit']=user['role']=='boss' or b['submitter_id']==user['id'] and int(time.time())<b['first_submitted_at']+86400
            # 他人的卡片只读；详情表单仍使用原来的本人/老板权限。
            item['detailShiftId']=raw['id'] if user['role']=='boss' or own else ''
            business_rows.append(item)
        bundles.append({'shift':shift,'proofs':proof_rows,'business':business_rows,'canOpenDetails':user['role']=='boss' or own})
    members=[]
    for shop in shops:
        people=[]
        for index,employee_id in enumerate(recent(db,shop['id'])):
            person=db.execute('SELECT id,name,status FROM users WHERE id=?',(employee_id,)).fetchone()
            if person['status']=='approved':
                people.append({'id':person['id'],'name':person['name'],'position':index+1})
        members.append({'shopId':shop['id'],'people':people})
    return {'shops':shops,'rows':[b['shift'] for b in bundles],'bundles':bundles,'accessMembers':members,
            'recordsManager':is_manager(db,user)}
