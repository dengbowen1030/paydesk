"""老板核对材料与业务；保存金额、依据版本和历史，不生成工资。"""
import hashlib
import json
import time
from decimal import Decimal, InvalidOperation

import proofs
import business
import scheduling


class ReviewError(Exception):
    def __init__(self, status, message):
        self.status, self.message = status, message


def initialize(db):
    db.executescript('''
      CREATE TABLE IF NOT EXISTS review_shops (
        shift_id TEXT NOT NULL REFERENCES schedules(id), shop_id TEXT NOT NULL REFERENCES shops(id),
        start_cents INTEGER, end_cents INTEGER, proof_versions_json TEXT NOT NULL,
        status TEXT NOT NULL, version INTEGER NOT NULL, updated_at INTEGER NOT NULL,
        actor_id TEXT NOT NULL REFERENCES users(id), PRIMARY KEY(shift_id,shop_id));
      CREATE TABLE IF NOT EXISTS review_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT, entity_type TEXT NOT NULL, entity_id TEXT NOT NULL,
        actor_id TEXT NOT NULL REFERENCES users(id), reason TEXT NOT NULL,
        before_json TEXT, after_json TEXT NOT NULL, created_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS review_requests (
        request_id TEXT PRIMARY KEY, actor_id TEXT NOT NULL REFERENCES users(id),
        payload_hash TEXT NOT NULL, response_json TEXT NOT NULL);
    ''')


def require_boss(user):
    if user['role'] != 'boss':
        raise ReviewError(403, '仅老板可以访问核对资料')


def shop_key(shift_id, shop_id):
    return shift_id + '/' + shop_id


def document(row):
    if row is None:
        return {'startAmount':None, 'endAmount':None, 'proofVersions':{}, 'status':'pending', 'version':0}
    return {'startAmount':None if row['start_cents'] is None else row['start_cents']/100,
            'endAmount':None if row['end_cents'] is None else row['end_cents']/100,
            'proofVersions':json.loads(row['proof_versions_json']), 'status':row['status'],
            'version':row['version'], 'updatedAt':row['updated_at']}


def versions(db, shift_id, shop_id):
    return {r['phase']:r['version'] for r in db.execute(
        'SELECT phase,version FROM proofs WHERE shift_id=? AND shop_id=?',(shift_id,shop_id))}


def log(db, user, kind, key, reason, before, after):
    db.execute('INSERT INTO review_events(entity_type,entity_id,actor_id,reason,before_json,after_json,created_at) VALUES (?,?,?,?,?,?,?)',
               (kind,key,user['id'],reason,json.dumps(before,ensure_ascii=False),json.dumps(after,ensure_ascii=False),int(time.time())))


def history(db, kind, key):
    return [{'actorName':r['name'],'reason':r['reason'],'createdAt':r['created_at'],
             'before':json.loads(r['before_json']), 'after':json.loads(r['after_json'])}
            for r in db.execute('''SELECT e.*,u.name FROM review_events e JOIN users u ON u.id=e.actor_id
                                   WHERE entity_type=? AND entity_id=? ORDER BY e.id DESC''',(kind,key))]


def get(db, user, shift_id):
    require_boss(user)
    shift=proofs.access(db,user,shift_id)
    all_proofs=proofs.get(db,user,shift_id)['rows']
    shops=[]
    for shop_id in json.loads(shift['shop_ids_json']):
        shop=db.execute('SELECT name FROM shops WHERE id=?',(shop_id,)).fetchone()
        record=document(db.execute('SELECT * FROM review_shops WHERE shift_id=? AND shop_id=?',(shift_id,shop_id)).fetchone())
        current=versions(db,shift_id,shop_id)
        if record['proofVersions']!=current:
            record['status']='pending'
        shops.append({'id':shop_id,'name':shop['name'],'proofs':[p for p in all_proofs if p['shopId']==shop_id],
                      'currentProofVersions':current,'review':record,'history':history(db,'shop',shop_key(shift_id,shop_id))})
    entries=business.list_entries(db,user,shift_id)['rows']
    for row in entries:
        row['reviewHistory']=history(db,'business',row['id'])
    attributed=[r for r in entries if r['targetShiftId']==shift_id]
    return {'shift':scheduling.snapshot(db,shift),'shops':shops,'business':entries,
            'ready':bool(shops) and all(s['review']['status']=='checked' for s in shops)
                    and all(r['checkedStatus']=='confirmed' for r in attributed)}


def overview(db, user, selected_date):
    require_boss(user)
    rows=[]
    for shift in scheduling.list_rows(db,user,selected_date):
        detail=get(db,user,shift['id'])
        rows.append({'shift':shift,'ready':detail['ready'], 'checkedShops':sum(s['review']['status']=='checked' for s in detail['shops']),
                     'totalShops':len(detail['shops']), 'pendingBusiness':sum(r['checkedStatus']!='confirmed' for r in detail['business'] if r['targetShiftId']==shift['id'])})
    return {'date':selected_date,'rows':rows}


def amount(value):
    if value is None or value=='':
        return None
    try:
        v=Decimal(str(value))
        if not v.is_finite() or v<0 or v>Decimal('999999999.99') or v!=v.quantize(Decimal('.01')):
            raise InvalidOperation()
        return int(v*100)
    except (InvalidOperation, ValueError, TypeError):
        raise ReviewError(400,'上下班合计须为非负金额，最多2位小数')


def begin(db, user, body):
    require_boss(user)
    db.execute('BEGIN IMMEDIATE')
    request_id=body.get('requestId')
    if not isinstance(request_id,str) or not 16<=len(request_id)<=100:
        raise ReviewError(400,'提交标识无效')
    digest=hashlib.sha256(json.dumps(body,sort_keys=True).encode()).hexdigest()
    prior=db.execute('SELECT * FROM review_requests WHERE request_id=?',(request_id,)).fetchone()
    if prior:
        if prior['actor_id']!=user['id'] or prior['payload_hash']!=digest:
            raise ReviewError(409,'重复请求的内容不一致')
        return request_id,digest,json.loads(prior['response_json'])
    reason=body.get('reason','')
    if not isinstance(reason,str) or not 1<=len(reason.strip())<=500:
        raise ReviewError(400,'请填写核对或修改原因（1至500字）')
    return request_id,digest,None


def finish(db, user, request_id, digest):
    result={'ok':True}
    db.execute('INSERT INTO review_requests VALUES (?,?,?,?)',(request_id,user['id'],digest,json.dumps(result)))
    return result


def save_shop(db, user, body):
    request_id,digest,replay=begin(db,user,body)
    if replay:
        return replay
    shift_id,shop_id=body.get('shiftId'),body.get('shopId')
    shift=proofs.access(db,user,shift_id,shop_id)
    if shift['status']!='active':
        raise ReviewError(409,'已取消班次不能核对')
    old=db.execute('SELECT * FROM review_shops WHERE shift_id=? AND shop_id=?',(shift_id,shop_id)).fetchone()
    before=document(old)
    if type(body.get('version')) is not int or body['version']!=before['version']:
        raise ReviewError(409,'核对数据已变化，请重新加载后再提交')
    current=versions(db,shift_id,shop_id)
    if body.get('proofVersions')!=current:
        raise ReviewError(409,'上下班凭证已变化，请重新查看截图后核对')
    start,end=amount(body.get('startAmount')),amount(body.get('endAmount'))
    action=body.get('action')
    if action not in ('draft','confirm'):
        raise ReviewError(400,'核对操作无效')
    if action=='confirm' and (set(current)!={'start','end'} or start is None or end is None):
        raise ReviewError(400,'核对前须具备本店上下班截图及两个合计金额')
    now=int(time.time())
    db.execute('''INSERT INTO review_shops VALUES (?,?,?,?,?,?,?,?,?)
                  ON CONFLICT(shift_id,shop_id) DO UPDATE SET start_cents=excluded.start_cents,end_cents=excluded.end_cents,
                  proof_versions_json=excluded.proof_versions_json,status=excluded.status,version=excluded.version,
                  updated_at=excluded.updated_at,actor_id=excluded.actor_id''',
               (shift_id,shop_id,start,end,json.dumps(current),'checked' if action=='confirm' else 'pending',before['version']+1,now,user['id']))
    db.execute('UPDATE schedules SET work_started=1,version=version+1 WHERE id=? AND work_started=0',(shift_id,))
    after=document(db.execute('SELECT * FROM review_shops WHERE shift_id=? AND shop_id=?',(shift_id,shop_id)).fetchone())
    log(db,user,'shop',shop_key(shift_id,shop_id),body['reason'].strip(),before,after)
    return finish(db,user,request_id,digest)


def check_business(db, user, body):
    request_id,digest,replay=begin(db,user,body)
    if replay:
        return replay
    entry=db.execute('SELECT * FROM business_entries WHERE id=?',(body.get('entryId'),)).fetchone()
    if not entry:
        raise ReviewError(404,'业务记录不存在')
    if type(body.get('version')) is not int or body['version']!=entry['version']:
        raise ReviewError(409,'业务记录已变化，请重新加载核对')
    action=body.get('action')
    if action not in ('confirm','reset'):
        raise ReviewError(400,'业务核对操作无效')
    status='confirmed' if action=='confirm' else 'pending'
    if entry['checked_status']==status:
        raise ReviewError(409,'该业务已是此状态，请重新加载')
    before=business.snapshot(db,entry)
    db.execute('UPDATE business_entries SET checked_status=?,version=version+1 WHERE id=?',(status,entry['id']))
    after=business.snapshot(db,db.execute('SELECT * FROM business_entries WHERE id=?',(entry['id'],)).fetchone())
    log(db,user,'business',entry['id'],body['reason'].strip(),before,after)
    return finish(db,user,request_id,digest)


def invalidate_proof(db, user, shift_id, shop_id):
    old=db.execute('SELECT * FROM review_shops WHERE shift_id=? AND shop_id=?',(shift_id,shop_id)).fetchone()
    if not old:
        return
    db.execute("UPDATE review_shops SET status='pending',version=version+1,updated_at=?,actor_id=? WHERE shift_id=? AND shop_id=?",
               (int(time.time()),user['id'],shift_id,shop_id))
    after=document(db.execute('SELECT * FROM review_shops WHERE shift_id=? AND shop_id=?',(shift_id,shop_id)).fetchone())
    log(db,user,'shop',shop_key(shift_id,shop_id),'上下班材料变化，需重新核对；保留原填写金额',document(old),after)


def invalidate_business(db, user, before, after):
    if before and before['checkedStatus']=='confirmed':
        log(db,user,'business',before['id'],'业务内容变化，原核对失效',before,after)
