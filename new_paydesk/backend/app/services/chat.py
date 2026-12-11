"""Conversation chat with legacy shop adapters and live account authorization."""
import json
from app.core.errors import AppError
from app.schemas.schedules import valid_iso_date
from app.services import m3_common
from app.services.schedules import epoch_iso

MAX_SQLITE_ID = 9_223_372_036_854_775_807


def conversation_access(conn, actor, conversation_id, *, write=False, date_context=None):
    if actor['status'] != 'approved':
        raise AppError('ACCOUNT_NOT_APPROVED',403,'账号尚未审核通过或已停用')
    row=conn.execute("SELECT c.*,s.name AS shop_name,COALESCE(s.status,'active') AS status FROM chat_conversations c LEFT JOIN shops s ON s.id=c.shop_id WHERE c.id=?",(conversation_id,)).fetchone()
    if row is None:
        raise AppError('NOT_FOUND',404,'会话不存在')
    if write:
        if date_context is not None:
            try:
                valid_iso_date(date_context)
            except ValueError:
                raise AppError('VALIDATION_ERROR',422,'日期必须为有效的 YYYY-MM-DD') from None
            if date_context != m3_common.today_beijing():
                raise AppError('CHAT_READ_ONLY',409,'历史日期消息仅供查看')
        if row['status'] != 'active':
            raise AppError('CHAT_READ_ONLY',409,'停用门店会话仅供查看')
    return row


def shop_conversation(conn, shop_id):
    row=conn.execute("SELECT id FROM chat_conversations WHERE shop_id=?",(shop_id,)).fetchone()
    if row is None:
        raise AppError('NOT_FOUND',404,'店铺不存在')
    return row['id']


def access(conn, actor, shop_id, *, write=False, date_context=None):
    conversation_access(conn,actor,shop_conversation(conn,shop_id),write=write,date_context=date_context)
    return conn.execute('SELECT * FROM shops WHERE id=?',(shop_id,)).fetchone()


def accessible_shops(conn, actor):
    if actor['status'] != 'approved':
        raise AppError('ACCOUNT_NOT_APPROVED',403,'账号尚未审核通过或已停用')
    return list(conn.execute('SELECT * FROM shops ORDER BY name,id'))


def conversations_response(conn,actor):
    conversation_access(conn,actor,'general')
    rows=conn.execute("SELECT c.*,s.name AS shop_name,COALESCE(s.status,'active') AS status FROM chat_conversations c LEFT JOIN shops s ON s.id=c.shop_id ORDER BY c.kind,s.name,c.id")
    return {'todayBeijing':m3_common.today_beijing(),'serverNowEpochMs':m3_common.epoch_ms(),'items':[
        {'id':r['id'],'kind':r['kind'],'name':'总聊天群' if r['kind']=='general' else r['shop_name'],
         'shopId':r['shop_id'],'status':r['status'],'canSend':r['status']=='active'} for r in rows]}


def shops_response(conn,actor):
    return {'todayBeijing':m3_common.today_beijing(),'serverNowEpochMs':m3_common.epoch_ms(),'items':[
        {'shopId':r['id'],'shopName':r['name'],'status':r['status'],'canSend':r['status']=='active','recentMemberCount':0}
        for r in accessible_shops(conn,actor)]}


MESSAGE_SELECT = """SELECT m.*,u.name AS sender_name,u.role AS sender_role,s.name AS shop_name
FROM chat_messages m JOIN users u ON u.id=m.sender_id LEFT JOIN shops s ON s.id=m.shop_id"""


def message_item(row, *, legacy=False):
    item={'id':row['id'],'senderId':row['sender_id'],'senderName':row['sender_name'],'senderRole':row['sender_role'],
          'text':row['text'],'fileIds':json.loads(row['files_json']),'date':row['date'],'createdAt':epoch_iso(row['created_at'])}
    if legacy:
        item.update(shopId=row['shop_id'],shopName=row['shop_name'])
    else:
        item['conversationId']=row['conversation_id']
    return item


def _messages(conn, identifiers, day, q, after, before, legacy):
    if after is not None and before is not None:
        raise AppError('VALIDATION_ERROR',422,'after 与 before 不可同时使用')
    result={'hasMore':False,'cursor':after,'oldestCursor':None,'items':[]}
    if not identifiers or after is not None and after>=MAX_SQLITE_ID:
        return result
    sql=MESSAGE_SELECT+' WHERE m.date=? AND m.conversation_id IN ('+','.join('?' for _ in identifiers)+')'
    args=[day,*identifiers]
    if q:
        sql+=' AND (instr(lower(m.text),lower(?))>0 OR instr(lower(u.name),lower(?))>0)'
        args.extend([q,q])
    if after is not None:
        sql+=' AND m.id>?';args.append(after)
    if before is not None and before<=MAX_SQLITE_ID:
        sql+=' AND m.id<?';args.append(before)
    sql+=' ORDER BY m.id '+('ASC' if after is not None else 'DESC')+' LIMIT 101'
    rows=conn.execute(sql,args).fetchall()
    result['hasMore']=len(rows)>100
    rows=rows[:100]
    if after is None:
        rows.reverse()
    result['items']=[message_item(r,legacy=legacy) for r in rows]
    if rows:
        result.update(cursor=rows[-1]['id'],oldestCursor=rows[0]['id'])
    return result


def conversation_messages(conn,actor,conversation_id,*,date=None,q=None,after=None,before=None):
    row=conversation_access(conn,actor,conversation_id)
    today=m3_common.today_beijing();day=date or today
    return {'conversationId':conversation_id,'date':day,'todayBeijing':today,'isReadOnlyDate':day!=today,
            'canSend':day==today and row['status']=='active',**_messages(conn,[conversation_id],day,q,after,before,False)}


def messages_response(conn,actor,*,shop_id='all',date=None,q=None,after=None,before=None):
    shops=accessible_shops(conn,actor) if shop_id=='all' else [access(conn,actor,shop_id)]
    today=m3_common.today_beijing();day=date or today
    identifiers=[s['id'] for s in shops]
    return {'date':day,'todayBeijing':today,'isReadOnlyDate':day!=today,'accessibleShopIds':identifiers,
            'sendableShopIds':[s['id'] for s in shops if s['status']=='active' and day==today],
            **_messages(conn,[shop_conversation(conn,s) for s in identifiers],day,q,after,before,True)}


def send_conversation_message(conn,actor,conversation_id,body,*,legacy=False):
    conv=conversation_access(conn,actor,conversation_id,write=True)
    for file_id in body.file_ids:
        if conn.execute('SELECT 1 FROM chat_files WHERE id=? AND conversation_id=? AND uploader_id=?',
                        (file_id,conversation_id,actor['id'])).fetchone() is None:
            raise AppError('VALIDATION_ERROR',422,'图片不属于本人及当前会话，请重新上传')
    now=m3_common.now_epoch()
    cursor=conn.execute('INSERT INTO chat_messages(conversation_id,shop_id,sender_id,text,files_json,date,created_at) VALUES(?,?,?,?,?,?,?)',
        (conversation_id,conv['shop_id'],actor['id'],body.text,json.dumps(body.file_ids),epoch_iso(now)[:10],now))
    return message_item(conn.execute(MESSAGE_SELECT+' WHERE m.id=?',(cursor.lastrowid,)).fetchone(),legacy=legacy)


def send_message(conn,actor,body):
    return send_conversation_message(conn,actor,shop_conversation(conn,body.shop_id),body,legacy=True)


def file_row(conn,actor,file_id):
    if any(c in file_id for c in ('/','\\',':')):
        raise AppError('NOT_FOUND',404,'聊天图片不存在')
    row=conn.execute('SELECT * FROM chat_files WHERE id=?',(file_id,)).fetchone()
    if row is None:
        raise AppError('NOT_FOUND',404,'聊天图片不存在')
    conversation_access(conn,actor,row['conversation_id'])
    published=conn.execute('SELECT 1 FROM chat_messages WHERE conversation_id=? AND EXISTS(SELECT 1 FROM json_each(files_json) WHERE value=?) LIMIT 1',(row['conversation_id'],file_id)).fetchone()
    if published is None and actor['role']!='manager' and row['uploader_id']!=actor['id']:
        raise AppError('FORBIDDEN',403,'未发送的图片仅上传者或店长可查看')
    return row
