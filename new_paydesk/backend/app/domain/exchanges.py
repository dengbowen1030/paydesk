"""员工退班、转班、换班。对方确认时原子变更排班，不经过老板审批。"""
import json
import secrets
import time
from datetime import datetime
import scheduling
import grabbing

Error=scheduling.ScheduleError


def initialize(db):
    db.executescript('''
      CREATE TABLE IF NOT EXISTS shift_requests (
        id TEXT PRIMARY KEY, kind TEXT NOT NULL, applicant_id TEXT NOT NULL REFERENCES users(id),
        recipient_id TEXT REFERENCES users(id), source_id TEXT NOT NULL REFERENCES schedules(id),
        target_id TEXT REFERENCES schedules(id), source_version INTEGER NOT NULL, target_version INTEGER,
        source_shops_json TEXT NOT NULL, target_shops_json TEXT NOT NULL, snapshot_json TEXT NOT NULL,
        status TEXT NOT NULL, reason TEXT NOT NULL, response_reason TEXT, version INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL, resolved_at INTEGER);
      CREATE TABLE IF NOT EXISTS shift_request_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT, request_id TEXT NOT NULL REFERENCES shift_requests(id),
        actor_id TEXT NOT NULL REFERENCES users(id), action TEXT NOT NULL, reason TEXT NOT NULL,
        details_json TEXT NOT NULL, created_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS shift_request_retries (
        request_key TEXT PRIMARY KEY, actor_id TEXT NOT NULL, payload_json TEXT NOT NULL, result_json TEXT NOT NULL);
    ''')


def employee(user):
    if user['role']!='employee':raise Error(403,'退班、转班和换班由员工本人操作，老板仅查看历史')


def row_by_id(db,shift_id):
    if not isinstance(shift_id,str) or not shift_id:raise Error(400,'班次编号无效')
    row=db.execute('SELECT * FROM schedules WHERE id=?',(shift_id,)).fetchone()
    if not row:raise Error(404,'班次不存在')
    return row


def eligible(db,row):
    if row['status']!='active':raise Error(409,'班次已取消')
    if row['work_started']:raise Error(409,'已经上班或提交材料、业务，不能退班、转班或换班')
    if time.time()>=datetime.fromisoformat(scheduling.snapshot(db,row)['startsAt']).timestamp():
        raise Error(409,'班次已到开始时间，不能退班、转班或换班')
    if not db.execute("SELECT 1 FROM users WHERE id=? AND status='approved'",(row['employee_id'],)).fetchone():
        raise Error(409,'相关员工已停用或不可用')


def shops_checked(row,ids):
    if (not isinstance(ids,list) or not ids or len(ids)>100 or any(not isinstance(i,str) for i in ids)
            or len(set(ids))!=len(ids) or not set(ids)<=set(json.loads(row['shop_ids_json']))):
        raise Error(400,'请选择本班负责的店铺，且不要重复选择')
    return sorted(ids)


def reason_checked(value):
    if not isinstance(value,str) or not 1<=len(value.strip())<=500:raise Error(400,'请填写原因（1至500字）')
    return value.strip()


def check_version(row,value):
    if type(value) is not int or row['version']!=value:raise Error(409,'班次已变化，请刷新后重新发起')


def begin(db,user,body,action):
    employee(user)
    key=body.get('requestId')
    if not isinstance(key,str) or not 16<=len(key)<=100:raise Error(400,'提交标识无效')
    encoded=json.dumps({'action':action,'body':body},sort_keys=True)
    db.execute('BEGIN IMMEDIATE')
    old=db.execute('SELECT * FROM shift_request_retries WHERE request_key=?',(key,)).fetchone()
    if old:
        if old['actor_id']!=user['id'] or old['payload_json']!=encoded:raise Error(409,'重复提交的内容不一致')
        return key,encoded,json.loads(old['result_json'])
    return key,encoded,None


def finish(db,user,key,encoded,result):
    db.execute('INSERT INTO shift_request_retries VALUES (?,?,?,?)',(key,user['id'],encoded,json.dumps(result)))
    return result


def event(db,user,request_id,action,reason,details):
    db.execute('INSERT INTO shift_request_events(request_id,actor_id,action,reason,details_json,created_at) VALUES (?,?,?,?,?,?)',
               (request_id,user['id'],action,reason,json.dumps(details,ensure_ascii=False),int(time.time())))


def revalidate(db,r):
    source=row_by_id(db,r['source_id']);eligible(db,source);check_version(source,r['source_version'])
    if source['employee_id']!=r['applicant_id']:raise Error(409,'原班次归属已变化')
    target=None
    if r['kind']=='swap':
        target=row_by_id(db,r['target_id']);eligible(db,target);check_version(target,r['target_version'])
        if target['employee_id']!=r['recipient_id']:raise Error(409,'对方班次归属已变化')
    if r['recipient_id'] and not db.execute("SELECT 1 FROM users WHERE id=? AND role='employee' AND status='approved'",(r['recipient_id'],)).fetchone():
        raise Error(409,'接班员工已停用或不可用')
    return source,target


def destination(db,owner,source,selected,removals):
    row=db.execute("SELECT * FROM schedules WHERE employee_id=? AND date=? AND slot=? AND status='active'",(owner,source['date'],source['slot'])).fetchone()
    if row:
        eligible(db,row)
        remaining=set(json.loads(row['shop_ids_json']))-removals.get(row['id'],set())
        if remaining & set(selected):raise Error(409,'接班员工已负责所选店铺，不能重复接班')
    for shop in selected:
        if not db.execute("SELECT 1 FROM shops WHERE id=? AND status='active'",(shop,)).fetchone():raise Error(409,'所选店铺已停用，请联系老板安排')
    return row


def apply_moves(db,user,request_id,reason,moves):
    """先计算全部排班的最终店铺，再一次写入；同日同班换店也不产生唯一键冲突。"""
    # 在修改任何排班前固定要移动的占位，防止同日同班互换时二次移动同一占位。
    seats=[s for p in db.execute('SELECT id FROM grab_plans').fetchall() for s in grabbing.live_seats(db,p['id'])]
    removals={}
    for source,ids,owner in moves:removals.setdefault(source['id'],set()).update(ids)
    changed={};before={};destinations=[]
    def remember(row):
        if row['id'] not in changed:
            before[row['id']]=scheduling.snapshot(db,row)
            changed[row['id']]={'id':row['id'],'owner':row['employee_id'],'date':row['date'],'slot':row['slot'],
                                'shops':set(json.loads(row['shop_ids_json']))-removals.get(row['id'],set())}
    for source,ids,owner in moves:remember(source)
    for source,ids,owner in moves:
        if owner is None:destinations.append(None);continue
        dest=destination(db,owner,source,ids,removals)
        if dest:
            remember(dest);dest_id=dest['id']
        else:
            # 不同移动可能指向同一个新班次，因此按员工/日期/班次合并。
            existing=next((s for s in changed.values() if s['owner']==owner and s['date']==source['date'] and s['slot']==source['slot']),None)
            dest_id=existing['id'] if existing else 'shift_'+secrets.token_hex(8)
            if not existing:
                before[dest_id]=None
                changed[dest_id]={'id':dest_id,'owner':owner,'date':source['date'],'slot':source['slot'],'shops':set()}
        changed[dest_id]['shops'].update(ids);destinations.append(dest_id)
    now=int(time.time())
    for shift_id,s in changed.items():
        shops=sorted(s['shops'])
        if before[shift_id] is None:
            db.execute('INSERT INTO schedules(id,date,slot,employee_id,shop_ids_json,created_at,updated_at) VALUES (?,?,?,?,?,?,?)',
                       (shift_id,s['date'],s['slot'],s['owner'],json.dumps(shops),now,now))
        else:
            # 空班软取消，保留原店铺列表供历史查询，避免修改历史材料。
            db.execute('UPDATE schedules SET shop_ids_json=?,status=?,version=version+1,updated_at=? WHERE id=?',
                       (json.dumps(shops) if shops else json.dumps(before[shift_id]['shopIds']), 'active' if shops else 'cancelled',now,shift_id))
    # 接班保留抢班名额占位，但不扣接班人额度；退班释放占位。
    for (source,ids,owner),dest_id in zip(moves,destinations):
        for seat in seats:
            if seat['schedule_id']!=source['id'] or seat['employee_id']!=source['employee_id'] or seat['shop_id'] not in ids:continue
            if dest_id:
                db.execute('UPDATE grab_seats SET schedule_id=?,employee_id=?,charge_quota=0 WHERE id=?', (dest_id,owner,seat['id']))
            else:
                db.execute('UPDATE grab_seats SET charge_quota=0,retired=1 WHERE id=?',(seat['id'],))
    snapshots=[]
    for shift_id in changed:
        after=scheduling.snapshot(db,row_by_id(db,shift_id));old=before[shift_id]
        action='create' if old is None else 'cancel' if after['status']=='cancelled' else 'update'
        db.execute('INSERT INTO schedule_history(schedule_id,actor_id,action,reason,before_json,after_json,created_at) VALUES (?,?,?,?,?,?,?)',
                   (shift_id,user['id'],action,reason,json.dumps(old,ensure_ascii=False),json.dumps(after,ensure_ascii=False),now))
        snapshots.append({'before':old,'after':after})
    event(db,user,request_id,'applied',reason,snapshots)


def create(db,user,body):
    key,encoded,replay=begin(db,user,body,'create')
    if replay:return replay
    reason=reason_checked(body.get('reason'));kind=body.get('kind')
    if not isinstance(kind,str) or kind not in ('withdraw','transfer','swap'):raise Error(400,'请选择退班、转班或换班')
    source=row_by_id(db,body.get('sourceId'))
    if source['employee_id']!=user['id']:raise Error(403,'只能操作本人的班次')
    eligible(db,source);check_version(source,body.get('sourceVersion'))
    ids=shops_checked(source,body.get('shopIds'));recipient=None;target=None;target_ids=[]
    if kind!='withdraw':
        recipient=body.get('recipientId')
        if not isinstance(recipient,str) or recipient==user['id'] or not db.execute("SELECT 1 FROM users WHERE id=? AND role='employee' AND status='approved'",(recipient,)).fetchone():
            raise Error(400,'请选择另一位可用员工')
    if kind=='swap':
        target=row_by_id(db,body.get('targetId'))
        if target['employee_id']!=recipient:raise Error(400,'换班目标不属于所选员工')
        eligible(db,target);check_version(target,body.get('targetVersion'))
        target_ids=shops_checked(target,body.get('targetShopIds'))
        if source['date']==target['date'] and source['slot']==target['slot'] and set(ids)&set(target_ids):
            raise Error(400,'同日同班换店须选择不同店铺，不能交换双方已共同负责的店铺')
    # 同一个原班次只保留一份待确认申请，避免互相重叠的承诺。
    if db.execute("SELECT 1 FROM shift_requests WHERE status='pending' AND (source_id=? OR target_id=?)",(source['id'],source['id'])).fetchone():
        raise Error(409,'本班已有待确认申请，请先撤回或处理')
    if target and db.execute("SELECT 1 FROM shift_requests WHERE status='pending' AND (source_id=? OR target_id=?)",(target['id'],target['id'])).fetchone():
        raise Error(409,'对方班次已有待确认申请')
    removals={source['id']:set(ids)}
    if target:removals[target['id']]=set(target_ids)
    if recipient:destination(db,recipient,source,ids,removals)
    if target:destination(db,user['id'],target,target_ids,removals)
    request_id='exchange_'+secrets.token_hex(8);now=int(time.time())
    frozen={'source':scheduling.snapshot(db,source),'target':scheduling.snapshot(db,target) if target else None,
            'recipientName':db.execute('SELECT name FROM users WHERE id=?',(recipient,)).fetchone()['name'] if recipient else None}
    db.execute('''INSERT INTO shift_requests(id,kind,applicant_id,recipient_id,source_id,target_id,source_version,target_version,
                  source_shops_json,target_shops_json,snapshot_json,status,reason,created_at,resolved_at)
                  VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)''',
               (request_id,kind,user['id'],recipient,source['id'],target['id'] if target else None,source['version'],target['version'] if target else None,
                json.dumps(ids),json.dumps(target_ids),json.dumps(frozen,ensure_ascii=False),'completed' if kind=='withdraw' else 'pending',reason,now,now if kind=='withdraw' else None))
    event(db,user,request_id,'create',reason,frozen)
    if kind=='withdraw':apply_moves(db,user,request_id,'员工退班：'+reason,[(source,ids,None)])
    return finish(db,user,key,encoded,{'ok':True,'id':request_id,'status':'completed' if kind=='withdraw' else 'pending'})


def respond(db,user,body):
    key,encoded,replay=begin(db,user,body,'respond')
    if replay:return replay
    if not isinstance(body.get('id'),str):raise Error(400,'申请编号无效')
    r=db.execute('SELECT * FROM shift_requests WHERE id=?',(body['id'],)).fetchone()
    if not r:raise Error(404,'申请不存在')
    action=body.get('action')
    if action=='cancel':
        if r['applicant_id']!=user['id']:raise Error(403,'只能撤回本人申请')
    elif action in ('accept','reject'):
        if r['recipient_id']!=user['id']:raise Error(403,'仅指定的对方员工可以确认或拒绝')
    else:raise Error(400,'申请操作无效')
    if type(body.get('version')) is not int or body['version']!=r['version'] or r['status']!='pending':raise Error(409,'申请已被处理，请刷新')
    reason=reason_checked(body.get('reason'));status={'accept':'completed','reject':'rejected','cancel':'cancelled'}[action]
    if action=='accept':
        try:source,target=revalidate(db,r)
        except Error as e:
            db.execute("UPDATE shift_requests SET status='invalid',response_reason=?,resolved_at=?,version=version+1 WHERE id=?",(e.message,int(time.time()),r['id']))
            event(db,user,r['id'],'invalid',e.message,{})
            return finish(db,user,key,encoded,{'ok':True,'status':'invalid','message':e.message+'，本次申请已失效，未调整排班'})
        moves=[(source,json.loads(r['source_shops_json']),r['recipient_id'])]
        if target:moves.append((target,json.loads(r['target_shops_json']),r['applicant_id']))
        apply_moves(db,user,r['id'],'员工'+('换班' if r['kind']=='swap' else '转班')+'确认：'+reason,moves)
    db.execute('UPDATE shift_requests SET status=?,response_reason=?,resolved_at=?,version=version+1 WHERE id=?',(status,reason,int(time.time()),r['id']))
    event(db,user,r['id'],action,reason,{})
    return finish(db,user,key,encoded,{'ok':True,'status':status})


def overview(db,user):
    sql='SELECT * FROM shift_requests';args=[]
    if user['role']!='boss':sql+=' WHERE applicant_id=? OR recipient_id=?';args=[user['id'],user['id']]
    requests=[]
    for r in db.execute(sql+' ORDER BY created_at DESC,id DESC',args):
        frozen=json.loads(r['snapshot_json']);stale=None
        if r['status']=='pending':
            try:revalidate(db,r)
            except Error as e:stale=e.message
        requests.append({'id':r['id'],'kind':r['kind'],'applicantId':r['applicant_id'],'recipientId':r['recipient_id'],
                         'source':frozen['source'],'target':frozen['target'],'recipientName':frozen['recipientName'],
                         'shopIds':json.loads(r['source_shops_json']),'targetShopIds':json.loads(r['target_shops_json']),
                         'status':r['status'],'reason':r['reason'],'responseReason':r['response_reason'],'version':r['version'],
                         'createdAt':r['created_at'],'stale':stale,
                         'events':[{'action':h['action'],'reason':h['reason'],'actorName':h['name'],'createdAt':h['created_at']}
                                   for h in db.execute('SELECT e.*,u.name FROM shift_request_events e JOIN users u ON u.id=e.actor_id WHERE request_id=? ORDER BY e.id',(r['id'],))]})
    shifts=[]
    if user['role']=='employee':
        for s in db.execute("SELECT * FROM schedules WHERE employee_id=? AND status='active' ORDER BY date,slot",(user['id'],)):
            try:eligible(db,s)
            except Error:continue
            shifts.append(scheduling.snapshot(db,s))
    # 只提供选择对方所需的姓名及稳定编号，不返回账号、工资和联系方式。
    people=[dict(r) for r in db.execute("SELECT id,name FROM users WHERE role='employee' AND status='approved' AND id<>? ORDER BY name,id",(user['id'],))] if user['role']=='employee' else []
    return {'rows':requests,'shifts':shifts,'people':people,'serverNow':int(time.time())}


def targets(db,user,recipient_id):
    employee(user)
    if not isinstance(recipient_id,str) or recipient_id==user['id']:raise Error(400,'请选择其他员工')
    result=[]
    for row in db.execute("SELECT * FROM schedules WHERE employee_id=? AND status='active' ORDER BY date,slot",(recipient_id,)):
        try:eligible(db,row)
        except Error:continue
        result.append(scheduling.snapshot(db,row))
    return {'rows':result}
