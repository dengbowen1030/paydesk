"""老板每日经营流水与月度利润。工资只按最新有效班次草稿全店扣一次。"""
import json
import time
import re
from decimal import Decimal,InvalidOperation
import payroll
import scheduling
import settlement

Error=scheduling.ScheduleError
FIELDS={'revenue':'闲鱼流水','transfer':'转账','refund':'退款','cost':'经营成本','adSpend':'经营广告费',
        'otherExpense':'其他支出','otherIncome':'其他收入','referenceShare':'租号分成（参考）'}


def initialize(db):
    db.executescript('''
      CREATE TABLE IF NOT EXISTS finance_daily (
        id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id TEXT NOT NULL REFERENCES shops(id), date TEXT NOT NULL,
        amounts_json TEXT NOT NULL, note TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
        voided INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL,
        UNIQUE(shop_id,date));
      CREATE TABLE IF NOT EXISTS finance_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT, daily_id INTEGER NOT NULL REFERENCES finance_daily(id),
        actor_id TEXT NOT NULL REFERENCES users(id), action TEXT NOT NULL, reason TEXT NOT NULL,
        before_json TEXT, after_json TEXT NOT NULL, created_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS finance_requests (
        request_id TEXT PRIMARY KEY, actor_id TEXT NOT NULL, digest TEXT NOT NULL, result_json TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS finance_month_fees (
        id INTEGER PRIMARY KEY AUTOINCREMENT,shop_id TEXT NOT NULL REFERENCES shops(id),month TEXT NOT NULL,
        amount_cents INTEGER NOT NULL,version INTEGER NOT NULL,updated_at INTEGER NOT NULL,
        migration_json TEXT,UNIQUE(shop_id,month));
      CREATE TABLE IF NOT EXISTS finance_fee_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,fee_id INTEGER NOT NULL REFERENCES finance_month_fees(id),
        actor_id TEXT NOT NULL REFERENCES users(id),reason TEXT NOT NULL,before_cents INTEGER,
        after_cents INTEGER NOT NULL,created_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS finance_migrations (name TEXT PRIMARY KEY);
    ''')
    if not db.execute("SELECT 1 FROM finance_migrations WHERE name='monthly_fee_v1'").fetchone():
        groups={}
        for row in db.execute('SELECT * FROM finance_daily WHERE voided=0'):
            amounts=json.loads(row['amounts_json'])
            if 'platformFee' not in amounts:continue
            groups.setdefault((row['shop_id'],row['date'][:7]),[]).append({'dailyId':row['id'],'version':row['version'],'amountCents':amounts['platformFee']})
        for (shop,month),originals in groups.items():
            db.execute('INSERT OR IGNORE INTO finance_month_fees(shop_id,month,amount_cents,version,updated_at,migration_json) VALUES (?,?,?,1,?,?)',
                       (shop,month,sum(r['amountCents'] for r in originals),int(time.time()),json.dumps(originals)))
        db.execute("INSERT INTO finance_migrations VALUES ('monthly_fee_v1')")


def boss(user):
    if user['role']!='boss':raise Error(403,'经营流水和利润报表仅老板可访问')


def money(value,label):
    try:
        if isinstance(value,bool) or value is None or not isinstance(value,(str,int,float)):raise ValueError()
        number=Decimal(str(value))
        if not number.is_finite() or not 0<=number<=Decimal('999999999.99') or number!=number.quantize(Decimal('.01')):raise ValueError()
        return int(number*100)
    except (ValueError,InvalidOperation):raise Error(400,label+'须为0至999999999.99元，最多2位小数；无金额请明确填0')


def shop_checked(db,shop_id):
    if not isinstance(shop_id,str) or not shop_id:raise Error(400,'请选择店铺')
    row=db.execute('SELECT * FROM shops WHERE id=?',(shop_id,)).fetchone()
    if not row:raise Error(404,'店铺不存在')
    return row


def doc(row):
    return {'id':row['id'],'shopId':row['shop_id'],'date':row['date'],'amounts':json.loads(row['amounts_json']),
            'note':row['note'],'version':row['version'],'voided':bool(row['voided']),'updatedAt':row['updated_at']}


def operating(amounts):
    return amounts['revenue']+amounts['transfer']-amounts['refund']-amounts['cost']-amounts['adSpend']-amounts['otherExpense']+amounts['otherIncome']


def save_month_fee(db,user,body):
    boss(user)
    key=body.get('requestId');reason=body.get('reason')
    if not isinstance(key,str) or not 16<=len(key)<=100:raise Error(400,'提交标识无效')
    if not isinstance(reason,str) or not 1<=len(reason.strip())<=500:raise Error(400,'请填写修改原因（1至500字）')
    db.execute('BEGIN IMMEDIATE')
    hashed=payroll.digest({'action':'monthFee','body':body})
    prior=db.execute('SELECT * FROM finance_requests WHERE request_id=?',(key,)).fetchone()
    if prior:
        if prior['actor_id']!=user['id'] or prior['digest']!=hashed:raise Error(409,'重复请求的内容不一致')
        return json.loads(prior['result_json'])
    shop=shop_checked(db,body.get('shopId'));month=body.get('month');settlement.month_range(month)
    if month>scheduling.today_beijing()[:7]:raise Error(400,'不能录入未来月份的实际抽成')
    row=db.execute('SELECT * FROM finance_month_fees WHERE shop_id=? AND month=?',(shop['id'],month)).fetchone()
    if type(body.get('version')) is not int or body['version']!=(row['version'] if row else 0):raise Error(409,'月度抽成已变化，请重新加载后修改')
    if not row and shop['status']!='active':raise Error(409,'停用店铺不能新增月度抽成，可修改已有历史记录')
    amount=money(body.get('amount'),'月度闲鱼抽成');now=int(time.time())
    if row:
        db.execute('UPDATE finance_month_fees SET amount_cents=?,version=version+1,updated_at=? WHERE id=?',(amount,now,row['id']))
        fee_id=row['id']
    else:
        fee_id=db.execute('INSERT INTO finance_month_fees(shop_id,month,amount_cents,version,updated_at) VALUES (?,?,?,1,?)',(shop['id'],month,amount,now)).lastrowid
    db.execute('INSERT INTO finance_fee_events(fee_id,actor_id,reason,before_cents,after_cents,created_at) VALUES (?,?,?,?,?,?)',
               (fee_id,user['id'],reason.strip(),row['amount_cents'] if row else None,amount,now))
    result={'ok':True,'version':row['version']+1 if row else 1}
    db.execute('INSERT INTO finance_requests VALUES (?,?,?,?)',(key,user['id'],hashed,json.dumps(result)))
    return result


def daily(db,user,shop_id,day):
    boss(user);shop_checked(db,shop_id);scheduling.valid_date(day)
    row=db.execute('SELECT * FROM finance_daily WHERE shop_id=? AND date=?',(shop_id,day)).fetchone()
    history=[]
    if row:
        history=[{'action':r['action'],'reason':r['reason'],'actorName':r['name'],'createdAt':r['created_at'],
                  'before':json.loads(r['before_json']),'after':json.loads(r['after_json'])}
                 for r in db.execute('SELECT e.*,u.name FROM finance_events e JOIN users u ON u.id=e.actor_id WHERE daily_id=? ORDER BY e.id DESC',(row['id'],))]
    reference={k:0 for k in ('transfer','refund','cost')}
    for entry in db.execute("SELECT type,amount_cents FROM business_entries WHERE shop_id=? AND substr(occurred_at,1,10)=? AND checked_status='confirmed'",(shop_id,day)):
        if entry['type'] in reference:reference[entry['type']]+=entry['amount_cents']
    return {'shopId':shop_id,'date':day,'record':doc(row) if row else None,'history':history,'reference':reference}


def mutate(db,user,body,action):
    boss(user)
    key=body.get('requestId');reason=body.get('reason')
    if not isinstance(key,str) or not 16<=len(key)<=100:raise Error(400,'提交标识无效')
    if not isinstance(reason,str) or not 1<=len(reason.strip())<=500:raise Error(400,'请填写操作原因（1至500字）')
    db.execute('BEGIN IMMEDIATE')
    hashed=payroll.digest({'action':action,'body':body})
    old=db.execute('SELECT * FROM finance_requests WHERE request_id=?',(key,)).fetchone()
    if old:
        if old['actor_id']!=user['id'] or old['digest']!=hashed:raise Error(409,'重复请求的内容不一致')
        return json.loads(old['result_json'])
    shop=shop_checked(db,body.get('shopId'));day=scheduling.valid_date(body.get('date'))
    if day>scheduling.today_beijing():raise Error(400,'不能录入未来日期的实际经营流水')
    row=db.execute('SELECT * FROM finance_daily WHERE shop_id=? AND date=?',(shop['id'],day)).fetchone()
    if type(body.get('version')) is not int or body['version']!=(row['version'] if row else 0):
        raise Error(409,'该店当天已有记录或金额已变化，请重新加载原记录后修改累计金额')
    before=doc(row) if row else None;now=int(time.time())
    if action=='void':
        if not row or row['voided']:raise Error(409,'记录不存在或已作废')
        db.execute('UPDATE finance_daily SET voided=1,version=version+1,updated_at=? WHERE id=?',(now,row['id']))
    elif action=='save':
        values=body.get('amounts');note=body.get('note','')
        if not isinstance(values,dict) or set(values)!=set(FIELDS):raise Error(400,'请完整填写全部经营金额，不能提交工资或未知字段')
        amounts={k:money(values[k],label) for k,label in FIELDS.items()}
        if not isinstance(note,str) or len(note)>1000:raise Error(400,'备注最多1000字')
        if not row and shop['status']!='active':raise Error(409,'停用店铺不能新增流水，可修改已有历史记录')
        if row:db.execute('UPDATE finance_daily SET amounts_json=?,note=?,voided=0,version=version+1,updated_at=? WHERE id=?',
                          (json.dumps(amounts),note,now,row['id']))
        else:db.execute('INSERT INTO finance_daily(shop_id,date,amounts_json,note,updated_at) VALUES (?,?,?,?,?)',(shop['id'],day,json.dumps(amounts),note,now))
    else:raise Error(400,'经营流水操作无效')
    after=doc(db.execute('SELECT * FROM finance_daily WHERE shop_id=? AND date=?',(shop['id'],day)).fetchone())
    db.execute('INSERT INTO finance_events(daily_id,actor_id,action,reason,before_json,after_json,created_at) VALUES (?,?,?,?,?,?,?)',
               (after['id'],user['id'],action,reason.strip(),json.dumps(before,ensure_ascii=False),json.dumps(after,ensure_ascii=False),now))
    result={'ok':True,'id':after['id'],'version':after['version']}
    db.execute('INSERT INTO finance_requests VALUES (?,?,?,?)',(key,user['id'],hashed,json.dumps(result)))
    return result


def wage_report(db,user,start,end,coverage):
    wages={};units=[];issues=[]
    for raw in db.execute('SELECT * FROM schedules WHERE date>=? AND date<? ORDER BY date,slot,id',(start,end)):
        latest=db.execute('SELECT * FROM payroll_snapshots WHERE shift_id=? ORDER BY revision DESC LIMIT 1',(raw['id'],)).fetchone()
        if raw['status']=='cancelled' and not latest:continue
        current=payroll.unit(db,user,raw['id'])
        reasons=current['issues']+(['最新核算草稿需要重核'] if current['stale'] else [])+(['未生成核算草稿'] if not latest else [])
        valid=not reasons
        amount=latest['amount_cents'] if valid else None
        if valid:wages[raw['date']]=wages.get(raw['date'],0)+amount
        person=current['source']['shift']['employeeName']
        for reason in dict.fromkeys(reasons):issues.append({'date':raw['date'],'shiftId':raw['id'],'message':person+' · '+scheduling.SLOTS[raw['slot']][0]+'：'+reason})
        if raw['status']=='active':
            for shop in current['source']['shift']['shopIds']:
                if (shop,raw['date']) not in coverage:
                    name=db.execute('SELECT name FROM shops WHERE id=?',(shop,)).fetchone()['name']
                    issues.append({'date':raw['date'],'shiftId':raw['id'],'shopId':shop,'message':name+'存在排班但尚未录入当天流水'})
        units.append({'shiftId':raw['id'],'employeeId':raw['employee_id'],'employeeName':person,'date':raw['date'],
                      'slot':raw['slot'],'amountCents':amount,'snapshotId':latest['id'] if latest else None,
                      'revision':latest['revision'] if latest else None,'valid':valid})
    return wages,units,issues


def overview(db,user,month,shop_id='all'):
    boss(user);start,end=settlement.month_range(month)
    if shop_id!='all':shop_checked(db,shop_id)
    rows=[doc(r) for r in db.execute('SELECT * FROM finance_daily WHERE date>=? AND date<? ORDER BY date,shop_id',(start,end))]
    visible=[r for r in rows if shop_id=='all' or r['shopId']==shop_id]
    active=[r for r in visible if not r['voided']]
    coverage={(r['shopId'],r['date']) for r in rows if not r['voided']}
    wages,units,issues=wage_report(db,user,start,end,coverage) if shop_id=='all' else ({},[],[])
    days={};totals={k:0 for k in FIELDS}
    for row in active:
        amounts=days.setdefault(row['date'],{k:0 for k in FIELDS})
        for k in FIELDS:amounts[k]+=row['amounts'][k];totals[k]+=row['amounts'][k]
    for day in set(wages)|{i['date'] for i in issues}:days.setdefault(day,{k:0 for k in FIELDS})
    daily_rows=[]
    for day,amounts in sorted(days.items()):
        problems=[i for i in issues if i['date']==day]
        daily_rows.append({'date':day,'amounts':amounts,'operatingCents':operating(amounts),
                           'wageCents':wages.get(day,0) if shop_id=='all' else None,
                           'netCents':operating(amounts)-wages.get(day,0) if shop_id=='all' and not problems else None,
                           'complete':not problems,'hasLedger':any(r['date']==day for r in active)})
    wage_total=sum(wages.values())
    fee_rows=[r for r in db.execute('SELECT * FROM finance_month_fees WHERE month=?',(month,)) if shop_id=='all' or r['shop_id']==shop_id]
    fee_total=sum(r['amount_cents'] for r in fee_rows)
    selected_fee=next(iter(fee_rows),None) if shop_id!='all' else None
    fee_history=[]
    if selected_fee:
        fee_history=[dict(r) for r in db.execute('SELECT e.*,u.name AS actorName FROM finance_fee_events e JOIN users u ON u.id=e.actor_id WHERE fee_id=? ORDER BY e.id DESC',(selected_fee['id'],))]
    actual=totals['revenue']+totals['transfer']-totals['refund']
    gross=actual-totals['cost']
    for day in daily_rows:
        a=day['amounts'];day['profitCents']=a['revenue']+a['transfer']-a['refund']-a['cost']-a['adSpend']
        day['afterWageCents']=day['profitCents']-day['wageCents'] if shop_id=='all' and day['complete'] else None
    return {'month':month,'shopId':shop_id,'shops':[dict(r) for r in db.execute('SELECT * FROM shops ORDER BY name,id')],
            'fields':FIELDS,'records':visible,'days':daily_rows,'totals':totals,'actualRevenueCents':totals['revenue']+totals['transfer']-totals['refund'],
            'grossProfitCents':gross,'monthFeeCents':fee_total,
            'monthFee':{'amountCents':selected_fee['amount_cents'] if selected_fee else 0,'version':selected_fee['version'] if selected_fee else 0,
                        'migrated':bool(selected_fee and selected_fee['migration_json']),'history':fee_history},
            'operatingCents':operating(totals)-fee_total,'effectiveWageCents':wage_total if shop_id=='all' else None,
            'netCents':operating(totals)-fee_total-wage_total if shop_id=='all' and not issues else None,
            'complete':not issues,'issues':issues,'wageUnits':units,'recordCount':len(active),
            'hasData':bool(active or units or fee_rows)}


def annual(db,user,year,shop_id='all'):
    boss(user)
    if not isinstance(year,str) or not re.fullmatch(r'[0-9]{4}',year) or not 1<=int(year)<=9998:
        raise Error(400,'请选择有效年份（0001至9998）')
    if shop_id!='all':shop_checked(db,shop_id)
    if not db.in_transaction:db.execute('BEGIN')
    today=scheduling.today_beijing()[:7]
    months=[];totals={k:0 for k in FIELDS}
    amount_keys=('actualRevenueCents','grossProfitCents','operatingCents','monthFeeCents')
    sums={key:0 for key in amount_keys};wages=0;known_net=0;missing=[];incomplete=[]
    for number in range(1,13):
        month=f'{year}-{number:02d}'
        report=overview(db,user,month,shop_id)
        future=month>today
        has_data=report['hasData']
        row={key:report[key] for key in (*amount_keys,'totals','effectiveWageCents','netCents','complete','recordCount')}
        row.update({'month':month,'hasData':has_data,'future':future,'issueCount':len(report['issues'])})
        months.append(row)
        if future:continue
        if not has_data:
            missing.append(month)
            continue
        if not report['complete']:incomplete.append(month)
        for key in FIELDS:totals[key]+=report['totals'][key]
        for key in amount_keys:sums[key]+=report[key]
        wages+=report['effectiveWageCents'] or 0
        if report['netCents'] is not None:known_net+=report['netCents']
    has_data=any(m['hasData'] and not m['future'] for m in months)
    complete=has_data and not missing and not incomplete
    return {'year':year,'shopId':shop_id,'shops':report['shops'],'months':months,'totals':totals,**sums,
            'effectiveWageCents':wages if shop_id=='all' else None,
            'netCents':known_net if shop_id=='all' and complete else None,
            'complete':complete,'hasData':has_data,'missingMonths':missing,'incompleteMonths':incomplete,
            'recordedMonths':sum(m['hasData'] and not m['future'] for m in months)}
