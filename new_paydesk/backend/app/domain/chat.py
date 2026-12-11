"""按现有分店权限收发聊天；全店视图仅聚合可访问分店，不扩大权限。"""
import hashlib
import json
import os
import secrets
import time
from datetime import datetime,timezone,timedelta
import handoff
import proofs
import scheduling

Error=scheduling.ScheduleError


def initialize(db):
    db.executescript('''
      CREATE TABLE IF NOT EXISTS chat_files (
        id TEXT PRIMARY KEY, shop_id TEXT NOT NULL REFERENCES shops(id), uploader_id TEXT NOT NULL REFERENCES users(id),
        content_hash TEXT NOT NULL, content_type TEXT NOT NULL, extension TEXT NOT NULL, size INTEGER NOT NULL, created_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS chat_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id TEXT NOT NULL REFERENCES shops(id),
        sender_id TEXT NOT NULL REFERENCES users(id), text TEXT NOT NULL, files_json TEXT NOT NULL,
        date TEXT NOT NULL, created_at INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS chat_shop_date ON chat_messages(shop_id,date,id);
      CREATE TABLE IF NOT EXISTS chat_requests (
        request_id TEXT PRIMARY KEY, sender_id TEXT NOT NULL, digest TEXT NOT NULL, response_json TEXT NOT NULL);
    ''')


def access(db,user,shop_id,write=False):
    if not isinstance(shop_id,str) or not shop_id:raise Error(400,'请明确选择一家分店')
    shop=db.execute('SELECT * FROM shops WHERE id=?',(shop_id,)).fetchone()
    if not shop:raise Error(404,'店铺不存在')
    if not handoff.can_read_shop(db,user,shop_id):raise Error(403,'已不在本店最近上班的4位员工内，不能访问本店聊天')
    if write:
        if shop['status']!='active':raise Error(409,'店铺已停用，聊天仅供查看')
        if user['role']!='boss' and user['id'] not in handoff.recent(db,shop_id):
            raise Error(403,'记录管理员在非本人当班店铺只读，不能发送消息')
    return shop


def doc(row):
    return {'id':row['id'],'shopId':row['shop_id'],'senderId':row['sender_id'],'senderName':row['sender_name'],
            'text':row['text'],'files':json.loads(row['files_json']),'date':row['date'],'createdAt':row['created_at']}


def integer(value,name):
    if not isinstance(value,str) or not value.isascii() or not value.isdigit() or len(value)>16:
        raise Error(400,name+'无效')
    return int(value)


def messages(db,user,query):
    day=scheduling.valid_date(query.get('date',[''])[0])
    selected=query.get('shopId',['all'])[0]
    needle=query.get('q',[''])[0].strip()
    if len(needle)>200:raise Error(400,'搜索内容最多200字')
    after=integer(query.get('after',['0'])[0],'消息游标')
    before=integer(query.get('before',['0'])[0],'历史游标')
    if after and before:raise Error(400,'不能同时指定前后游标')
    shops=[r for r in db.execute('SELECT * FROM shops ORDER BY name,id') if handoff.can_read_shop(db,user,r['id'])]
    if not shops and not handoff.is_manager(db,user):raise Error(403,'当前没有可访问的分店聊天')
    if selected!='all':
        access(db,user,selected)
        shops=[s for s in shops if s['id']==selected]
    ids=[s['id'] for s in shops]
    result={'rows':[],'hasMore':False,'cursor':after,'oldest':None,'shopIds':ids,
            'sendShopIds':[s['id'] for s in shops if s['status']=='active' and (user['role']=='boss' or user['id'] in handoff.recent(db,s['id']))]}
    if not ids:return result
    sql='''SELECT m.*,u.name sender_name FROM chat_messages m JOIN users u ON u.id=m.sender_id
             WHERE m.date=? AND m.shop_id IN ('''+','.join('?' for _ in ids)+')'
    args=[day,*ids]
    if needle:
        sql+=' AND (instr(lower(m.text),lower(?))>0 OR instr(lower(u.name),lower(?))>0)';args.extend([needle,needle])
    if after:sql+=' AND m.id>?';args.append(after)
    if before:sql+=' AND m.id<?';args.append(before)
    # 增量同步按正序分页，首次和更早历史按倒序取最新100条后翻转。
    rows=db.execute(sql+(' ORDER BY m.id ASC' if after else ' ORDER BY m.id DESC')+' LIMIT 101',args).fetchall()
    result['hasMore']=len(rows)>100;rows=rows[:100]
    if not after:rows.reverse()
    result['rows']=[doc(r) for r in rows]
    if rows:result['cursor']=rows[-1]['id'];result['oldest']=rows[0]['id']
    return result


def send(db,user,body):
    key,shop_id=body.get('requestId'),body.get('shopId')
    if not isinstance(key,str) or not 16<=len(key)<=100:raise Error(400,'提交标识无效')
    text,files=body.get('text',''),body.get('files',[])
    if not isinstance(text,str) or len(text)>2000:raise Error(400,'每条文字最多2000字')
    if not isinstance(files,list) or len(files)>3 or any(not isinstance(f,str) for f in files) or len(set(files))!=len(files):raise Error(400,'每条消息最多3张图片，且不能重复')
    if not text.strip() and not files:raise Error(400,'请填写文字或添加图片')
    db.execute('BEGIN IMMEDIATE');access(db,user,shop_id,True)
    digest=hashlib.sha256(json.dumps(body,sort_keys=True).encode()).hexdigest()
    old=db.execute('SELECT * FROM chat_requests WHERE request_id=?',(key,)).fetchone()
    if old:
        if old['sender_id']!=user['id'] or old['digest']!=digest:raise Error(409,'重复请求的内容不一致')
        return json.loads(old['response_json'])
    for file_id in files:
        if not db.execute('SELECT 1 FROM chat_files WHERE id=? AND shop_id=? AND uploader_id=?',(file_id,shop_id,user['id'])).fetchone():
            raise Error(400,'图片不属于本人及所选店铺，请重新上传')
    now=int(time.time());day=datetime.fromtimestamp(now,timezone(timedelta(hours=8))).date().isoformat()
    cursor=db.execute('INSERT INTO chat_messages(shop_id,sender_id,text,files_json,date,created_at) VALUES (?,?,?,?,?,?)',
                      (shop_id,user['id'],text.strip(),json.dumps(files),day,now))
    result={'ok':True,'id':cursor.lastrowid,'date':day}
    db.execute('INSERT INTO chat_requests VALUES (?,?,?,?)',(key,user['id'],digest,json.dumps(result)))
    return result


def upload(db,user,root,shop_id,payload):
    access(db,user,shop_id,True)
    fmt=proofs.validate_image(payload)
    db.execute('BEGIN IMMEDIATE');access(db,user,shop_id,True)
    digest=hashlib.sha256(payload).hexdigest()
    old=db.execute('SELECT id FROM chat_files WHERE shop_id=? AND uploader_id=? AND content_hash=?',(shop_id,user['id'],digest)).fetchone()
    if old:return {'id':old['id']}
    content_type,extension=proofs.FORMATS[fmt];file_id='chat_'+secrets.token_hex(16)
    root.mkdir(parents=True,exist_ok=True);target=root/(file_id+'.'+extension);temporary=target.with_suffix('.tmp')
    try:
        temporary.write_bytes(payload);os.replace(temporary,target)
        db.execute('INSERT INTO chat_files VALUES (?,?,?,?,?,?,?,?)',(file_id,shop_id,user['id'],digest,content_type,extension,len(payload),int(time.time())))
        db.commit()
    except Exception:
        target.unlink(missing_ok=True);temporary.unlink(missing_ok=True);raise
    return {'id':file_id}


def file_access(db,user,root,file_id):
    row=db.execute('SELECT * FROM chat_files WHERE id=?',(file_id,)).fetchone()
    if not row:raise Error(404,'聊天图片不存在')
    access(db,user,row['shop_id'])
    published=db.execute('SELECT 1 FROM chat_messages WHERE shop_id=? AND EXISTS(SELECT 1 FROM json_each(files_json) WHERE value=?)',(row['shop_id'],file_id)).fetchone()
    if not published and row['uploader_id']!=user['id']:raise Error(403,'未发送的图片仅上传者可查看')
    target=root/(row['id']+'.'+row['extension'])
    if not target.is_file():raise Error(404,'图片文件不存在，请核对备份')
    return target,row['content_type']
