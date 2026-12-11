"""跨店同班核算草稿。金额按分计算，历史快照只追加；不公布或发放工资。"""
import hashlib
import json
import time
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP

import scheduling
import review
import business
import proofs

FORMULA_ID='merged_shift_v1'
FORMULA='（合并上下班差额－退款＋转账＋顾客用存款－顾客存款－成本－售后）×提成比例－当班投流扣项'
SIGNS={'refund':-1,'transfer':1,'usedDeposit':1,'deposit':-1,'cost':-1,'afterSales':-1}


class PayrollError(Exception):
    def __init__(self,status,message):
        self.status,self.message=status,message


def initialize(db):
    db.executescript('''
      CREATE TABLE IF NOT EXISTS payroll_rates (
        employee_id TEXT PRIMARY KEY REFERENCES users(id), rate_bp INTEGER NOT NULL,
        version INTEGER NOT NULL, updated_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS payroll_defaults (
        slot TEXT PRIMARY KEY, ad_cents INTEGER NOT NULL, version INTEGER NOT NULL, updated_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS payroll_inputs (
        shift_id TEXT PRIMARY KEY REFERENCES schedules(id), rate_bp INTEGER NOT NULL, ad_cents INTEGER NOT NULL,
        version INTEGER NOT NULL, actor_id TEXT NOT NULL REFERENCES users(id), updated_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS payroll_snapshots (
        id INTEGER PRIMARY KEY AUTOINCREMENT, shift_id TEXT NOT NULL REFERENCES schedules(id),
        employee_id TEXT NOT NULL REFERENCES users(id), date TEXT NOT NULL, slot TEXT NOT NULL,
        revision INTEGER NOT NULL, source_hash TEXT NOT NULL, input_version INTEGER NOT NULL,
        amount_cents INTEGER NOT NULL, snapshot_json TEXT NOT NULL, actor_id TEXT NOT NULL REFERENCES users(id),
        reason TEXT NOT NULL, created_at INTEGER NOT NULL, UNIQUE(shift_id,revision));
      CREATE TABLE IF NOT EXISTS payroll_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, target_id TEXT NOT NULL,
        actor_id TEXT NOT NULL REFERENCES users(id), reason TEXT NOT NULL,
        before_json TEXT, after_json TEXT NOT NULL, created_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS payroll_requests (
        request_id TEXT PRIMARY KEY, actor_id TEXT NOT NULL REFERENCES users(id), payload_hash TEXT NOT NULL,
        response_json TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS payroll_booking (
        shift_id TEXT PRIMARY KEY REFERENCES schedules(id),shop_id TEXT NOT NULL REFERENCES shops(id));
    ''')


def boss(user):
    if user['role']!='boss':
        raise PayrollError(403,'核算草稿及提成设置仅老板可访问')


def digest(value):
    return hashlib.sha256(json.dumps(value,sort_keys=True,ensure_ascii=False).encode()).hexdigest()


def percent(value):
    try:
        number=Decimal(str(value))
        if not number.is_finite() or not 0<=number<=100 or number!=number.quantize(Decimal('.01')):
            raise InvalidOperation()
        return int(number*100)
    except (InvalidOperation,ValueError,TypeError):
        raise PayrollError(400,'提成比例须为0至100之间的百分数，最多2位小数')


def deduction(value):
    cents=review.amount(value)
    if cents is None:
        raise PayrollError(400,'请明确填写当班投流扣项；无扣项时填写0')
    return cents


def input_doc(row):
    return {'ratePercent':row['rate_bp']/100,'adAmount':row['ad_cents']/100,'version':row['version']} if row else None


def event(db,user,kind,key,reason,before,after):
    db.execute('INSERT INTO payroll_events(kind,target_id,actor_id,reason,before_json,after_json,created_at) VALUES (?,?,?,?,?,?,?)',
               (kind,key,user['id'],reason,json.dumps(before,ensure_ascii=False),json.dumps(after,ensure_ascii=False),int(time.time())))


def events(db,kind,key):
    return [{'actorName':r['name'],'reason':r['reason'],'createdAt':r['created_at'],'before':json.loads(r['before_json']),'after':json.loads(r['after_json'])}
            for r in db.execute('''SELECT e.*,u.name FROM payroll_events e JOIN users u ON u.id=e.actor_id
                                   WHERE kind=? AND target_id=? ORDER BY e.id DESC''',(kind,key))]


def settings(db,user):
    boss(user)
    employees=[]
    for person in db.execute("SELECT id,name,status FROM users WHERE role='employee' ORDER BY name,id"):
        row=db.execute('SELECT * FROM payroll_rates WHERE employee_id=?',(person['id'],)).fetchone()
        employees.append({**dict(person),'ratePercent':None if row is None else row['rate_bp']/100,
                          'version':row['version'] if row else 0,'history':events(db,'rate',person['id'])})
    defaults=[]
    for slot,(label,_,__) in scheduling.SLOTS.items():
        row=db.execute('SELECT * FROM payroll_defaults WHERE slot=?',(slot,)).fetchone()
        defaults.append({'slot':slot,'name':label,'adAmount':None if row is None else row['ad_cents']/100,
                         'version':row['version'] if row else 0,'history':events(db,'default',slot)})
    return {'employees':employees,'defaults':defaults,'formula':FORMULA,'rounding':'最终结果四舍五入到分','negativePolicy':'保留负数'}


def source(db,user,shift_id):
    boss(user)
    raw=proofs.access(db,user,shift_id)
    shift=scheduling.snapshot(db,raw)
    issues=[]
    if raw['status']!='active':
        issues.append('班次已取消')
    shops=[]
    for shop_id in shift['shopIds']:
        row=db.execute('SELECT * FROM review_shops WHERE shift_id=? AND shop_id=?',(shift_id,shop_id)).fetchone()
        materials=[dict(p) for p in db.execute('SELECT * FROM proofs WHERE shift_id=? AND shop_id=? ORDER BY phase,id',(shift_id,shop_id))]
        current={p['phase']:p['version'] for p in materials}
        checked=row and row['status']=='checked' and json.loads(row['proof_versions_json'])==current and set(current)=={'start','end'}
        if not checked or row['start_cents'] is None or row['end_cents'] is None:
            issues.append(shift['shopNames'][shift['shopIds'].index(shop_id)]+'上下班数字尚未核对')
        shops.append({'shopId':shop_id,'shopName':shift['shopNames'][shift['shopIds'].index(shop_id)],
                      'startCents':row['start_cents'] if row else None,'endCents':row['end_cents'] if row else None,
                      'reviewVersion':row['version'] if row else 0,'checked':bool(checked),
                      'proofs':[proofs.document(p) for p in materials]})
    entries=[]
    for row in db.execute('SELECT * FROM business_entries WHERE target_shift_id=? ORDER BY id',(shift_id,)):
        if row['shop_id'] not in shift['shopIds']:
            issues.append('存在归属店铺与排班不一致的业务')
        if row['checked_status']!='confirmed':
            issues.append('有业务金额或归属尚未核对')
        entries.append({**business.snapshot(db,row),'amountCents':row['amount_cents']})
    data={'shift':shift,'shops':shops,'entries':entries}
    # 姓名变更不会改动计算依据；原姓名仍保留在每次快照中。
    relevant={'shift':{k:shift[k] for k in ('id','employeeId','date','slot','shopIds','status')},
              'shops':[{k:s[k] for k in ('shopId','startCents','endCents','reviewVersion','checked')}|{'proofs':[(p['id'],p['version']) for p in s['proofs']]} for s in shops],
              'entries':[{k:e[k] for k in ('id','version','type','amountCents','sourceShiftId','targetShiftId','shopId','checkedStatus')} for e in entries]}
    return data,digest(relevant),list(dict.fromkeys(issues))


def calculate(data,inputs):
    difference=sum(s['endCents']-s['startCents'] for s in data['shops'])
    totals={kind:0 for kind in SIGNS}
    for e in data['entries']:
        totals[e['type']]+=e['amountCents']
    base=difference+sum(SIGNS[k]*v for k,v in totals.items())
    raw=Decimal(base)*Decimal(inputs['rate_bp'])/Decimal(10000)-Decimal(inputs['ad_cents'])
    final=int(raw.quantize(Decimal('1'),rounding=ROUND_HALF_UP))
    return {'differenceCents':difference,'totalsCents':totals,'baseCents':base,'rateBp':inputs['rate_bp'],
            'adCents':inputs['ad_cents'],'unroundedCents':str(raw),'amountCents':final,
            'formulaId':FORMULA_ID,'formula':FORMULA,'rounding':'ROUND_HALF_UP_FINAL_CENT','negativePolicy':'keep'}


def snapshot_doc(db,row):
    return {'id':row['id'],'revision':row['revision'],'amount':row['amount_cents']/100,'createdAt':row['created_at'],
            'actorName':db.execute('SELECT name FROM users WHERE id=?',(row['actor_id'],)).fetchone()['name'],
            'reason':row['reason'],'sourceHash':row['source_hash'],'inputVersion':row['input_version'],
            'snapshot':json.loads(row['snapshot_json'])}


def unit(db,user,shift_id):
    data,fingerprint,issues=source(db,user,shift_id)
    inputs=db.execute('SELECT * FROM payroll_inputs WHERE shift_id=?',(shift_id,)).fetchone()
    rate=db.execute('SELECT * FROM payroll_rates WHERE employee_id=?',(data['shift']['employeeId'],)).fetchone()
    default=db.execute('SELECT * FROM payroll_defaults WHERE slot=?',(data['shift']['slot'],)).fetchone()
    proposals=input_doc(inputs) or {'ratePercent':rate['rate_bp']/100 if rate else None,'adAmount':default['ad_cents']/100 if default else None,'version':0}
    booking=db.execute('SELECT shop_id FROM payroll_booking WHERE shift_id=?',(shift_id,)).fetchone()
    ids=data['shift']['shopIds']
    proposals['bookingShopId']=booking['shop_id'] if booking and booking['shop_id'] in ids else ids[0] if len(ids)==1 else None
    if len(ids)>1 and not proposals['bookingShopId']:issues.append('请明确选择本班工资记账店铺')
    if booking:fingerprint=digest({'sourceHash':fingerprint,'bookingShopId':booking['shop_id']})
    if not inputs:
        issues.append('请先保存本班提成比例和投流扣项')
    history=[snapshot_doc(db,r) for r in db.execute('SELECT * FROM payroll_snapshots WHERE shift_id=? ORDER BY revision DESC',(shift_id,))]
    latest=history[0] if history else None
    stale=bool(latest and (latest['sourceHash']!=fingerprint or not inputs or latest['inputVersion']!=inputs['version'] or (len(ids)>1 and not proposals['bookingShopId'])))
    return {'source':data,'sourceHash':fingerprint,'inputs':proposals,'inputsSaved':bool(inputs),'inputHistory':events(db,'unit',shift_id),
            'issues':issues,'calculation':calculate(data,inputs) if not issues else None,
            'history':history,'latestRevision':latest['revision'] if latest else 0,'stale':stale}


def overview(db,user,selected_date):
    boss(user)
    rows=[]
    for shift in scheduling.list_rows(db,user,selected_date):
        detail=unit(db,user,shift['id'])
        latest=detail['history'][0] if detail['history'] else None
        rows.append({'shift':shift,'issues':detail['issues'],'latest':latest,'stale':detail['stale']})
    return {'date':selected_date,'rows':rows,'draftTotal':sum(r['latest']['snapshot']['calculation']['amountCents'] for r in rows if r['latest'])/100}


def monthly(db,user,month):
    """Boss-only monthly ranking; one latest snapshot per merged shift."""
    boss(user)
    from settlement import month_range
    start,end=month_range(month)
    employees={r['id']:{'employeeId':r['id'],'name':r['name'],'status':r['status'],
                           'shiftCount':0,'draftCount':0,'missingCount':0,'staleCount':0,'amountCents':0,'units':[]}
               for r in db.execute("SELECT id,name,status FROM users WHERE role='employee' AND status IN ('approved','disabled')")}
    for shift in db.execute('''SELECT s.* FROM schedules s WHERE date>=? AND date<?
                              AND (status='active' OR EXISTS(SELECT 1 FROM payroll_snapshots p WHERE p.shift_id=s.id))''',(start,end)):
        current=unit(db,user,shift['id'])
        employee=employees.get(shift['employee_id'])
        if employee is None:
            row=db.execute('SELECT name,status FROM users WHERE id=?',(shift['employee_id'],)).fetchone()
            employee={'employeeId':shift['employee_id'],'name':row['name'],'status':row['status'],
                      'shiftCount':0,'draftCount':0,'missingCount':0,'staleCount':0,'amountCents':0,'units':[]}
            employees[shift['employee_id']]=employee
        employee['shiftCount']+=1
        latest=current['history'][0] if current['history'] else None
        employee['units'].append({'shiftId':shift['id'],'date':shift['date'],'slot':shift['slot'],
                                  'shopNames':[s['shopName'] for s in current['source']['shops']],
                                  'amountCents':latest['snapshot']['calculation']['amountCents'] if latest else None,
                                  'revision':latest['revision'] if latest else None,
                                  'stale':bool(latest and (current['stale'] or current['issues'])),
                                  'issues':current['issues']})
        if latest:
            employee['draftCount']+=1
            employee['amountCents']+=latest['snapshot']['calculation']['amountCents']
            if current['stale'] or current['issues']:
                employee['staleCount']+=1
        else:
            employee['missingCount']+=1
    for employee in employees.values():
        employee['units'].sort(key=lambda unit:(unit['date'],unit['slot'],unit['shiftId']))
    rows=sorted(employees.values(),key=lambda r:(r['draftCount']==0,-r['amountCents'],r['name'],r['employeeId']))
    return {'month':month,'rows':rows,'totalCents':sum(r['amountCents'] for r in rows),
            'missingCount':sum(r['missingCount'] for r in rows),'staleCount':sum(r['staleCount'] for r in rows)}


def begin(db,user,body):
    boss(user)
    db.execute('BEGIN IMMEDIATE')
    request_id=body.get('requestId')
    if not isinstance(request_id,str) or not 16<=len(request_id)<=100:
        raise PayrollError(400,'提交标识无效')
    hashed=digest(body)
    prior=db.execute('SELECT * FROM payroll_requests WHERE request_id=?',(request_id,)).fetchone()
    if prior:
        if prior['actor_id']!=user['id'] or prior['payload_hash']!=hashed:
            raise PayrollError(409,'重复请求的内容不一致')
        return request_id,hashed,json.loads(prior['response_json'])
    if not isinstance(body.get('reason'),str) or not 1<=len(body['reason'].strip())<=500:
        raise PayrollError(400,'请填写保存或核算原因（1至500字）')
    return request_id,hashed,None


def finish(db,user,request_id,hashed,result=None):
    result=result or {'ok':True}
    db.execute('INSERT INTO payroll_requests VALUES (?,?,?,?)',(request_id,user['id'],hashed,json.dumps(result)))
    return result


def version_matches(body,old):
    if type(body.get('version')) is not int or body['version']!=(old['version'] if old else 0):
        raise PayrollError(409,'设置已变化，请重新加载后填写')


def save_setting(db,user,body):
    request_id,hashed,replay=begin(db,user,body)
    if replay:return replay
    kind=body.get('kind')
    key=body.get('targetId')
    now=int(time.time())
    if kind=='rate':
        employee=db.execute("SELECT * FROM users WHERE id=? AND role='employee'",(key,)).fetchone()
        if not employee:
            raise PayrollError(400,'请选择有效员工')
        old=db.execute('SELECT * FROM payroll_rates WHERE employee_id=?',(key,)).fetchone()
        version_matches(body,old)
        rate=percent(body.get('ratePercent'))
        after={'ratePercent':rate/100,'version':(old['version'] if old else 0)+1}
        before={'ratePercent':old['rate_bp']/100,'version':old['version']} if old else None
        db.execute('INSERT INTO payroll_rates VALUES (?,?,?,?) ON CONFLICT(employee_id) DO UPDATE SET rate_bp=excluded.rate_bp,version=excluded.version,updated_at=excluded.updated_at',
                   (key,rate,after['version'],now))
    elif kind=='default':
        if key not in scheduling.SLOTS:
            raise PayrollError(400,'请选择有效班次')
        old=db.execute('SELECT * FROM payroll_defaults WHERE slot=?',(key,)).fetchone()
        version_matches(body,old)
        cents=deduction(body.get('adAmount'))
        after={'adAmount':cents/100,'version':(old['version'] if old else 0)+1}
        before={'adAmount':old['ad_cents']/100,'version':old['version']} if old else None
        db.execute('INSERT INTO payroll_defaults VALUES (?,?,?,?) ON CONFLICT(slot) DO UPDATE SET ad_cents=excluded.ad_cents,version=excluded.version,updated_at=excluded.updated_at',
                   (key,cents,after['version'],now))
    else:
        raise PayrollError(400,'设置类型无效')
    event(db,user,kind,key,body['reason'].strip(),before,after)
    return finish(db,user,request_id,hashed)


def save_inputs(db,user,body):
    request_id,hashed,replay=begin(db,user,body)
    if replay:return replay
    shift=proofs.access(db,user,body.get('shiftId'))
    if shift['status']!='active':
        raise PayrollError(409,'已取消班次不能设置核算参数')
    old=db.execute('SELECT * FROM payroll_inputs WHERE shift_id=?',(shift['id'],)).fetchone()
    version_matches(body,old)
    rate,ad=percent(body.get('ratePercent')),deduction(body.get('adAmount'))
    ids=json.loads(shift['shop_ids_json'])
    booking=body.get('bookingShopId') or (ids[0] if len(ids)==1 else None)
    if not isinstance(booking,str) or booking not in ids:raise PayrollError(400,'请选择本班负责店铺中的工资记账店铺')
    version=(old['version'] if old else 0)+1
    db.execute('INSERT INTO payroll_inputs VALUES (?,?,?,?,?,?) ON CONFLICT(shift_id) DO UPDATE SET rate_bp=excluded.rate_bp,ad_cents=excluded.ad_cents,version=excluded.version,actor_id=excluded.actor_id,updated_at=excluded.updated_at',
               (shift['id'],rate,ad,version,user['id'],int(time.time())))
    db.execute('UPDATE schedules SET work_started=1,version=version+1 WHERE id=? AND work_started=0',(shift['id'],))
    previous_booking=db.execute('SELECT shop_id FROM payroll_booking WHERE shift_id=?',(shift['id'],)).fetchone()
    db.execute('INSERT INTO payroll_booking VALUES (?,?) ON CONFLICT(shift_id) DO UPDATE SET shop_id=excluded.shop_id',(shift['id'],booking))
    after=input_doc(db.execute('SELECT * FROM payroll_inputs WHERE shift_id=?',(shift['id'],)).fetchone())
    after['bookingShopId']=booking
    before=input_doc(old)
    if before:before['bookingShopId']=previous_booking['shop_id'] if previous_booking else None
    event(db,user,'unit',shift['id'],body['reason'].strip(),before,after)
    return finish(db,user,request_id,hashed)


def generate(db,user,body):
    request_id,hashed,replay=begin(db,user,body)
    if replay:return replay
    current=unit(db,user,body.get('shiftId'))
    if current['issues']:
        raise PayrollError(409,'；'.join(current['issues']))
    if body.get('sourceHash')!=current['sourceHash'] or type(body.get('inputVersion')) is not int or body['inputVersion']!=current['inputs']['version'] or type(body.get('latestRevision')) is not int or body['latestRevision']!=current['latestRevision']:
        raise PayrollError(409,'核对资料、参数或草稿版本已变化，请重新加载确认')
    if current['latestRevision'] and not current['stale']:
        raise PayrollError(409,'已有相同依据的核算草稿，无需重复生成')
    revision=current['latestRevision']+1
    shift=current['source']['shift']
    calc=current['calculation']
    frozen={'source':current['source'],'calculation':calc,'inputs':current['inputs'],'status':'draft'}
    db.execute('INSERT INTO payroll_snapshots(shift_id,employee_id,date,slot,revision,source_hash,input_version,amount_cents,snapshot_json,actor_id,reason,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
               (shift['id'],shift['employeeId'],shift['date'],shift['slot'],revision,current['sourceHash'],current['inputs']['version'],calc['amountCents'],json.dumps(frozen,ensure_ascii=False),user['id'],body['reason'].strip(),int(time.time())))
    return finish(db,user,request_id,hashed,{'ok':True,'revision':revision,'amount':calc['amountCents']/100})
