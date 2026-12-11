"""分店上下班凭证；文件仅经鉴权接口读取，保存版本和首次提交时间。"""
import hashlib
import io
import json
import os
import secrets
import sys
import time
import warnings
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / '.deps'))
from PIL import Image, UnidentifiedImageError

MAX_FILE = 8 * 1024 * 1024
Image.MAX_IMAGE_PIXELS = 20_000_000
FORMATS = {'PNG':('image/png','png'), 'JPEG':('image/jpeg','jpg'), 'WEBP':('image/webp','webp')}


class ProofError(Exception):
    def __init__(self, status, message):
        self.status, self.message = status, message


def initialize(db):
    db.executescript('''
      CREATE TABLE IF NOT EXISTS proof_files (
        id TEXT PRIMARY KEY, shift_id TEXT NOT NULL REFERENCES schedules(id),
        shop_id TEXT NOT NULL REFERENCES shops(id), phase TEXT NOT NULL,
        uploader_id TEXT NOT NULL REFERENCES users(id), content_hash TEXT NOT NULL,
        content_type TEXT NOT NULL, extension TEXT NOT NULL, size INTEGER NOT NULL,
        created_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS proofs (
        id TEXT PRIMARY KEY, shift_id TEXT NOT NULL REFERENCES schedules(id),
        shop_id TEXT NOT NULL REFERENCES shops(id), phase TEXT NOT NULL,
        submitter_id TEXT NOT NULL REFERENCES users(id), main_file TEXT NOT NULL,
        extra_files TEXT NOT NULL, note TEXT NOT NULL, first_submitted_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL, version INTEGER NOT NULL,
        UNIQUE(shift_id,shop_id,phase));
      CREATE TABLE IF NOT EXISTS proof_versions (
        id INTEGER PRIMARY KEY AUTOINCREMENT, proof_id TEXT NOT NULL REFERENCES proofs(id),
        actor_id TEXT NOT NULL REFERENCES users(id), reason TEXT NOT NULL,
        before_json TEXT, after_json TEXT NOT NULL, created_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS proof_requests (
        request_id TEXT PRIMARY KEY, actor_id TEXT NOT NULL REFERENCES users(id),
        payload_hash TEXT NOT NULL, response_json TEXT NOT NULL);
    ''')


def access(db, user, shift_id, shop_id=None, phase=None):
    shift = db.execute('SELECT * FROM schedules WHERE id=?',(shift_id,)).fetchone()
    if not shift:
        raise ProofError(404,'班次不存在')
    if user['role']!='boss' and shift['employee_id']!=user['id']:
        raise ProofError(403,'只能访问本人班次的凭证')
    if shop_id is not None and shop_id not in json.loads(shift['shop_ids_json']):
        raise ProofError(400,'该店铺不属于本次排班')
    if phase is not None and phase not in ('start','end'):
        raise ProofError(400,'凭证类型无效')
    return shift


def editable(db, user, shift_id, shop_id, phase):
    shift=access(db,user,shift_id,shop_id,phase)
    if shift['status']!='active':
        raise ProofError(409,'排班已取消，不能提交材料')
    row=db.execute('SELECT * FROM proofs WHERE shift_id=? AND shop_id=? AND phase=?',(shift_id,shop_id,phase)).fetchone()
    if user['role']=='boss' and not row:
        raise ProofError(403,'首次材料请由当班员工提交，老板可修改已提交材料')
    if row and user['role']!='boss' and int(time.time())>=row['first_submitted_at']+86400:
        raise ProofError(403,'首次提交已超过24小时，请联系老板修改')
    return row


def document(row):
    if not row:
        return None
    return {'id':row['id'],'shiftId':row['shift_id'],'shopId':row['shop_id'],'phase':row['phase'],
            'submitterId':row['submitter_id'],'mainFile':row['main_file'],'extraFiles':json.loads(row['extra_files']),
            'note':row['note'],'firstSubmittedAt':row['first_submitted_at'],'updatedAt':row['updated_at'],'version':row['version']}


def get(db,user,shift_id):
    shift=access(db,user,shift_id)
    rows=db.execute('SELECT * FROM proofs WHERE shift_id=? ORDER BY shop_id,phase',(shift_id,)).fetchall()
    data=[]
    for row in rows:
        item=document(row)
        checked=db.execute('SELECT status,proof_versions_json FROM review_shops WHERE shift_id=? AND shop_id=?',(shift_id,row['shop_id'])).fetchone()
        current={p['phase']:p['version'] for p in rows if p['shop_id']==row['shop_id']}
        item['checkedStatus']='confirmed' if checked and checked['status']=='checked' and json.loads(checked['proof_versions_json'])==current else 'pending'
        item['canEdit']=shift['status']=='active' and (user['role']=='boss' or int(time.time())<row['first_submitted_at']+86400)
        item['history']=[{'actorName':h['name'],'reason':h['reason'],'createdAt':h['created_at'],
                          'before':json.loads(h['before_json']),'after':json.loads(h['after_json'])}
                         for h in db.execute('''SELECT v.*,u.name FROM proof_versions v JOIN users u ON u.id=v.actor_id
                                                 WHERE v.proof_id=? ORDER BY v.id DESC''',(row['id'],))]
        data.append(item)
    return {'rows':data,'serverNow':int(time.time())}


def upload(db,user,root,shift_id,shop_id,phase,payload):
    editable(db,user,shift_id,shop_id,phase)
    return store_image(db,user,root,shift_id,shop_id,phase,payload)


def validate_image(payload):
    if not payload or len(payload)>MAX_FILE:
        raise ProofError(400,'每张图片需大于0且不超过8MB')
    try:
        with warnings.catch_warnings():
            warnings.simplefilter('error',Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(payload)) as image:
                fmt=image.format
                if fmt not in FORMATS or image.width*image.height>20_000_000:
                    raise ProofError(400,'仅支持PNG、JPEG、WebP图片，且不超过2000万像素')
                image.verify()
            with Image.open(io.BytesIO(payload)) as image:
                image.load()
    except (UnidentifiedImageError,OSError,ValueError,Image.DecompressionBombWarning,Image.DecompressionBombError):
        raise ProofError(400,'图片无法读取或不完整，请重新选择PNG、JPEG或WebP截图')
    return fmt


def store_image(db,user,root,shift_id,shop_id,phase,payload):
    fmt=validate_image(payload)
    digest=hashlib.sha256(payload).hexdigest()
    existing=db.execute('''SELECT id FROM proof_files WHERE shift_id=? AND shop_id=? AND phase=?
                            AND uploader_id=? AND content_hash=?''',(shift_id,shop_id,phase,user['id'],digest)).fetchone()
    if existing:
        return {'id':existing['id']}
    content_type,extension=FORMATS[fmt]
    file_id='img_'+secrets.token_hex(16)
    root.mkdir(parents=True,exist_ok=True)
    target=root/(file_id+'.'+extension)
    temporary=target.with_suffix('.tmp')
    try:
        temporary.write_bytes(payload)
        os.replace(temporary,target)
        db.execute('INSERT INTO proof_files VALUES (?,?,?,?,?,?,?,?,?,?)',
                   (file_id,shift_id,shop_id,phase,user['id'],digest,content_type,extension,len(payload),int(time.time())))
        db.commit()
    except Exception:
        target.unlink(missing_ok=True)
        temporary.unlink(missing_ok=True)
        raise
    return {'id':file_id}


def save(db,user,body,begin=True):
    shift_id,shop_id,phase=body.get('shiftId'),body.get('shopId'),body.get('phase')
    if begin:db.execute('BEGIN IMMEDIATE')
    access(db,user,shift_id,shop_id,phase)
    request_id=body.get('requestId','')
    if not isinstance(request_id,str) or not 16<=len(request_id)<=100:
        raise ProofError(400,'提交标识无效，请刷新页面')
    digest=hashlib.sha256(json.dumps(body,sort_keys=True).encode()).hexdigest()
    prior=db.execute('SELECT * FROM proof_requests WHERE request_id=?',(request_id,)).fetchone()
    if prior:
        if prior['actor_id']!=user['id'] or prior['payload_hash']!=digest:
            raise ProofError(409,'重复提交内容不一致，请重新打开材料')
        return json.loads(prior['response_json'])
    old=editable(db,user,shift_id,shop_id,phase)
    if type(body.get('version')) is not int or body['version']!=(old['version'] if old else 0):
        raise ProofError(409,'材料已被修改，请重新打开后再提交')
    main,extras,note=body.get('mainFile'),body.get('extraFiles',[]),body.get('note','')
    if not isinstance(main,str) or not main or not isinstance(extras,list) or len(extras)>3 or any(not isinstance(i,str) for i in extras):
        raise ProofError(400,'需要1张主截图，补图最多3张')
    files=[main]+extras
    if len(set(files))!=len(files):
        raise ProofError(400,'主图与补图不能重复')
    if not isinstance(note,str) or len(note)>2000:
        raise ProofError(400,'备注最多2000字')
    reason=str(body.get('reason','')).strip()
    if (old or user['role']=='boss') and not 1<=len(reason)<=500:
        raise ProofError(400,'修改材料请填写原因（最多500字）')
    for file_id in files:
        file=db.execute('SELECT * FROM proof_files WHERE id=?',(file_id,)).fetchone()
        if not file or (file['shift_id'],file['shop_id'],file['phase'])!=(shift_id,shop_id,phase):
            raise ProofError(400,'图片归属不一致，请重新上传到对应店铺和上下班材料')
    now=int(time.time())
    proof_id=old['id'] if old else 'proof_'+secrets.token_hex(12)
    if old:
        db.execute('UPDATE proofs SET main_file=?,extra_files=?,note=?,updated_at=?,version=version+1 WHERE id=?',
                   (main,json.dumps(extras),note,now,proof_id))
    else:
        db.execute('INSERT INTO proofs VALUES (?,?,?,?,?,?,?,?,?,?,?)',
                   (proof_id,shift_id,shop_id,phase,user['id'],main,json.dumps(extras),note,now,now,1))
    # 保存材料即锁定排班归属；不把上传时间当作考勤时间。
    db.execute('UPDATE schedules SET work_started=1,version=version+1 WHERE id=? AND work_started=0',(shift_id,))
    after=document(db.execute('SELECT * FROM proofs WHERE id=?',(proof_id,)).fetchone())
    db.execute('INSERT INTO proof_versions(proof_id,actor_id,reason,before_json,after_json,created_at) VALUES (?,?,?,?,?,?)',
               (proof_id,user['id'],reason or '首次提交材料',json.dumps(document(old),ensure_ascii=False),json.dumps(after,ensure_ascii=False),now))
    import review
    review.invalidate_proof(db,user,shift_id,shop_id)
    response={'ok':True,'proof':after}
    db.execute('INSERT INTO proof_requests VALUES (?,?,?,?)',(request_id,user['id'],digest,json.dumps(response,ensure_ascii=False)))
    return response


def save_batch(db,user,body):
    items=body.get('items');key=body.get('requestId')
    if not isinstance(key,str) or not 16<=len(key)<=90:raise ProofError(400,'提交标识无效')
    if not isinstance(items,list) or not 1<=len(items)<=50 or any(not isinstance(i,dict) for i in items):raise ProofError(400,'请选择需要保存的店铺材料')
    contexts=[(i.get('shiftId'),i.get('shopId'),i.get('phase')) for i in items]
    if any(not all(isinstance(v,str) for v in c) for c in contexts) or len(set(contexts))!=len(contexts):raise ProofError(400,'材料店铺重复或无效')
    if len({c[0] for c in contexts})!=1 or len({c[2] for c in contexts})!=1:raise ProofError(400,'只能一起保存同班同类型材料')
    db.execute('BEGIN IMMEDIATE')
    results=[save(db,user,{**item,'requestId':key+'_'+str(index)},begin=False) for index,item in enumerate(items)]
    return {'ok':True,'proofs':[r['proof'] for r in results]}


def file_access(db,user,root,file_id):
    row=db.execute('SELECT * FROM proof_files WHERE id=?',(file_id,)).fetchone()
    if not row:
        raise ProofError(404,'图片不存在')
    if row['phase'] not in ('start','end'):
        raise ProofError(404,'上下班图片不存在')
    import handoff
    published=db.execute('''SELECT 1 FROM proofs WHERE shift_id=? AND shop_id=?
                           AND (main_file=? OR EXISTS(SELECT 1 FROM json_each(extra_files) WHERE value=?))''',
                         (row['shift_id'],row['shop_id'],file_id,file_id)).fetchone()
    if not published or not handoff.can_read_shop(db,user,row['shop_id']):
        access(db,user,row['shift_id'],row['shop_id'],row['phase'])
    # 文件类型和路径来自已校验元数据，不采用客户端文件名。
    target=root/(row['id']+'.'+row['extension'])
    if not target.is_file():
        raise ProofError(404,'图片文件不存在，请联系老板核对备份')
    return target,row['content_type']
