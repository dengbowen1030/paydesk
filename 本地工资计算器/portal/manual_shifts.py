"""Versioned owner-entered handover records. Imported originals stay immutable."""
from decimal import Decimal, InvalidOperation
import json
import secrets
import time
import history
import history_roster
import payroll
import scheduling

SUM_KEYS=('refund','transfer','commission','deposit','cost','afterSales')


def initialize(db):
    db.executescript('''
      CREATE TABLE IF NOT EXISTS manual_shift_entries (
        id TEXT PRIMARY KEY,import_digest TEXT NOT NULL REFERENCES history_imports(digest),source_ordinal INTEGER,
        document_json TEXT NOT NULL,amount_cents INTEGER NOT NULL,calculation_json TEXT NOT NULL,
        version INTEGER NOT NULL,updated_at INTEGER NOT NULL,UNIQUE(import_digest,source_ordinal));
      CREATE TABLE IF NOT EXISTS manual_shift_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,entry_id TEXT NOT NULL REFERENCES manual_shift_entries(id),
        actor_id TEXT NOT NULL REFERENCES users(id),reason TEXT NOT NULL,before_json TEXT,after_json TEXT NOT NULL,created_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS manual_shift_requests (
        request_id TEXT PRIMARY KEY,actor_id TEXT NOT NULL,digest TEXT NOT NULL,result_json TEXT NOT NULL);
    ''')


def options(db,user,digest):
    data=history.source(db,user,digest)
    people=[]
    for r in db.execute('''SELECT m.legacy_employee_id,u.name FROM history_employee_accounts m JOIN users u ON u.id=m.user_id WHERE m.import_digest=?''',(digest,)):
        old=next(e for e in data['employees'] if e['id']==r['legacy_employee_id'])
        people.append({'id':r['legacy_employee_id'],'name':r['name'],'rate':old.get('rate') if old.get('rate') is not None else data.get('settings',{}).get('defaultRate',70)})
    links={r['shop_id']:r['legacy_shop_id'] for r in db.execute('SELECT * FROM history_shop_links WHERE import_digest=?',(digest,))}
    return data,people,[{'id':s['id'],'name':s['name']} for s in data.get('shops',[])],links


def editor(db,user,params):
    payroll.boss(user)
    value=lambda key,default='':params.get(key,[default])[0]
    roster_id=value('rosterId');source_ordinal=None;entry=None
    if roster_id:
        roster=db.execute('SELECT * FROM history_roster WHERE id=?',(roster_id,)).fetchone()
        if not roster:raise payroll.PayrollError(404,'该班次已变化，请刷新周表')
        digest=roster['import_digest']
    else:
        imported=db.execute('SELECT digest FROM history_imports ORDER BY created_at DESC,digest LIMIT 1').fetchone()
        digest=value('digest') or (imported['digest'] if imported else '')
    data,people,shops,links=options(db,user,digest)
    if not people:raise payroll.PayrollError(409,'请先从历史账册建立员工账号')
    if not shops:raise payroll.PayrollError(409,'历史账册没有店铺，请先核对店铺资料')
    shop=links.get(value('shopId'),value('shopId'))
    if roster_id:
        matches=[r for r in history.effective_rows(db,digest) if r['kind']=='shifts' and
                 r['employee_id']==roster['legacy_employee_id'] and r['date']==roster['date'] and
                 json.loads(r['source_json']).get('shiftType')==scheduling.SLOTS[roster['slot']][0] and r['shop_id']==shop]
        if len(matches)!=1:raise payroll.PayrollError(409,'本格含多条原记录，请在历史明细中核实后再录入')
        effective=matches[0];document=json.loads(effective['source_json'])
        source_ordinal=effective.get('originalOrdinal',effective['ordinal']) if not effective.get('manualNew') else None
        if effective.get('manualId'):entry=db.execute('SELECT * FROM manual_shift_entries WHERE id=?',(effective['manualId'],)).fetchone()
    else:
        slot=value('slot','morning')
        if slot not in scheduling.SLOTS:raise payroll.PayrollError(400,'班次无效')
        day=scheduling.valid_date(value('date',scheduling.today_beijing()))
        document={'date':day,'empId':people[0]['id'],'shopId':shop if shop in {s['id'] for s in shops} else shops[0]['id'],
                  'shiftType':scheduling.SLOTS[slot][0],'adSpend':next((s.get('adSpend',0) for s in data.get('settings',{}).get('shiftTypes',[]) if s.get('name')==scheduling.SLOTS[slot][0]),0),
                  'modules':{'commute':{'start':[0,0],'end':[0,0]},**{k:[0,0] for k in SUM_KEYS}},'checkedModules':{k:[False,False] for k in SUM_KEYS}}
    revisions=[]
    if entry:
        revisions=[{'reason':r['reason'],'createdAt':r['created_at']} for r in db.execute('SELECT reason,created_at FROM manual_shift_events WHERE entry_id=? ORDER BY id DESC',(entry['id'],))]
    return {'digest':digest,'entryId':entry['id'] if entry else '', 'sourceOrdinal':source_ordinal,
            'version':entry['version'] if entry else 0,'document':document,'employees':people,'shops':shops,
            'slots':[{'id':k,'name':v[0]} for k,v in scheduling.SLOTS.items()],'revisions':revisions}


def amounts(values,maximum):
    if not isinstance(values,list) or not 1<=len(values)<=maximum:raise payroll.PayrollError(400,'金额格子数量无效')
    result=[]
    for value in values:
        try:
            if isinstance(value,bool) or not isinstance(value,(str,int,float)):raise ValueError()
            n=Decimal(str(value))
            if not n.is_finite() or abs(n)>Decimal('999999999.99') or n!=n.quantize(Decimal('.01')):raise ValueError()
            result.append(float(n))
        except (ValueError,InvalidOperation):raise payroll.PayrollError(400,'金额须在允许范围内，最多两位小数')
    return result


def save(db,user,body):
    payroll.boss(user)
    request_id=body.get('requestId')
    if not isinstance(request_id,str) or not 16<=len(request_id)<=100:raise payroll.PayrollError(400,'提交标识无效')
    import hashlib
    signature=hashlib.sha256(json.dumps(body,sort_keys=True,ensure_ascii=False).encode()).hexdigest()
    previous=db.execute('SELECT * FROM manual_shift_requests WHERE request_id=?',(request_id,)).fetchone()
    if previous:
        if previous['actor_id']!=user['id'] or previous['digest']!=signature:raise payroll.PayrollError(409,'提交标识已被使用')
        return json.loads(previous['result_json'])
    data,people,shops,_=options(db,user,body.get('digest'))
    old=None;entry=None;ordinal=body.get('sourceOrdinal');identifier=body.get('entryId')
    if identifier:
        entry=db.execute('SELECT * FROM manual_shift_entries WHERE id=? AND import_digest=?',(identifier,body.get('digest'))).fetchone()
        if not entry:raise payroll.PayrollError(404,'手工记录不存在')
        ordinal=entry['source_ordinal'];old=json.loads(entry['document_json'])
    elif ordinal is not None:
        if type(ordinal) is not int or not 0<=ordinal<len(data['shifts']):raise payroll.PayrollError(400,'原记录编号无效')
        entry=db.execute('SELECT * FROM manual_shift_entries WHERE import_digest=? AND source_ordinal=?',(body['digest'],ordinal)).fetchone()
        old=data['shifts'][ordinal]
    if type(body.get('version')) is not int or body['version']!=(entry['version'] if entry else 0):raise payroll.PayrollError(409,'记录已被修改，请关闭后重新打开')
    raw=body.get('document')
    if not isinstance(raw,dict):raise payroll.PayrollError(400,'记录格式无效')
    emp=raw.get('empId');shop=raw.get('shopId');slot=raw.get('shiftType')
    if not isinstance(emp,str) or not isinstance(shop,str) or emp not in {p['id'] for p in people} or shop not in {s['id'] for s in shops}:raise payroll.PayrollError(400,'请选择对应员工与店铺')
    day=scheduling.valid_date(raw.get('date'))
    if not isinstance(slot,str) or slot not in {s[0] for s in scheduling.SLOTS.values()} or (day=='9999-12-31' and slot=='凌晨班'):raise payroll.PayrollError(400,'班次或跨日日期无效')
    modules=raw.get('modules',{})
    if not isinstance(modules,dict) or not isinstance(modules.get('commute'),dict):raise payroll.PayrollError(400,'上下班模块格式无效')
    commute=modules['commute']
    values={'commute':{k:amounts(commute.get(k),5) for k in ('start','end')},**{k:amounts(modules.get(k),50) for k in SUM_KEYS}}
    checked=raw.get('checkedModules',{});flags={}
    if not isinstance(checked,dict):raise payroll.PayrollError(400,'核对标记格式无效')
    for k in SUM_KEYS:
        flags[k]=checked.get(k)
        if not isinstance(flags[k],list) or len(flags[k])!=len(values[k]) or any(type(v) is not bool for v in flags[k]):raise payroll.PayrollError(400,'核对标记与金额格子不一致')
    doc={**(old or {}),'empId':emp,'shopId':shop,'date':day,'shiftType':slot,'adSpend':amounts([raw.get('adSpend')],1)[0],
         'modules':values,'checkedModules':flags}
    if doc['adSpend']<0:raise payroll.PayrollError(400,'投流扣项不能为负数')
    if not old or old.get('empId')!=emp:doc.pop('rateSnapshot',None)
    for other in history.effective_rows(db,body['digest']):
        if other['kind']!='shifts':continue
        if entry and other.get('manualId')==entry['id']:continue
        if ordinal is not None and not other.get('manualNew') and other.get('originalOrdinal',other['ordinal'])==ordinal:continue
        existing=json.loads(other['source_json'])
        if (existing.get('empId'),existing.get('shopId'),existing.get('date'),existing.get('shiftType'))==(emp,shop,day,slot):
            raise payroll.PayrollError(409,'该员工在本店同日同班已有记录，请点击原记录编辑，避免重复计薪')
    try:amount,calculation=history.shift_calculation(data,doc)
    except (ValueError,TypeError,AttributeError,KeyError,OverflowError):raise payroll.PayrollError(400,'原公式无法安全计算，请先核对公式及提成')
    reason=body.get('reason','手动录入交接班记录')
    if not isinstance(reason,str) or not 1<=len(reason.strip())<=500:raise payroll.PayrollError(400,'修改说明须为1至500字')
    now=int(time.time());entry_id=entry['id'] if entry else 'manual_'+secrets.token_hex(8)
    if not doc.get('id'):doc['id']=entry_id
    encoded=json.dumps(doc,ensure_ascii=False);version=(entry['version'] if entry else 0)+1
    if entry:
        db.execute('UPDATE manual_shift_entries SET document_json=?,amount_cents=?,calculation_json=?,version=?,updated_at=? WHERE id=?',
                   (encoded,amount,json.dumps(calculation,ensure_ascii=False),version,now,entry_id))
    else:
        db.execute('INSERT INTO manual_shift_entries VALUES (?,?,?,?,?,?,?,?)',(entry_id,body['digest'],ordinal,encoded,amount,json.dumps(calculation,ensure_ascii=False),version,now))
    before=entry['document_json'] if entry else json.dumps(old,ensure_ascii=False) if old else None
    db.execute('INSERT INTO manual_shift_events(entry_id,actor_id,reason,before_json,after_json,created_at) VALUES (?,?,?,?,?,?)',
               (entry_id,user['id'],reason.strip(),before,encoded,now))
    history_roster.import_roster(db,user,body['digest'])
    result={'ok':True,'entryId':entry_id,'version':version,'date':day,'amountCents':amount}
    db.execute('INSERT INTO manual_shift_requests VALUES (?,?,?,?)',(request_id,user['id'],signature,json.dumps(result)))
    return result
