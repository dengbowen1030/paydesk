"""Read-only consistency checks, available only to the owner."""
import hashlib
import json
import sqlite3
import time
from pathlib import Path
from datetime import date
import payroll
import history


def inspect_history(db,issue):
    archives=records=0
    for archive in db.execute('SELECT digest,data_json FROM legacy_archives ORDER BY digest'):
        archives+=1;digest=archive['digest']
        try:
            data=json.loads(archive['data_json'])
            raw=json.dumps(data,ensure_ascii=False,sort_keys=True,separators=(',',':'),allow_nan=False)
            if hashlib.sha256(raw.encode('utf-8')).hexdigest()!=digest:
                issue('history',digest,'历史备份内容与导入哈希不一致，请对照原始备份。')
            if not isinstance(data,dict):raise ValueError()
        except (ValueError,TypeError,RecursionError):
            issue('history',digest,'历史备份JSON损坏，无法继续核对该档案。');continue
        batch=db.execute('SELECT counts_json FROM history_imports WHERE digest=?',(digest,)).fetchone()
        if not batch:continue
        try:declared=json.loads(batch['counts_json'])
        except (ValueError,TypeError):declared={}
        for kind in history.KINDS:
            originals=data.get(kind,[])
            if not isinstance(originals,list):
                issue('history',digest+'/'+kind,'历史备份记录列表无效。');continue
            rows=list(db.execute('SELECT * FROM history_records WHERE import_digest=? AND kind=? ORDER BY ordinal',(digest,kind)))
            records+=len(rows)
            if not isinstance(declared,dict) or declared.get(kind)!=len(originals) or len(rows)!=len(originals):
                issue('history',digest+'/'+kind,'历史导入数量与原备份或导入回执不一致。')
            for index,row in enumerate(rows):
                reference=digest[:12]+'/'+kind+'/'+str(row['ordinal']+1)
                if row['ordinal']!=index or index>=len(originals):
                    issue('history',reference,'历史记录序号缺失或多出，无法与原备份逐条对应。');continue
                original=originals[index]
                if not isinstance(original,dict):
                    issue('history',reference,'历史原始记录格式无效。');continue
                try:
                    if json.loads(row['source_json'])!=original:raise ValueError()
                except (ValueError,TypeError):
                    issue('history',reference,'历史记录内容与原始备份不一致。');continue
                day=original.get('date')
                try:
                    if not isinstance(day,str) or date.fromisoformat(day).isoformat()!=day:day=None
                except ValueError:day=None
                if (row['legacy_id'],row['date'],row['employee_id'],row['shop_id'])!=(
                        str(original.get('id','')),day,str(original.get('empId','')),str(original.get('shopId',''))):
                    issue('history',reference,'历史记录日期、人员或店铺索引与原始备份不一致。')
                if kind=='shifts':
                    try:amount,calculation=history.shift_calculation(data,original)
                    except (ValueError,TypeError,KeyError,AttributeError,OverflowError):
                        amount=None;calculation={'issue':'该班次公式或金额无法安全测算，请查看原始记录','paymentStatus':'unknown'}
                    try:
                        if row['calculated_cents']!=amount or json.loads(row['calculation_json'])!=calculation:raise ValueError()
                    except (ValueError,TypeError):
                        issue('history',reference,'历史工资测算金额或提成依据与备份不一致。')
        if db.execute('SELECT 1 FROM history_records WHERE import_digest=? AND kind NOT IN ('+','.join('?' for _ in history.KINDS)+') LIMIT 1',(digest,*history.KINDS)).fetchone():
            issue('history',digest,'历史账册存在未知类别的记录。')
        for manual in db.execute('SELECT * FROM manual_shift_entries WHERE import_digest=?',(digest,)):
            try:
                doc=json.loads(manual['document_json']);amount,calculation=history.shift_calculation(data,doc)
                latest=db.execute('SELECT after_json FROM manual_shift_events WHERE entry_id=? ORDER BY id DESC LIMIT 1',(manual['id'],)).fetchone()
                count=db.execute('SELECT count(*) FROM manual_shift_events WHERE entry_id=?',(manual['id'],)).fetchone()[0]
                if amount!=manual['amount_cents'] or calculation!=json.loads(manual['calculation_json']) or not latest or json.loads(latest['after_json'])!=doc or count!=manual['version']:
                    raise ValueError()
            except (ValueError,TypeError,KeyError,AttributeError,OverflowError):
                issue('manual',manual['id'],'手工记录的金额、依据或修改历史不一致。')
    return archives,records


def inspect(db,user,proof_root):
    payroll.boss(user)
    issues=[]
    total=0
    checked_files=0
    checked_snapshots=0
    checked_archives=checked_history=0
    def issue(kind,reference,message):
        nonlocal total
        total+=1
        if len(issues)<100:
            issues.append({'kind':kind,'reference':str(reference),'message':message})
    try:
        if [tuple(r) for r in db.execute('PRAGMA integrity_check')] != [('ok',)]:
            issue('database','database','数据库完整性检查失败，请保留原文件并检查备份。')
        for row in db.execute('PRAGMA foreign_key_check'):
            issue('database',row[0],'存在缺失的关联记录。')
        if total:
            return {'ok':False,'issueCount':total,'issues':issues,'checkedFiles':0,'checkedSnapshots':0,
                    'checkedHistoryArchives':0,'checkedHistoryRecords':0,'checkedAt':int(time.time())}
        checked_archives,checked_history=inspect_history(db,issue)
        root=Path(proof_root).resolve()
        for table in ('proof_files','chat_files'):
            for row in db.execute(f'SELECT id,extension,size,content_hash FROM {table} ORDER BY id'):
                checked_files+=1
                filename=row['id']+'.'+row['extension']
                path=root/filename
                if Path(filename).name!=filename or '\\' in filename or ':' in filename or path.is_symlink() or not path.resolve().is_relative_to(root):
                    issue('image',row['id'],'图片路径异常，未读取该文件。')
                    continue
                try:
                    if not path.is_file():
                        issue('image',row['id'],'图片文件缺失，请从完整备份找回。')
                    else:
                        with path.open('rb') as source:
                            actual_hash=hashlib.file_digest(source,'sha256').hexdigest()
                        if path.stat().st_size!=row['size'] or actual_hash!=row['content_hash']:
                            issue('image',row['id'],'图片大小或内容校验不一致，请检查备份。')
                except OSError:
                    issue('image',row['id'],'图片无法读取，请检查文件权限。')
        for row in db.execute('SELECT id,amount_cents,snapshot_json FROM payroll_snapshots ORDER BY id'):
            checked_snapshots+=1
            try:
                amount=json.loads(row['snapshot_json'])['calculation']['amountCents']
                if type(amount) is not int or amount!=row['amount_cents']:
                    raise ValueError()
            except (ValueError,KeyError,TypeError):
                issue('payroll',row['id'],'工资快照金额与保存的核算依据不一致。')
        for row in db.execute('''SELECT s.id,s.employee_id,s.month,s.amount_cents,
                                 w.employee_id AS wage_employee,w.month AS wage_month,w.amount_cents AS wage_amount
                                 FROM wage_statements s LEFT JOIN wages w ON w.id='statement_'||s.id
                                 WHERE s.published_at IS NOT NULL ORDER BY s.id'''):
            if (row['employee_id'],row['month'],row['amount_cents'])!=(row['wage_employee'],row['wage_month'],row['wage_amount']):
                issue('published',row['id'],'已公布工资单与员工可见工资记录不一致。')
        for row in db.execute('''SELECT w.id FROM wages w WHERE NOT EXISTS(
                                 SELECT 1 FROM wage_statements s WHERE w.id='statement_'||s.id AND s.published_at IS NOT NULL)'''):
            issue('legacy',row['id'],'存在未关联已公布工资单的旧工资记录，请先人工对账，避免重复公布。')
        for row in db.execute('''SELECT s.id,s.amount_cents,COALESCE(SUM(p.amount_cents),0) AS paid
                                 FROM wage_statements s JOIN wage_payments p ON p.statement_id=s.id AND p.voided_at IS NULL
                                 GROUP BY s.id HAVING paid>MAX(s.amount_cents,0) OR MIN(p.amount_cents)<=0'''):
            issue('payment',row['id'],'有效发放记录超过该单应发金额，或含非正数登记。')
    except sqlite3.Error:
        issue('database','database','数据库检查未能完成，请检查数据库结构与备份。')
    return {'ok':total==0,'issueCount':total,'issues':issues,'checkedFiles':checked_files,
            'checkedSnapshots':checked_snapshots,'checkedHistoryArchives':checked_archives,
            'checkedHistoryRecords':checked_history,'checkedAt':int(time.time())}
