"""Immutable historical ledgers. Imported source identities never create login accounts."""
import argparse
from collections import Counter, defaultdict
from contextlib import closing
from datetime import date
import hashlib
import json
import math
from pathlib import Path
import re
import time
import legacy
import payroll
import scheduling

KINDS=('shops','employees','shifts','adjustments','daily','expenses','settlements','cashRecords','formulas')
DEFAULT_FORMULA='ROUND((上下班-退款+转账+佣金-存款-成本-售后)*提成比例-投流费,2)'


def initialize(db):
    db.executescript('''
      CREATE TABLE IF NOT EXISTS history_imports (
        digest TEXT PRIMARY KEY REFERENCES legacy_archives(digest), actor_id TEXT NOT NULL REFERENCES users(id),
        created_at INTEGER NOT NULL, counts_json TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS history_records (
        import_digest TEXT NOT NULL REFERENCES history_imports(digest),kind TEXT NOT NULL,ordinal INTEGER NOT NULL,
        legacy_id TEXT,date TEXT,employee_id TEXT,shop_id TEXT,source_json TEXT NOT NULL,
        calculated_cents INTEGER,calculation_json TEXT,
        PRIMARY KEY(import_digest,kind,ordinal));
      CREATE INDEX IF NOT EXISTS history_by_date ON history_records(import_digest,date,kind);
    ''')


def numeric(value):
    if value is None or value=='':return 0.0
    if isinstance(value,bool) or not isinstance(value,(int,float,str)):raise ValueError('金额格式无效')
    n=float(value)
    if not math.isfinite(n) or abs(n)>1e10:raise ValueError('金额超出历史核对范围')
    return n


def rounded(n):
    # Match the original JavaScript Math.round, including negative half cents.
    return math.floor((n+2.220446049250313e-16)*100+0.5)/100


def cents(n):return int(round(rounded(n)*100))


def summed(values):
    if not isinstance(values,list):values=[values]
    return rounded(sum(numeric(v) for v in values))


def shift_calculation(data,row):
    settings=data.get('settings',{})
    employees={e.get('id'):e for e in data.get('employees',[])}
    employee=employees.get(row.get('empId'),{})
    rate=row.get('rateSnapshot')
    inferred=rate is None
    if inferred:
        rate=employee.get('rate')
        if rate is None or rate=='':
            rate=settings.get('shopSettings',{}).get(row.get('shopId'),{}).get('defaultRate',settings.get('defaultRate',70))
    rate=numeric(rate)
    if not 0<=rate<=100:raise ValueError('提成比例无效')
    formulas=data.get('formulas',[])
    formula=next((f for f in formulas if f.get('id')==row.get('formulaId')),None)
    if formula is None:formula=next((f for f in formulas if f.get('id')==settings.get('defaultFormulaId')),formulas[0] if formulas else {})
    expr=formula.get('expr',DEFAULT_FORMULA)
    if not isinstance(expr,str) or re.sub(r'\s+','',expr)!=DEFAULT_FORMULA:
        raise ValueError('自定义公式仅保留原文，未自动执行')
    modules=row.get('modules')
    if modules is None:
        modules={'commute':{'start':row.get('startData',0),'end':row.get('endData',0)},
                 **{k:row.get(old,0) for k,old in [('refund','refunds'),('transfer','transfers'),
                    ('commission','depositUsed'),('deposit','depositNew'),('cost','cost'),('afterSales','afterSales')]}}
    commute=modules.get('commute',{})
    values={k:summed(modules.get(k,[])) for k in ('refund','transfer','commission','deposit','cost','afterSales')}
    values['commute']=rounded(summed(commute.get('end',[]))-summed(commute.get('start',[])))
    ad=numeric(row.get('adSpend',0))
    base=values['commute']-values['refund']+values['transfer']+values['commission']-values['deposit']-values['cost']-values['afterSales']
    amount=rounded(rounded(base*(rate/100)-ad))
    return cents(amount),{'rate':rate,'inferredRate':inferred,'values':values,'adSpend':ad,
                          'formula':expr,'paymentStatus':'unknown'}


def import_data(db,user,body):
    payroll.boss(user)
    data=body.get('data');legacy.preview(db,user,data)
    # Do all calculation and validation before opening the atomic write transaction.
    if not isinstance(data.get('settings',{}),dict):raise payroll.PayrollError(400,'旧版settings格式无效')
    for kind in KINDS:
        if not isinstance(data.get(kind,[]),list) or any(not isinstance(r,dict) for r in data.get(kind,[])):
            raise payroll.PayrollError(400,kind+'须为记录列表')
    try:raw=json.dumps(data,ensure_ascii=False,sort_keys=True,separators=(',',':'),allow_nan=False)
    except (ValueError,TypeError,RecursionError):raise payroll.PayrollError(400,'历史备份包含无效数值或结构')
    if len(raw.encode('utf-8'))>4*1024*1024:raise payroll.PayrollError(413,'历史备份最多4MB')
    digest=hashlib.sha256(raw.encode('utf-8')).hexdigest()
    if db.execute('SELECT 1 FROM history_imports WHERE digest=?',(digest,)).fetchone():
        return {'ok':True,'digest':digest,'duplicate':True}
    name=body.get('name')
    if not isinstance(name,str) or not 1<=len(name.strip())<=200:raise payroll.PayrollError(400,'备份名称须为1至200字')
    prepared=[];counts={};uncomputed=0
    for kind in KINDS:
        rows=data.get(kind,[]);counts[kind]=len(rows)
        for index,row in enumerate(rows):
            calculated=None;calculation=None
            if kind=='shifts':
                try:calculated,calculation=shift_calculation(data,row)
                except (ValueError,TypeError,KeyError,AttributeError,OverflowError):
                    calculation={'issue':'该班次公式或金额无法安全测算，请查看原始记录','paymentStatus':'unknown'};uncomputed+=1
            day=row.get('date')
            try:
                if not isinstance(day,str) or date.fromisoformat(day).isoformat()!=day:day=None
            except ValueError:day=None
            prepared.append((digest,kind,index,str(row.get('id','')),day,
                             str(row.get('empId','')),str(row.get('shopId','')),json.dumps(row,ensure_ascii=False),
                             calculated,json.dumps(calculation,ensure_ascii=False) if calculation else None))
    counts['uncomputedShifts']=uncomputed
    report=legacy.preview(db,user,data);now=int(time.time())
    db.execute('BEGIN IMMEDIATE')
    # Another importer may have completed during preparation.
    if db.execute('SELECT 1 FROM history_imports WHERE digest=?',(digest,)).fetchone():
        db.rollback();return {'ok':True,'digest':digest,'duplicate':True}
    db.execute('INSERT OR IGNORE INTO legacy_archives VALUES (?,?,?,?,?,?)',
               (digest,name.strip(),raw,json.dumps(report,ensure_ascii=False),user['id'],now))
    db.execute('INSERT INTO history_imports VALUES (?,?,?,?)',(digest,user['id'],now,json.dumps(counts)))
    db.executemany('INSERT INTO history_records VALUES (?,?,?,?,?,?,?,?,?,?)',prepared)
    db.execute('''INSERT INTO audit(actor_id,action,target_id,reason,after_json,created_at) VALUES (?,?,?,?,?,?)''',
               (user['id'],'history.import',digest,'全部导入旧版历史账册，发放状态未知',json.dumps(counts),now))
    db.commit()
    return {'ok':True,'digest':digest,'duplicate':False,'counts':counts}


def imports(db,user):
    payroll.boss(user)
    return {'imports':[{'digest':r['digest'],'name':r['name'],'createdAt':r['created_at'],
                       'counts':json.loads(r['counts_json'])} for r in db.execute('''
       SELECT i.*,a.name FROM history_imports i JOIN legacy_archives a USING(digest) ORDER BY i.created_at DESC,i.digest''')]}


def source(db,user,digest):
    payroll.boss(user)
    row=db.execute('''SELECT a.data_json FROM history_imports i JOIN legacy_archives a USING(digest) WHERE i.digest=?''',(digest,)).fetchone()
    if not row:raise payroll.PayrollError(404,'历史账册不存在')
    return json.loads(row['data_json'])


def effective_rows(db,digest):
    rows=[dict(r) for r in db.execute('SELECT * FROM history_records WHERE import_digest=? ORDER BY kind,ordinal',(digest,))]
    shifts={r['ordinal']:r for r in rows if r['kind']=='shifts'}
    next_ordinal=max(shifts,default=-1)+1
    for entry in db.execute('SELECT * FROM manual_shift_entries WHERE import_digest=? ORDER BY id',(digest,)):
        doc=json.loads(entry['document_json']);ordinal=entry['source_ordinal']
        if ordinal is not None:
            row=shifts.get(ordinal)
            if row is None:continue
            row['originalSource']=json.loads(row['source_json']);row['originalOrdinal']=ordinal
        else:
            row={'import_digest':digest,'kind':'shifts','ordinal':next_ordinal,'manualNew':True};next_ordinal+=1;rows.append(row)
        row.update({'manualId':entry['id'],'manualVersion':entry['version'],'legacy_id':doc.get('id',''),
                    'date':doc['date'],'employee_id':doc['empId'],'shop_id':doc['shopId'],
                    'source_json':entry['document_json'],'calculated_cents':entry['amount_cents'],'calculation_json':entry['calculation_json']})
    return rows


def records(db,user,digest,kind,month='',employee='',shop='all',page=1):
    source(db,user,digest)
    if kind not in KINDS:raise payroll.PayrollError(400,'历史类别无效')
    try:page=int(page)
    except (ValueError,TypeError):raise payroll.PayrollError(400,'页码无效')
    if not 1<=page<=100000:raise payroll.PayrollError(400,'页码无效')
    if kind=='shifts':
        rows=[r for r in effective_rows(db,digest) if r['kind']==kind and (not month or (r['date'] or '').startswith(month))
              and (not employee or r['employee_id']==employee) and (shop=='all' or r['shop_id']==shop)]
        rows.sort(key=lambda r:(r['date'] or '',r['ordinal']))
        return {'total':len(rows),'page':page,'pageSize':50,'rows':[{'ordinal':r['ordinal'],'date':r['date'],
            'source':json.loads(r['source_json']),'calculatedCents':r['calculated_cents'],
            'calculation':json.loads(r['calculation_json']) if r['calculation_json'] else None,
            'manualVersion':r.get('manualVersion'),'originalSource':r.get('originalSource')} for r in rows[(page-1)*50:page*50]]}
    where='import_digest=? AND kind=?';args=[digest,kind]
    if month:where+=' AND substr(date,1,7)=?';args.append(month)
    if employee:where+=' AND employee_id=?';args.append(employee)
    if shop!='all':where+=' AND shop_id=?';args.append(shop)
    total=db.execute('SELECT count(*) FROM history_records WHERE '+where,args).fetchone()[0]
    rows=db.execute('SELECT * FROM history_records WHERE '+where+' ORDER BY date,ordinal LIMIT 50 OFFSET ?',args+[(page-1)*50])
    return {'total':total,'page':page,'pageSize':50,'rows':[{'ordinal':r['ordinal'],'date':r['date'],
            'source':json.loads(r['source_json']),'calculatedCents':r['calculated_cents'],
            'calculation':json.loads(r['calculation_json']) if r['calculation_json'] else None} for r in rows]}


def report(db,user,digest,month='',year='',shop='all'):
    data=source(db,user,digest)
    shops={s['id']:s for s in data.get('shops',[]) if isinstance(s.get('id'),str)}
    if shop!='all' and shop not in shops:raise payroll.PayrollError(400,'历史店铺不存在')
    if month and not re.fullmatch(r'\d{4}-(0[1-9]|1[0-2])',month):raise payroll.PayrollError(400,'月份无效')
    if year and not re.fullmatch(r'\d{4}',year):raise payroll.PayrollError(400,'年份无效')
    stored=effective_rows(db,digest)
    months=sorted({r['date'][:7] for r in stored if r['date']})
    if not month:month=months[-1] if months else scheduling.today_beijing()[:7]
    if not year:year=month[:4]
    people={e['id']:e for e in data.get('employees',[]) if isinstance(e.get('id'),str)}
    wages={};month_wages=defaultdict(int);day_wages=defaultdict(int);unknown=defaultdict(int)
    for r in stored:
        if not r['date'] or (shop!='all' and r['shop_id']!=shop):continue
        day=r['date'];ym=day[:7];emp=r['employee_id']
        if r['kind'] not in ('shifts','adjustments'):continue
        key=(ym,emp)
        item=wages.setdefault(key,{'employeeId':emp,'name':people.get(emp,{}).get('name') or '历史员工',
              'shiftCount':0,'baseCents':0,'adjustmentCents':0,'inferredRateCount':0,'uncomputed':0,'futureCount':0})
        amount=None
        if r['kind']=='shifts':
            item['shiftCount']+=1
            if day>scheduling.today_beijing():item['futureCount']+=1
            amount=r['calculated_cents']
            calc=json.loads(r['calculation_json'] or '{}')
            item['inferredRateCount']+=int(bool(calc.get('inferredRate')))
            if amount is not None:item['baseCents']+=amount
        else:
            raw=json.loads(r['source_json'])
            try:
                if raw.get('nature') not in ('bonus','deduction'):raise ValueError()
                amount=cents(numeric(raw.get('amount')))*(1 if raw['nature']=='bonus' else -1)
                item['adjustmentCents']+=amount
            except (ValueError,TypeError,OverflowError):pass
        if amount is None:item['uncomputed']+=1;unknown[ym]+=1
        else:month_wages[ym]+=amount;day_wages[day]+=amount
    totals={}
    fields=('liushui','transfer','refund','cost','adSpend','fencheng')
    days={}
    for r in stored:
        if not r['date'] or r['kind']!='daily' or (shop!='all' and r['shop_id']!=shop):continue
        raw=json.loads(r['source_json']);day=r['date'];ym=day[:7]
        t=totals.setdefault(ym,{k:0 for k in fields}|{'otherExpense':0,'otherIncome':0,'monthFee':0,'dailyCount':0,'invalid':0})
        d=days.setdefault(day,{'date':day,**{k:0 for k in fields},'records':0,'invalid':0});d['records']+=1;t['dailyCount']+=1
        for k in fields:
            try:n=cents(numeric(raw.get(k,0)));t[k]+=n;d[k]+=n
            except (ValueError,TypeError,OverflowError):t['invalid']+=1;d['invalid']+=1
    # Months with wages, monthly fees or other income/expense remain visible without inventing daily revenue.
    fees=data.get('settings',{}).get('monthFees',{})
    fees=fees if isinstance(fees,dict) else {}
    for sid,values in fees.items():
        if shop!='all' and sid!=shop:continue
        if not isinstance(values,dict):continue
        for ym,value in values.items():
            if not isinstance(ym,str) or not re.fullmatch(r'\d{4}-(0[1-9]|1[0-2])',ym):continue
            t=totals.setdefault(ym,{k:0 for k in fields}|{'otherExpense':0,'otherIncome':0,'monthFee':0,'dailyCount':0,'invalid':0})
            try:t['monthFee']+=cents(numeric(value))
            except (ValueError,TypeError,OverflowError):t['invalid']+=1
    for r in stored:
        if r['kind']!='expenses' or not r['date'] or (shop!='all' and r['shop_id']!=shop):continue
        raw=json.loads(r['source_json']);ym=r['date'][:7]
        t=totals.setdefault(ym,{k:0 for k in fields}|{'otherExpense':0,'otherIncome':0,'monthFee':0,'dailyCount':0,'invalid':0})
        try:
            if raw.get('nature') not in ('income','expense'):raise ValueError()
            t['otherIncome' if raw['nature']=='income' else 'otherExpense']+=cents(numeric(raw.get('amount')))
        except (ValueError,TypeError,OverflowError):t['invalid']+=1
    for ym in set(month_wages)|set(unknown):
        totals.setdefault(ym,{k:0 for k in fields}|{'otherExpense':0,'otherIncome':0,'monthFee':0,'dailyCount':0,'invalid':0})
    monthly=[]
    for ym,t in sorted(totals.items()):
        revenue=t['liushui']+t['transfer']-t['refund'];gross=revenue-t['cost']
        op=gross-t['adSpend']-t['otherExpense']+t['otherIncome']-t['monthFee']
        monthly.append({'month':ym,**t,'actualRevenueCents':revenue,'grossCents':gross,
                        'wageCents':month_wages[ym] if not unknown[ym] else None,
                        'netEstimateCents':op-month_wages[ym] if t['dailyCount'] and not t['invalid'] and not unknown[ym] else None,
                        'hasDaily':bool(t['dailyCount']),'uncomputedWages':unknown[ym]})
    selected=[]
    for (ym,emp),w in wages.items():
        if ym==month:selected.append({**w,'totalCents':w['baseCents']+w['adjustmentCents'] if not w['uncomputed'] else None})
    selected.sort(key=lambda w:(w['totalCents'] is None,-(w['totalCents'] or 0),w['name'],w['employeeId']))
    daily=[]
    for day,d in sorted(days.items()):
        if day[:7]!=month:continue
        profit=d['liushui']+d['transfer']-d['refund']-d['cost']-d['adSpend']
        daily.append({**d,'profitCents':None if d['invalid'] else profit,'wageCents':None if unknown[month] else day_wages[day]})
    return {'digest':digest,'months':sorted(set(months)|set(totals)),'month':month,'year':year,'shopId':shop,
            'shops':list(shops.values()),'employees':list(people.values()),'wages':selected,'daily':daily,
            'monthly':monthly,'paymentStatus':'unknown','counts':{k:len(data.get(k,[])) for k in KINDS},
            'note':'历史工资按备份内原公式逐条测算；缺历史提成快照的比例依据该备份冻结，仅供对账。跨店原始行全部保留，不按新版规则重新合并或重复扣月费。发放状态未知，不自动公布、发放或计入新版账目。'}


if __name__=='__main__':
    parser=argparse.ArgumentParser(description='停止服务后，全部导入旧版JSON至历史账册')
    parser.add_argument('--db',required=True,type=Path);parser.add_argument('--file',required=True,type=Path)
    args=parser.parse_args()
    import server
    if not args.db.is_file():raise SystemExit('目标数据库不存在，请先初始化老板账号')
    data=json.loads(args.file.read_text(encoding='utf-8-sig'))
    server.initialize(args.db)
    with closing(server.connect(args.db)) as db:
        user=db.execute("SELECT * FROM users WHERE role='boss' AND status='approved' ORDER BY created_at LIMIT 1").fetchone()
        if not user:raise SystemExit('目标数据库没有可用老板账号')
        print(json.dumps(import_data(db,user,{'data':data,'name':args.file.name}),ensure_ascii=False))
