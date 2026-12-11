"""按员工/月确认与公布班次工资，保留补差及线下发放登记；不执行转账。"""
import json
import re
import time
from datetime import date
import payroll
import scheduling


def initialize(db):
    db.executescript('''
      CREATE TABLE IF NOT EXISTS wage_statements (
        id INTEGER PRIMARY KEY AUTOINCREMENT, employee_id TEXT NOT NULL REFERENCES users(id),
        month TEXT NOT NULL, revision INTEGER NOT NULL, kind TEXT NOT NULL,
        base_statement_id INTEGER REFERENCES wage_statements(id), amount_cents INTEGER NOT NULL,
        target_total_cents INTEGER NOT NULL, source_hash TEXT NOT NULL, snapshot_json TEXT NOT NULL,
        actor_id TEXT NOT NULL REFERENCES users(id), reason TEXT NOT NULL, created_at INTEGER NOT NULL,
        published_at INTEGER, cancelled_at INTEGER, version INTEGER NOT NULL,
        UNIQUE(employee_id,month,revision));
      CREATE UNIQUE INDEX IF NOT EXISTS one_pending_statement ON wage_statements(employee_id,month)
        WHERE published_at IS NULL AND cancelled_at IS NULL;
      CREATE TABLE IF NOT EXISTS wage_payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT, statement_id INTEGER NOT NULL REFERENCES wage_statements(id),
        amount_cents INTEGER NOT NULL, paid_on TEXT NOT NULL, method TEXT NOT NULL,
        actor_id TEXT NOT NULL REFERENCES users(id), note TEXT NOT NULL, created_at INTEGER NOT NULL, voided_at INTEGER);
      CREATE TABLE IF NOT EXISTS settlement_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT, statement_id INTEGER NOT NULL REFERENCES wage_statements(id),
        action TEXT NOT NULL, actor_id TEXT NOT NULL REFERENCES users(id), reason TEXT NOT NULL,
        before_json TEXT, after_json TEXT NOT NULL, created_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS settlement_requests (
        request_id TEXT PRIMARY KEY, actor_id TEXT NOT NULL REFERENCES users(id),
        payload_hash TEXT NOT NULL, response_json TEXT NOT NULL);
    ''')


def month_range(month):
    if not isinstance(month,str) or not re.fullmatch(r'\d{4}-(0[1-9]|1[0-2])',month):
        raise payroll.PayrollError(400,'请选择有效月份')
    try:
        start=date.fromisoformat(month+'-01')
        end=date(start.year+1,1,1) if start.month==12 else date(start.year,start.month+1,1)
        return start.isoformat(),end.isoformat()
    except ValueError:
        raise payroll.PayrollError(400,'请选择有效月份')


def paid_cents(db,statement_id):
    return db.execute('SELECT COALESCE(SUM(amount_cents),0) FROM wage_payments WHERE statement_id=? AND voided_at IS NULL',(statement_id,)).fetchone()[0]


def statement_doc(db,row,with_history=True):
    paid=paid_cents(db,row['id'])
    result={**dict(row),'snapshot':json.loads(row['snapshot_json']),'paidCents':paid,
            'remainingCents':row['amount_cents']-paid,
            'actorName':db.execute('SELECT name FROM users WHERE id=?',(row['actor_id'],)).fetchone()['name']}
    del result['snapshot_json']
    result['payments']=[{**dict(p),'actorName':p['name']} for p in db.execute('''SELECT p.*,u.name FROM wage_payments p
                        JOIN users u ON u.id=p.actor_id WHERE statement_id=? ORDER BY p.id DESC''',(row['id'],))]
    if with_history:
        result['history']=[{'action':h['action'],'actorName':h['name'],'reason':h['reason'],'createdAt':h['created_at'],
                            'before':json.loads(h['before_json']),'after':json.loads(h['after_json'])}
                           for h in db.execute('''SELECT e.*,u.name FROM settlement_events e JOIN users u ON u.id=e.actor_id
                           WHERE statement_id=? ORDER BY e.id DESC''',(row['id'],))]
    return result


def preview(db,user,employee_id,month):
    payroll.boss(user)
    start,end=month_range(month)
    employee=db.execute("SELECT id,name,status FROM users WHERE id=? AND role='employee'",(employee_id,)).fetchone()
    if not employee:
        raise payroll.PayrollError(404,'员工不存在')
    units=[];issues=[]
    for shift in db.execute('SELECT * FROM schedules WHERE employee_id=? AND date>=? AND date<? ORDER BY date,slot,id',(employee_id,start,end)):
        if shift['status']=='cancelled' and not db.execute('SELECT 1 FROM payroll_snapshots WHERE shift_id=?',(shift['id'],)).fetchone():
            continue
        current=payroll.unit(db,user,shift['id'])
        latest=current['history'][0] if current['history'] else None
        problems=current['issues']+(['最新核算草稿需要重核'] if current['stale'] else [])+(['尚未生成核算草稿'] if not latest else [])
        if problems:
            issues.append(shift['date']+' '+scheduling.SLOTS[shift['slot']][0]+'：'+'；'.join(problems))
        units.append({'shiftId':shift['id'],'date':shift['date'],'slot':shift['slot'],
                      'snapshotId':latest['id'] if latest else None,'revision':latest['revision'] if latest else None,
                      'amountCents':latest['snapshot']['calculation']['amountCents'] if latest else None,'issues':problems})
    if not units:issues.append('本月没有可确认的班次工资')
    legacy=db.execute('''SELECT COUNT(*) FROM wages w WHERE employee_id=? AND month=? AND NOT EXISTS(
                         SELECT 1 FROM wage_statements s WHERE w.id='statement_'||s.id AND s.published_at IS NOT NULL)''',(employee_id,month)).fetchone()[0]
    if legacy:issues.append('该月存在旧工资记录，请先对账，避免重复公布')
    total=sum(u['amountCents'] or 0 for u in units)
    fingerprint=payroll.digest({'employeeId':employee_id,'month':month,'units':units})
    statements=[statement_doc(db,r) for r in db.execute('SELECT * FROM wage_statements WHERE employee_id=? AND month=? ORDER BY revision DESC',(employee_id,month))]
    pending=next((s for s in statements if s['published_at'] is None and s['cancelled_at'] is None),None)
    published=[s for s in statements if s['published_at'] is not None]
    latest=published[0] if published else None
    for s in statements:s['stale']=s['source_hash']!=fingerprint or bool(issues)
    return {'employee':dict(employee),'month':month,'units':units,'issues':issues,'sourceHash':fingerprint,
            'currentTotalCents':total,'statements':statements,'pendingId':pending['id'] if pending else None,
            'latestRevision':statements[0]['revision'] if statements else 0,'baseStatementId':latest['id'] if latest else None,
            'proposedDifferenceCents':total-(latest['target_total_cents'] if latest else 0),
            'publishedCents':sum(s['amount_cents'] for s in published),'paidCents':sum(s['paidCents'] for s in published),
            'positiveRemainingCents':sum(max(0,s['remainingCents']) for s in published),
            'negativePendingCents':sum(min(0,s['amount_cents']) for s in published)}


def overview(db,user,month):
    payroll.boss(user)
    start,end=month_range(month)
    employees=[dict(r) for r in db.execute("SELECT id,name,status FROM users WHERE role='employee' ORDER BY name,id")]
    rows=[]
    for employee in employees:
        if not db.execute('SELECT 1 FROM schedules WHERE employee_id=? AND date>=? AND date<?',(employee['id'],start,end)).fetchone() and not db.execute('SELECT 1 FROM wage_statements WHERE employee_id=? AND month=?',(employee['id'],month)).fetchone():continue
        detail=preview(db,user,employee['id'],month)
        rows.append({k:detail[k] for k in ('employee','issues','currentTotalCents','publishedCents','paidCents','positiveRemainingCents','negativePendingCents','pendingId')})
    return {'month':month,'employees':employees,'rows':rows}


def begin(db,user,body,action):
    payroll.boss(user);db.execute('BEGIN IMMEDIATE')
    request_id=body.get('requestId')
    if not isinstance(request_id,str) or not 16<=len(request_id)<=100:raise payroll.PayrollError(400,'提交标识无效')
    hashed=payroll.digest({'action':action,'body':body})
    old=db.execute('SELECT * FROM settlement_requests WHERE request_id=?',(request_id,)).fetchone()
    if old:
        if old['actor_id']!=user['id'] or old['payload_hash']!=hashed:raise payroll.PayrollError(409,'重复请求的内容不一致')
        return request_id,hashed,json.loads(old['response_json'])
    if not isinstance(body.get('reason'),str) or not 1<=len(body['reason'].strip())<=500:raise payroll.PayrollError(400,'请填写操作原因（1至500字）')
    return request_id,hashed,None


def finish(db,user,key,hashed,result):
    db.execute('INSERT INTO settlement_requests VALUES (?,?,?,?)',(key,user['id'],hashed,json.dumps(result)))
    return result


def log(db,user,statement_id,action,reason,before):
    after=statement_doc(db,db.execute('SELECT * FROM wage_statements WHERE id=?',(statement_id,)).fetchone(),False)
    db.execute('INSERT INTO settlement_events(statement_id,action,actor_id,reason,before_json,after_json,created_at) VALUES (?,?,?,?,?,?,?)',
               (statement_id,action,user['id'],reason.strip(),json.dumps(before,ensure_ascii=False),json.dumps(after,ensure_ascii=False),int(time.time())))


def checked_row(db,body):
    if type(body.get('statementId')) is not int:raise payroll.PayrollError(400,'工资单编号无效')
    row=db.execute('SELECT * FROM wage_statements WHERE id=?',(body['statementId'],)).fetchone()
    if not row:raise payroll.PayrollError(404,'工资单不存在')
    if type(body.get('version')) is not int or body['version']!=row['version']:raise payroll.PayrollError(409,'工资单或发放登记已变化，请重新加载')
    return row


def mutate(db,user,body,action):
    key,hashed,replay=begin(db,user,body,action)
    if replay:return replay
    now=int(time.time());result={'ok':True}
    if action=='confirm':
        data=preview(db,user,body.get('employeeId'),body.get('month'))
        if data['issues']:raise payroll.PayrollError(409,'；'.join(data['issues']))
        if data['pendingId']:raise payroll.PayrollError(409,'已有待公布的确认单，请先公布或撤销未公布确认')
        if body.get('sourceHash')!=data['sourceHash'] or type(body.get('latestRevision')) is not int or body['latestRevision']!=data['latestRevision']:raise payroll.PayrollError(409,'本月核算依据已变化，请重新加载')
        last_published=next((s for s in data['statements'] if s['published_at'] is not None),None)
        if last_published and last_published['source_hash']==data['sourceHash']:raise payroll.PayrollError(409,'已有相同依据的工资确认，无需重复生成')
        snapshot={k:data[k] for k in ('employee','month','units','sourceHash','currentTotalCents')}
        revision=data['latestRevision']+1
        cursor=db.execute('''INSERT INTO wage_statements(employee_id,month,revision,kind,base_statement_id,amount_cents,target_total_cents,
                              source_hash,snapshot_json,actor_id,reason,created_at,version) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,1)''',
                          (data['employee']['id'],data['month'],revision,'difference' if data['baseStatementId'] else 'original',data['baseStatementId'],
                           data['proposedDifferenceCents'],data['currentTotalCents'],data['sourceHash'],json.dumps(snapshot,ensure_ascii=False),user['id'],body['reason'].strip(),now))
        statement_id=cursor.lastrowid;log(db,user,statement_id,action,body['reason'],None);result['statementId']=statement_id
    else:
        row=checked_row(db,body);before=statement_doc(db,row,False)
        if row['cancelled_at'] is not None:raise payroll.PayrollError(409,'该确认已撤销')
        if action=='publish':
            if row['published_at'] is not None:raise payroll.PayrollError(409,'该工资单已公布')
            data=preview(db,user,row['employee_id'],row['month'])
            if data['issues'] or row['source_hash']!=data['sourceHash']:raise payroll.PayrollError(409,'确认后核算依据已变化，须撤销未公布确认并重新确认')
            if row['base_statement_id']!=data['baseStatementId']:raise payroll.PayrollError(409,'补差基准已变化，请重新加载')
            db.execute('UPDATE wage_statements SET published_at=?,version=version+1 WHERE id=?',(now,row['id']))
            db.execute('INSERT INTO wages VALUES (?,?,?,?,?)',('statement_'+str(row['id']),row['employee_id'],row['month'],row['amount_cents'],json.dumps({'statementId':row['id'],'kind':row['kind'],'snapshot':json.loads(row['snapshot_json'])},ensure_ascii=False)))
        elif action=='cancel':
            if row['published_at'] is not None:raise payroll.PayrollError(409,'已公布工资不能撤销或改写，请另建补差单')
            db.execute('UPDATE wage_statements SET cancelled_at=?,version=version+1 WHERE id=?',(now,row['id']))
        elif action=='pay':
            if row['published_at'] is None:raise payroll.PayrollError(409,'请先公布工资，再登记实际发放')
            cents=payroll.deduction(body.get('amount'))
            if cents<=0 or row['amount_cents']<=0 or cents>row['amount_cents']-paid_cents(db,row['id']):raise payroll.PayrollError(400,'发放金额须为正数，且不能超过本单剩余应发；负差额单独待处理')
            paid_on=scheduling.valid_date(body.get('paidOn'))
            if paid_on>scheduling.today_beijing():raise payroll.PayrollError(400,'不能将未来日期登记为已发放')
            method=body.get('method')
            if method not in ('bank','wechat','alipay','cash','other'):raise payroll.PayrollError(400,'请选择发放方式')
            db.execute('INSERT INTO wage_payments(statement_id,amount_cents,paid_on,method,actor_id,note,created_at) VALUES (?,?,?,?,?,?,?)',
                       (row['id'],cents,paid_on,method,user['id'],body['reason'].strip(),now))
            db.execute('UPDATE wage_statements SET version=version+1 WHERE id=?',(row['id'],))
        elif action=='void-payment':
            if type(body.get('paymentId')) is not int:raise payroll.PayrollError(400,'发放记录编号无效')
            payment=db.execute('SELECT * FROM wage_payments WHERE id=? AND statement_id=?',(body['paymentId'],row['id'])).fetchone()
            if not payment or payment['voided_at'] is not None:raise payroll.PayrollError(409,'发放记录不存在或已作废')
            db.execute('UPDATE wage_payments SET voided_at=? WHERE id=?',(now,payment['id']))
            db.execute('UPDATE wage_statements SET version=version+1 WHERE id=?',(row['id'],))
        else:raise payroll.PayrollError(404,'工资处理操作不存在')
        log(db,user,row['id'],action,body['reason'],before)
    return finish(db,user,key,hashed,result)
