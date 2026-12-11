"""Account email identities and owner-authorized historical employee provisioning."""
import json
import re
import secrets
import time
import history
import payroll


def initialize(db):
    db.executescript('''
      CREATE TABLE IF NOT EXISTS account_profiles (
        user_id TEXT PRIMARY KEY REFERENCES users(id),email TEXT NOT NULL UNIQUE COLLATE NOCASE);
      CREATE TABLE IF NOT EXISTS history_employee_accounts (
        import_digest TEXT NOT NULL REFERENCES history_imports(digest),legacy_employee_id TEXT NOT NULL,
        user_id TEXT NOT NULL REFERENCES users(id),created_at INTEGER NOT NULL,
        PRIMARY KEY(import_digest,legacy_employee_id));
    ''')


def profile(db,user):
    row=db.execute('SELECT email FROM account_profiles WHERE user_id=?',(user['id'],)).fetchone()
    return {'id':user['id'],'name':user['name'],'username':user['username'],'role':user['role'],
            'email':row['email'] if row else ''}


def checked_email(value):
    if not isinstance(value,str):raise payroll.PayrollError(400,'请输入有效邮箱')
    email=value.strip().lower()
    if not 3<=len(email)<=80 or not re.fullmatch(r'[a-z0-9][a-z0-9_.+\-]{0,63}@[a-z0-9](?:[a-z0-9\-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9\-]*[a-z0-9])?)+',email):
        raise payroll.PayrollError(400,'邮箱格式无效，最多80个字符')
    return email


def email_available(db,email,user_id=''):
    return not db.execute('''SELECT id FROM users WHERE username=? COLLATE NOCASE AND id<>?
       UNION ALL SELECT user_id FROM account_profiles WHERE email=? COLLATE NOCASE AND user_id<>?''',
                         (email,user_id,email,user_id)).fetchone()


def save_email(db,user,value):
    email=checked_email(value)
    if not email_available(db,email,user['id']):raise payroll.PayrollError(409,'这个邮箱或登录账号已被使用')
    before=profile(db,user)
    # Imported accounts use their mailbox as the username; changing it retires the old mailbox.
    if '@' in user['username']:
        db.execute('UPDATE users SET username=? WHERE id=?',(email,user['id']))
    db.execute('INSERT INTO account_profiles VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET email=excluded.email',
               (user['id'],email))
    db.execute('''INSERT INTO audit(actor_id,action,target_id,reason,before_json,after_json,created_at)
       VALUES (?,?,?,?,?,?,?)''',(user['id'],'account.email',user['id'],'本人验证密码后修改邮箱',
                                json.dumps({'email':before['email']}),json.dumps({'email':email}),int(time.time())))


def save_password(db,user,body,hash_password):
    password=body.get('newPassword')
    if not isinstance(password,str) or not 10<=len(password)<=128:
        raise payroll.PayrollError(400,'新密码长度需为10至128位')
    if password!=body.get('confirmPassword'):raise payroll.PayrollError(400,'两次新密码不一致')
    db.execute('UPDATE users SET password_hash=? WHERE id=?',(hash_password(password),user['id']))
    db.execute('''INSERT INTO audit(actor_id,action,target_id,reason,after_json,created_at) VALUES (?,?,?,?,?,?)''',
               (user['id'],'account.password',user['id'],'本人验证原密码后修改密码','{"sessionsRevoked":true}',int(time.time())))


def import_employees(db,user,digest,hash_password):
    payroll.boss(user)
    data=history.source(db,user,digest)
    employees=data.get('employees',[])
    ids=[e.get('id') for e in employees]
    if len(employees)>1000 or any(not isinstance(i,str) or not i for i in ids) or len(set(ids))!=len(ids):
        raise payroll.PayrollError(400,'历史员工编号缺失、重复或超过1000人，请先核对')
    for employee in employees:
        if not isinstance(employee.get('name'),str) or not 1<=len(employee['name'].strip())<=40:
            raise payroll.PayrollError(400,'员工姓名须为1至40字，请先核对历史员工资料')
    result=[];now=int(time.time());next_number=1
    for employee in employees:
        linked=db.execute('''SELECT u.* FROM history_employee_accounts m JOIN users u ON u.id=m.user_id
                             WHERE m.import_digest=? AND m.legacy_employee_id=?''',(digest,employee['id'])).fetchone()
        if linked:
            result.append({**profile(db,linked),'created':False,'password':None});continue
        while True:
            email=f'staff{next_number:02d}@xiaoxiao.example';next_number+=1
            if email_available(db,email):break
        password='Xx-'+secrets.token_urlsafe(12);user_id='usr_'+secrets.token_hex(8)
        status='disabled' if employee.get('status') in ('离职','已离职','disabled','inactive') else 'approved'
        db.execute('INSERT INTO users VALUES (?,?,?,?,?,?,?)',
                   (user_id,email,employee['name'].strip(),hash_password(password),'employee',status,now))
        db.execute('INSERT INTO account_profiles VALUES (?,?)',(user_id,email))
        db.execute('INSERT INTO history_employee_accounts VALUES (?,?,?,?)',(digest,employee['id'],user_id,now))
        db.execute('''INSERT INTO audit(actor_id,action,target_id,reason,after_json,created_at) VALUES (?,?,?,?,?,?)''',
                   (user['id'],'account.import-history',user_id,'老板从历史账册建立员工登录账号',
                    json.dumps({'name':employee['name'],'email':email,'importDigest':digest,'legacyEmployeeId':employee['id'],'status':status},ensure_ascii=False),now))
        result.append({'id':user_id,'name':employee['name'].strip(),'username':email,'email':email,'role':'employee',
                       'status':status,'password':password,'created':True})
    return {'employees':result,'createdCount':sum(r['created'] for r in result),'existingCount':sum(not r['created'] for r in result)}
