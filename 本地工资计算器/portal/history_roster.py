"""Historical roster projection, separate from active work and payroll units."""
from collections import defaultdict
import json
import secrets
import time
import history
import payroll
import scheduling


def initialize(db):
    db.executescript('''
      CREATE TABLE IF NOT EXISTS history_shop_links (
        import_digest TEXT NOT NULL REFERENCES history_imports(digest),legacy_shop_id TEXT NOT NULL,
        shop_id TEXT NOT NULL REFERENCES shops(id),PRIMARY KEY(import_digest,legacy_shop_id));
      CREATE TABLE IF NOT EXISTS history_roster (
        id TEXT PRIMARY KEY,import_digest TEXT NOT NULL REFERENCES history_imports(digest),
        legacy_employee_id TEXT NOT NULL,user_id TEXT NOT NULL REFERENCES users(id),employee_name TEXT NOT NULL,
        date TEXT NOT NULL,slot TEXT NOT NULL,shop_ids_json TEXT NOT NULL,ordinals_json TEXT NOT NULL,
        wages_json TEXT NOT NULL,created_at INTEGER NOT NULL,
        UNIQUE(import_digest,legacy_employee_id,date,slot));
      CREATE INDEX IF NOT EXISTS history_roster_dates ON history_roster(date,user_id);
    ''')


def import_roster(db,user,digest):
    payroll.boss(user)
    data=history.source(db,user,digest)
    people={e['id']:e['name'] for e in data.get('employees',[]) if isinstance(e.get('id'),str)}
    employees={r['legacy_employee_id']:r['user_id'] for r in db.execute(
        'SELECT * FROM history_employee_accounts WHERE import_digest=?',(digest,))}
    shops={}
    for old in data.get('shops',[]):
        old_id=old.get('id')
        if not isinstance(old_id,str) or old_id in shops:raise payroll.PayrollError(400,'旧店铺编号缺失或重复')
        linked=db.execute('SELECT shop_id FROM history_shop_links WHERE import_digest=? AND legacy_shop_id=?',(digest,old_id)).fetchone()
        if linked:shops[old_id]=linked['shop_id'];continue
        matches=db.execute('SELECT id FROM shops WHERE name=?',(old.get('name'),)).fetchall()
        if len(matches)!=1:raise payroll.PayrollError(409,'历史店铺“'+str(old.get('name',''))+'”没有唯一同名店铺，请先核对店铺')
        shops[old_id]=matches[0]['id']
    groups=defaultdict(list)
    slot_ids={v[0]:key for key,v in scheduling.SLOTS.items()}
    original_count=db.execute("SELECT count(*) FROM history_records WHERE import_digest=? AND kind='shifts'",(digest,)).fetchone()[0]
    if original_count!=len(data.get('shifts',[])):raise payroll.PayrollError(409,'历史班次数量不一致，请先运行数据完整性检查')
    originals=[r for r in history.effective_rows(db,digest) if r['kind']=='shifts']
    for row in originals:
        raw=json.loads(row['source_json']);emp=raw.get('empId');slot=slot_ids.get(raw.get('shiftType'))
        if not isinstance(emp,str) or emp not in employees:raise payroll.PayrollError(409,'历史员工尚未建立账号，请先从历史账册建立员工账号')
        if raw.get('shopId') not in shops:raise payroll.PayrollError(409,'历史班次缺少有效店铺对应关系')
        scheduling.valid_date(raw.get('date'))
        if not slot or (slot=='overnight' and raw['date']=='9999-12-31'):raise payroll.PayrollError(400,'历史班次类型或跨日日期无法识别')
        if not row.get('manualId') and raw!=data['shifts'][row['ordinal']]:raise payroll.PayrollError(409,'历史原记录不一致，请先运行完整性检查')
        groups[(emp,raw['date'],slot)].append((row,raw))
    now=int(time.time());created=existing=0
    for old_id,shop_id in shops.items():
        db.execute('INSERT OR IGNORE INTO history_shop_links VALUES (?,?,?)',(digest,old_id,shop_id))
    for (emp,day,slot),rows in groups.items():
        old_roster=db.execute('SELECT id FROM history_roster WHERE import_digest=? AND legacy_employee_id=? AND date=? AND slot=?',(digest,emp,day,slot)).fetchone()
        by_shop=defaultdict(list)
        for stored,raw in rows:by_shop[shops[raw['shopId']]].append(stored['calculated_cents'])
        wages={shop:sum(amounts) if all(a is not None for a in amounts) else None for shop,amounts in by_shop.items()}
        if old_roster:
            db.execute('UPDATE history_roster SET shop_ids_json=?,ordinals_json=?,wages_json=? WHERE id=?',
                       (json.dumps(list(by_shop)),json.dumps([r['ordinal'] for r,_ in rows]),json.dumps(wages),old_roster['id']))
            existing+=1;continue
        db.execute('INSERT INTO history_roster VALUES (?,?,?,?,?,?,?,?,?,?,?)',
                   ('histshift_'+secrets.token_hex(8),digest,emp,employees[emp],people.get(emp,'历史员工'),day,slot,
                    json.dumps(list(by_shop)),json.dumps([r['ordinal'] for r,_ in rows]),json.dumps(wages),now))
        created+=1
    for r in db.execute('SELECT id,legacy_employee_id,date,slot FROM history_roster WHERE import_digest=?',(digest,)).fetchall():
        if (r['legacy_employee_id'],r['date'],r['slot']) not in groups:
            db.execute('DELETE FROM history_roster WHERE id=?',(r['id'],))
    if created:
        db.execute('''INSERT INTO audit(actor_id,action,target_id,reason,after_json,created_at) VALUES (?,?,?,?,?,?)''',
                   (user['id'],'schedule.import-history',digest,'老板将原版历史排班录入周表，保留原始记录且不重复计薪',
                    json.dumps({'created':created,'sourceRows':len(originals),'crossShopUnits':sum(len({r['shopId'] for _,r in rows})>1 for rows in groups.values())}),now))
    conflicts=db.execute('''SELECT count(*) FROM history_roster h JOIN schedules s
        ON s.employee_id=h.user_id AND s.date=h.date AND s.slot=h.slot AND s.status='active'
        WHERE h.import_digest=?''',(digest,)).fetchone()[0]
    return {'createdCount':created,'existingCount':existing,'sourceRows':len(originals),'scheduleCount':len(groups),
            'crossShopUnits':sum(len({r['shopId'] for _,r in rows})>1 for rows in groups.values()),'currentConflicts':conflicts}


def week_rows(db,user,start,end):
    sql='SELECT * FROM history_roster WHERE date>=? AND date<=?';args=[start,end]
    if user['role']!='boss':sql+=' AND user_id=?';args.append(user['id'])
    shop_names={r['id']:r['name'] for r in db.execute('SELECT id,name FROM shops')}
    result=[]
    for r in db.execute(sql+' ORDER BY date,slot,employee_name,id',args):
        ids=json.loads(r['shop_ids_json'])
        row={'id':r['id'],'date':r['date'],'slot':r['slot'],'employeeId':r['user_id'],'employeeName':r['employee_name'],
             'shopIds':ids,'shopNames':[shop_names.get(i,'历史店铺') for i in ids],
             'status':'historical','isHistorical':True,'workStarted':False}
        if user['role']=='boss':
            row.update({'historyDigest':r['import_digest'],'legacyEmployeeId':r['legacy_employee_id'],
                        'historyWages':json.loads(r['wages_json']),'sourceRowCount':len(json.loads(r['ordinals_json']))})
        result.append(row)
    return result
