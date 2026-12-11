"""Legacy preflight and immutable source archives, isolated from live ledgers."""
from collections import Counter
import math
import json
import hashlib
import time
import payroll


def initialize(db):
    db.execute('''CREATE TABLE IF NOT EXISTS legacy_archives (
      digest TEXT PRIMARY KEY, name TEXT NOT NULL, data_json TEXT NOT NULL,
      report_json TEXT NOT NULL, actor_id TEXT NOT NULL REFERENCES users(id), created_at INTEGER NOT NULL)''')


def archives(db,user):
    payroll.boss(user)
    return {'archives':[{'digest':r['digest'],'name':r['name'],'createdAt':r['created_at'],
                        'report':json.loads(r['report_json'])}
                       for r in db.execute('SELECT digest,name,created_at,report_json FROM legacy_archives ORDER BY created_at DESC,digest LIMIT 100')]}


def archive(db,user,body):
    payroll.boss(user)
    data=body.get('data');report=preview(db,user,data)
    name=body.get('name')
    if not isinstance(name,str) or not 1<=len(name.strip())<=200:
        raise payroll.PayrollError(400,'备份名称须为1至200字')
    try:raw=json.dumps(data,ensure_ascii=False,sort_keys=True,separators=(',',':'),allow_nan=False)
    except (ValueError,TypeError,RecursionError):raise payroll.PayrollError(400,'备份包含无效JSON数值或结构')
    if len(raw.encode('utf-8'))>4*1024*1024:raise payroll.PayrollError(413,'旧版备份最多4MB')
    digest=hashlib.sha256(raw.encode('utf-8')).hexdigest()
    existing=db.execute('SELECT 1 FROM legacy_archives WHERE digest=?',(digest,)).fetchone()
    if existing:return {'ok':True,'digest':digest,'duplicate':True}
    now=int(time.time())
    db.execute('INSERT INTO legacy_archives VALUES (?,?,?,?,?,?)',
               (digest,name.strip(),raw,json.dumps(report,ensure_ascii=False),user['id'],now))
    db.execute('''INSERT INTO audit(actor_id,action,target_id,reason,after_json,created_at)
                  VALUES (?,?,?,?,?,?)''',(user['id'],'legacy.archive',digest,'保存旧版备份作为历史对账依据',
                  json.dumps({'name':name.strip(),'counts':report['counts']},ensure_ascii=False),now))
    db.commit()
    return {'ok':True,'digest':digest,'duplicate':False}


def original(db,user,body):
    payroll.boss(user)
    digest=body.get('digest')
    if not isinstance(digest,str):raise payroll.PayrollError(400,'请选择历史备份')
    row=db.execute('SELECT name,data_json FROM legacy_archives WHERE digest=?',(digest,)).fetchone()
    if not row:raise payroll.PayrollError(404,'历史备份不存在')
    return {'name':row['name'],'data':json.loads(row['data_json'])}


def preview(db,user,data):
    payroll.boss(user)
    if not isinstance(data,dict) or type(data.get('version',1)) is not int or not 1<=data.get('version',1)<=6:
        raise payroll.PayrollError(400,'请选择旧版工资工具1至6版的JSON备份')
    keys=('shops','employees','shifts','daily','expenses','adjustments','settlements','formulas')
    if not {'employees','shifts','daily'}<=data.keys():
        raise payroll.PayrollError(400,'备份缺少employees、shifts或daily，不能识别为旧工具数据')
    for key in keys:
        rows=data.get(key,[])
        if not isinstance(rows,list) or len(rows)>100000 or any(not isinstance(row,dict) for row in rows):
            raise payroll.PayrollError(400,'备份中的'+key+'须为记录列表，最多100000条')
    issues=[];count=0
    def issue(message):
        nonlocal count
        count+=1
        if len(issues)<100:issues.append(message)
    matches={}
    for key,table,condition in (('shops','shops',''),('employees','users'," WHERE role='employee'")):
        current={}
        for row in db.execute('SELECT id,name FROM '+table+condition):current.setdefault(row['name'],[]).append(row['id'])
        old_names=Counter(str(r.get('name','')) for r in data.get(key,[]))
        old_ids=Counter(str(r.get('id','')) for r in data.get(key,[]))
        matches[key]=[]
        for row in data.get(key,[]):
            name=row.get('name');identifier=row.get('id')
            valid=isinstance(name,str) and bool(name.strip()) and isinstance(identifier,str) and bool(identifier)
            candidates=current.get(name,[]) if isinstance(name,str) else []
            matched=valid and old_names[str(name)]==1 and old_ids[str(identifier)]==1 and len(candidates)==1
            if len(matches[key])<200:matches[key].append({'legacyId':str(identifier or '')[:100],'name':str(name or '')[:100],
                                 'candidateId':candidates[0] if matched else None,
                                 'status':'同名候选，待确认' if matched else '需人工匹配'})
            if not valid:issue(key+'存在姓名或编号缺失的记录')
            elif old_ids[str(identifier)]>1 or old_names[str(name)]>1:issue(key+'存在重复编号或重名：'+name[:80])
            elif not matched:issue(key+'没有唯一同名候选，需人工匹配：'+name[:80])
    employee_ids={r.get('id') for r in data['employees'] if isinstance(r.get('id'),str)}
    shop_ids={r.get('id') for r in data.get('shops',[]) if isinstance(r.get('id'),str)}
    units=Counter();dates=[]
    for row in data['shifts']:
        day=row.get('date');emp=row.get('empId');slot=row.get('shiftType')
        if not isinstance(emp,str) or emp not in employee_ids:issue('历史班次引用了不存在的员工，需保留原姓名并人工匹配')
        if data.get('version',1)>=4 and (not isinstance(row.get('shopId'),str) or row.get('shopId') not in shop_ids):issue('历史班次存在缺失或无效店铺归属')
        if isinstance(day,str):
            from datetime import date
            try:
                if date.fromisoformat(day).isoformat()!=day:raise ValueError()
                dates.append(day)
            except ValueError:issue('历史班次日期无效：'+day[:40])
        else:issue('历史班次缺少归属日期')
        if not isinstance(slot,str) or not slot:issue('历史班次缺少班次类型')
        units[(str(emp),str(day),str(slot))]+=1
        rate=row.get('rateSnapshot')
        if isinstance(rate,bool) or not isinstance(rate,(float,int)) or not 0<=rate<=100 or not math.isfinite(rate):
            issue('历史班次缺少可用的提成快照，或比例超出新版0至100%范围')
    repeated=sum(1 for value in units.values() if value>1)
    if repeated:issue(f'{repeated}组同员工同日同班含多条记录，需区分跨店合并与重复记录')
    if data.get('formulas'):issue('旧版支持自定义公式，新版使用固定合并公式；历史金额不能直接重算替代原工资')
    if data.get('settlements'):issue('存在旧结算记录，需要与已公布/已发工资人工对账，避免重复公布')
    if not data.get('shops') and any(data.get(k) for k in ('shifts','daily','expenses','adjustments')):issue('旧备份没有店铺列表，需要指定历史数据所属店铺')
    return {'version':data.get('version',1),'counts':{key:len(data.get(key,[])) for key in keys},
            'matches':matches,'issueCount':count,'issues':issues,'crossShopGroups':repeated,
            'firstDate':min(dates) if dates else None,'lastDate':max(dates) if dates else None,
            'canImport':False,'note':'仅检查，不写入；同名只作为候选，不代表同一人员或店铺。历史工资、双店合并及结算须确认后另行迁移。'}
