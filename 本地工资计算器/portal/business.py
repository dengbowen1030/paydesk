"""逐笔分类业务；原提交班次与计薪归属班次分开存储。"""
import hashlib
import json
import re
import time
from datetime import datetime, timezone, timedelta
from decimal import Decimal, InvalidOperation

import proofs
import scheduling

KINDS = {
    'refund':('退款','refund'), 'transfer':('转账','transfer'),
    'usedDeposit':('顾客用存款','commission'), 'deposit':('顾客存款','deposit'),
    'cost':('成本','cost'), 'afterSales':('售后','afterSales')
}
REASSIGNABLE = set(KINDS)
TZ = timezone(timedelta(hours=8))


class BusinessError(Exception):
    def __init__(self,status,message):
        self.status,self.message=status,message


def initialize(db):
    db.executescript('''
      CREATE TABLE IF NOT EXISTS business_entries (
        id TEXT PRIMARY KEY, source_shift_id TEXT NOT NULL REFERENCES schedules(id),
        target_shift_id TEXT NOT NULL REFERENCES schedules(id), shop_id TEXT NOT NULL REFERENCES shops(id),
        submitter_id TEXT NOT NULL REFERENCES users(id), type TEXT NOT NULL, amount_cents INTEGER NOT NULL,
        occurred_at TEXT NOT NULL, files_json TEXT NOT NULL, note TEXT NOT NULL,
        first_submitted_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, version INTEGER NOT NULL,
        checked_status TEXT NOT NULL DEFAULT 'pending');
      CREATE TABLE IF NOT EXISTS business_versions (
        id INTEGER PRIMARY KEY AUTOINCREMENT, entry_id TEXT NOT NULL REFERENCES business_entries(id),
        actor_id TEXT NOT NULL REFERENCES users(id), reason TEXT NOT NULL,
        before_json TEXT, after_json TEXT NOT NULL, created_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS business_requests (
        request_id TEXT PRIMARY KEY, actor_id TEXT NOT NULL REFERENCES users(id),
        payload_hash TEXT NOT NULL, response_json TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS business_attribution (
        entry_id TEXT PRIMARY KEY REFERENCES business_entries(id),mode TEXT NOT NULL,
        max_work_id INTEGER NOT NULL);
    ''')


def valid_id(value):
    if not isinstance(value,str) or not re.fullmatch(r'[A-Za-z0-9_-]{16,80}',value):
        raise BusinessError(400,'业务编号无效，请重新打开录入表单')
    return value


def can_view(db,user,row):
    owner=db.execute('SELECT employee_id FROM schedules WHERE id=?',(row['target_shift_id'],)).fetchone()
    return user['role']=='boss' or row['submitter_id']==user['id'] or owner['employee_id']==user['id']


def check_edit(db,user,row):
    if not row:
        return
    if user['role']!='boss' and (row['submitter_id']!=user['id'] or int(time.time())>=row['first_submitted_at']+86400):
        raise BusinessError(403,'仅提交人可在首次提交后24小时内修改；其他情况请联系老板')


def snapshot(db,row):
    source=db.execute('SELECT * FROM schedules WHERE id=?',(row['source_shift_id'],)).fetchone()
    target=db.execute('SELECT * FROM schedules WHERE id=?',(row['target_shift_id'],)).fetchone()
    submitter=db.execute('SELECT name FROM users WHERE id=?',(row['submitter_id'],)).fetchone()
    shop=db.execute('SELECT name FROM shops WHERE id=?',(row['shop_id'],)).fetchone()
    attribution=db.execute('SELECT mode FROM business_attribution WHERE entry_id=?',(row['id'],)).fetchone()
    return {'id':row['id'],'attributionMode':attribution['mode'] if attribution else 'manual','sourceShiftId':row['source_shift_id'],'targetShiftId':row['target_shift_id'],
            'shopId':row['shop_id'],'shopName':shop['name'],'submitterId':row['submitter_id'],'submitterName':submitter['name'],
            'source':scheduling.snapshot(db,source),'target':scheduling.snapshot(db,target),
            'type':row['type'],'typeName':KINDS[row['type']][0],'formulaModule':KINDS[row['type']][1],
            'amount':row['amount_cents']/100,'occurredAt':row['occurred_at'],'files':json.loads(row['files_json']),
            'note':row['note'],'firstSubmittedAt':row['first_submitted_at'],'updatedAt':row['updated_at'],
            'version':row['version'],'checkedStatus':row['checked_status']}


def list_entries(db,user,source_id):
    source=proofs.access(db,user,source_id)
    rows=db.execute('''SELECT * FROM business_entries WHERE source_shift_id=? OR target_shift_id=?
                       ORDER BY first_submitted_at DESC,id''',(source_id,source_id)).fetchall()
    result=[]
    for row in rows:
        if not can_view(db,user,row):
            continue
        data=snapshot(db,row)
        data['canEdit']=user['role']=='boss' or row['submitter_id']==user['id'] and int(time.time())<row['first_submitted_at']+86400
        data['history']=[{'actorName':h['name'],'reason':h['reason'],'createdAt':h['created_at'],
                          'before':json.loads(h['before_json']),'after':json.loads(h['after_json'])}
                         for h in db.execute('''SELECT v.*,u.name FROM business_versions v JOIN users u ON u.id=v.actor_id
                                                WHERE v.entry_id=? ORDER BY v.id DESC''',(row['id'],))]
        result.append(data)
    shift=scheduling.snapshot(db,source)
    material_shops={r['shop_id'] for r in db.execute("SELECT shop_id FROM proofs WHERE shift_id=? AND phase='start'",(source_id,))}
    # Submitted start materials provide the default shop selection; assignments
    # remain authoritative and are never silently removed by this UI shortcut.
    if material_shops:
        selected=[(i,n) for i,n in zip(shift['shopIds'],shift['shopNames']) if i in material_shops]
        shift['shopIds']=[i for i,n in selected];shift['shopNames']=[n for i,n in selected]
    return {'shift':shift,'rows':result,'serverNow':int(time.time())}


def window_targets(db,shop_id,at,max_work_id=9223372036854775807):
    """An employee's first click in each merged shift opens a global window."""
    latest={}
    for row in db.execute('''SELECT s.*,MIN(w.entered_at) AS actual_start,MIN(w.id) AS first_entry
                             FROM schedules s JOIN work_entries w ON w.shift_id=s.id
                             WHERE w.entered_at<=? AND w.id<=? GROUP BY s.id ORDER BY actual_start DESC,first_entry DESC''',(at,max_work_id)):
        if row['employee_id'] not in latest:latest[row['employee_id']]=row
    return [row for row in latest.values() if row['status']=='active' and shop_id in json.loads(row['shop_ids_json'])]


def targets(db,user,source_id,shop_id,selected_date,entry_id=None):
    proofs.access(db,user,source_id,shop_id)
    scheduling.valid_date(selected_date)
    rows=db.execute("SELECT * FROM schedules WHERE date=? AND status='active' ORDER BY slot,id",(selected_date,)).fetchall()
    # 仅返回选择归属所需的班次、姓名和店铺，不返回账号、工资及核算资料。
    at=int(time.time())
    maximum=9223372036854775807
    if entry_id:
        entry=db.execute('SELECT * FROM business_entries WHERE id=?',(entry_id,)).fetchone()
        if entry:
            if not can_view(db,user,entry):raise BusinessError(403,'无权查看该笔业务')
            at=entry['first_submitted_at']
            stored=db.execute("SELECT max_work_id FROM business_attribution WHERE entry_id=? AND mode='window'",(entry_id,)).fetchone()
            if stored:maximum=stored['max_work_id']
    minimal=lambda row:{k:v for k,v in scheduling.snapshot(db,row).items() if k in ('id','date','slot','employeeId','employeeName','shopIds','shopNames')}
    return {'rows':[minimal(row) for row in rows if shop_id in json.loads(row['shop_ids_json'])],
            'windowRows':[minimal(row) for row in window_targets(db,shop_id,at,maximum)],'attributionAt':at}


def upload(db,user,root,entry_id,source_id,shop_id,payload):
    valid_id(entry_id)
    old=db.execute('SELECT * FROM business_entries WHERE id=?',(entry_id,)).fetchone()
    check_edit(db,user,old)
    if old and old['source_shift_id']!=source_id:
        raise BusinessError(400,'原提交班次不能更换')
    # 老板可以修订其他员工提交的记录；员工仍只能从本人的原提交班次上传。
    source=db.execute('SELECT * FROM schedules WHERE id=?',(source_id,)).fetchone()
    if old and user['role']=='boss':
        proofs.access(db,user,source_id,shop_id)
    else:
        proofs.access(db,user,source_id,shop_id)
    if source['status']!='active':
        raise BusinessError(409,'原排班已取消，不能录入业务')
    return proofs.store_image(db,user,root,source_id,shop_id,'business:'+entry_id,payload)


def save(db,user,body):
    entry_id=valid_id(body.get('id'))
    db.execute('BEGIN IMMEDIATE')
    old=db.execute('SELECT * FROM business_entries WHERE id=?',(entry_id,)).fetchone()
    check_edit(db,user,old)
    source_id=body.get('sourceShiftId')
    if old and old['source_shift_id']!=source_id:
        raise BusinessError(400,'实际提交人和原提交班次不能更换')
    source=proofs.access(db,user,source_id,body.get('shopId'))
    if source['status']!='active':
        raise BusinessError(409,'原班次已取消')
    request_id=body.get('requestId')
    if not isinstance(request_id,str) or not 16<=len(request_id)<=100:
        raise BusinessError(400,'提交标识无效')
    digest=hashlib.sha256(json.dumps(body,sort_keys=True).encode()).hexdigest()
    prior=db.execute('SELECT * FROM business_requests WHERE request_id=?',(request_id,)).fetchone()
    if prior:
        if prior['actor_id']!=user['id'] or prior['payload_hash']!=digest:
            raise BusinessError(409,'重复提交内容不一致')
        return json.loads(prior['response_json'])
    if type(body.get('version')) is not int or body['version']!=(old['version'] if old else 0):
        raise BusinessError(409,'记录已变化，请重新打开后修改')
    kind=body.get('type')
    if not isinstance(kind,str) or kind not in KINDS:
        raise BusinessError(400,'请选择有效业务类别')
    try:
        amount=Decimal(str(body.get('amount')))
        if not amount.is_finite() or amount<=0 or amount>Decimal('999999999.99') or amount!=amount.quantize(Decimal('.01')):
            raise InvalidOperation()
        cents=int(amount*100)
    except (InvalidOperation,ValueError,TypeError):
        raise BusinessError(400,'金额须为正数，最多2位小数；不支持未确认的售后负数联动')
    try:
        occurred=datetime.fromisoformat(body.get('occurredAt',''))
        if occurred.tzinfo is None:
            raise ValueError()
        occurred=occurred.astimezone(TZ).isoformat(timespec='seconds')
    except (ValueError,TypeError):
        raise BusinessError(400,'请填写有效的业务发生时间')
    target_id=body.get('targetShiftId') or source_id
    attribution_mode=body.get('attributionMode','manual')
    maximum=db.execute('SELECT COALESCE(MAX(id),0) FROM work_entries').fetchone()[0]
    if body.get('attributionMode')=='window':
        employee_id=body.get('targetEmployeeId')
        if not isinstance(employee_id,str):raise BusinessError(400,'请选择业绩归属员工')
        at=old['first_submitted_at'] if old else int(time.time())
        stored=db.execute("SELECT max_work_id FROM business_attribution WHERE entry_id=? AND mode='window'",(entry_id,)).fetchone()
        if stored:maximum=stored['max_work_id']
        target=next((r for r in window_targets(db,body['shopId'],at,maximum) if r['employee_id']==employee_id),None)
        if not target:raise BusinessError(409,'该员工没有可用的实际上班归属窗口，请核实历史班次')
        if target_id!=target['id']:raise BusinessError(409,'归属窗口已变化，请重新选择员工并确认班次')
        target_id=target['id']
    target=db.execute("SELECT * FROM schedules WHERE id=? AND status='active'",(target_id,)).fetchone()
    if not target or body.get('shopId') not in json.loads(target['shop_ids_json']):
        raise BusinessError(400,'请选择对应店铺中有效的归属班次')
    files,note,reason=body.get('files'),body.get('note',''),str(body.get('reason','')).strip()
    if not isinstance(files,list) or not 1<=len(files)<=3 or any(not isinstance(i,str) for i in files) or len(set(files))!=len(files):
        raise BusinessError(400,'每笔业务至少1张截图，最多3张，不能重复')
    if not isinstance(note,str) or len(note)>2000:
        raise BusinessError(400,'备注最多2000字')
    if old and not 1<=len(reason)<=500:
        raise BusinessError(400,'修改记录须填写原因（最多500字）')
    for file_id in files:
        asset=db.execute('SELECT * FROM proof_files WHERE id=?',(file_id,)).fetchone()
        if not asset or asset['phase']!='business:'+entry_id or asset['shift_id']!=source_id or asset['shop_id']!=body['shopId']:
            raise BusinessError(400,'截图不属于本笔业务，请重新选择图片')
    now=int(time.time())
    before=snapshot(db,old) if old else None
    if old:
        db.execute('''UPDATE business_entries SET target_shift_id=?,shop_id=?,type=?,amount_cents=?,occurred_at=?,
                       files_json=?,note=?,updated_at=?,version=version+1,checked_status='pending' WHERE id=?''',
                   (target_id,body['shopId'],kind,cents,occurred,json.dumps(files),note,now,entry_id))
    else:
        db.execute('INSERT INTO business_entries VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                   (entry_id,source_id,target_id,body['shopId'],user['id'],kind,cents,occurred,json.dumps(files),note,now,now,1,'pending'))
    db.execute('INSERT INTO business_attribution VALUES (?,?,?) ON CONFLICT(entry_id) DO UPDATE SET mode=excluded.mode,max_work_id=excluded.max_work_id',
               (entry_id,'window' if attribution_mode=='window' else 'manual',maximum))
    for shift_id in {source_id,target_id}:
        db.execute('UPDATE schedules SET work_started=1,version=version+1 WHERE id=? AND work_started=0',(shift_id,))
    after=snapshot(db,db.execute('SELECT * FROM business_entries WHERE id=?',(entry_id,)).fetchone())
    import review
    review.invalidate_business(db,user,before,after)
    db.execute('INSERT INTO business_versions(entry_id,actor_id,reason,before_json,after_json,created_at) VALUES (?,?,?,?,?,?)',
               (entry_id,user['id'],reason or '首次录入业务',json.dumps(before,ensure_ascii=False),json.dumps(after,ensure_ascii=False),now))
    result={'ok':True,'entry':after}
    db.execute('INSERT INTO business_requests VALUES (?,?,?,?)',(request_id,user['id'],digest,json.dumps(result,ensure_ascii=False)))
    return result


def file_access(db,user,root,file_id):
    asset=db.execute('SELECT * FROM proof_files WHERE id=?',(file_id,)).fetchone()
    if not asset or not asset['phase'].startswith('business:'):
        raise BusinessError(404,'业务图片不存在')
    entry_id=asset['phase'].split(':',1)[1]
    entry=db.execute('SELECT * FROM business_entries WHERE id=?',(entry_id,)).fetchone()
    import handoff
    permitted=(can_view(db,user,entry) or handoff.can_read_shop(db,user,entry['shop_id'])) if entry else user['role']=='boss' or asset['uploader_id']==user['id']
    if not permitted:
        raise BusinessError(403,'无权查看本笔业务图片')
    target=root/(asset['id']+'.'+asset['extension'])
    if not target.is_file():
        raise BusinessError(404,'图片文件不存在')
    return target,asset['content_type']
