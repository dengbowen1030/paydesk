"""第十二阶段本机测试服务。仅绑定回环地址，不连接现有正式云端。"""
from __future__ import annotations

import argparse
import hashlib
import hmac
import json
import mimetypes
import re
import secrets
import sqlite3
import time
import scheduling
import proofs
import business
import review
import handoff
import payroll
import settlement
import grabbing
import exchanges
import chat
import finance
import backup
import diagnostics
import legacy
import history
import account
import history_roster
import manual_shifts
import threading
import tempfile
from contextlib import closing
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parent
SESSION_SECONDS = 12 * 60 * 60
ITERATIONS = 600_000
PUBLIC_USER = 'id,username,name,role,status,created_at'


class RequestError(Exception):
    def __init__(self, status, message):
        self.status, self.message = status, message


def password_hash(password, salt=None):
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac('sha256', password.encode(), bytes.fromhex(salt), ITERATIONS).hex()
    return f'{salt}:{digest}'


def public_user(row):
    return {key: row[key] for key in PUBLIC_USER.split(',')}


def connect(path):
    db = sqlite3.connect(path, timeout=15)
    db.row_factory = sqlite3.Row
    db.execute('PRAGMA foreign_keys=ON')
    return db


def initialize(path):
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    with closing(connect(path)) as db:
        db.executescript('''
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL COLLATE NOCASE,
          name TEXT NOT NULL, password_hash TEXT NOT NULL,
          role TEXT NOT NULL CHECK(role IN ('boss','employee')),
          status TEXT NOT NULL CHECK(status IN ('pending','approved','rejected','disabled')),
          created_at INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS sessions (
          token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
          csrf TEXT NOT NULL, expires_at INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS shops (
          id TEXT PRIMARY KEY, name TEXT NOT NULL, note TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive')),
          created_at INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS audit (
          id INTEGER PRIMARY KEY AUTOINCREMENT, actor_id TEXT REFERENCES users(id),
          action TEXT NOT NULL, target_id TEXT NOT NULL, reason TEXT NOT NULL,
          before_json TEXT, after_json TEXT, created_at INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS login_attempts (
          username TEXT NOT NULL, ip TEXT NOT NULL, created_at INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS wages (
          id TEXT PRIMARY KEY, employee_id TEXT NOT NULL REFERENCES users(id),
          month TEXT NOT NULL, amount_cents INTEGER NOT NULL, details_json TEXT NOT NULL);
        ''')
        scheduling.initialize(db)
        proofs.initialize(db)
        business.initialize(db)
        review.initialize(db)
        handoff.initialize(db)
        payroll.initialize(db)
        settlement.initialize(db)
        grabbing.initialize(db)
        exchanges.initialize(db)
        chat.initialize(db)
        finance.initialize(db)
        legacy.initialize(db)
        history.initialize(db)
        account.initialize(db)
        history_roster.initialize(db)
        manual_shifts.initialize(db)
        db.commit()


class PortalServer(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, address, db_path):
        self.write_lock = threading.RLock()
        self.db_path = str(db_path)
        self.proof_root = Path(db_path).resolve().parent / 'proof-files'
        initialize(self.db_path)
        super().__init__(address, Handler)


class Handler(BaseHTTPRequestHandler):
    server_version = 'StudioLocal/2'

    def log_message(self, format, *args):
        # 不记录请求正文、密码、Cookie或账号。
        pass

    def send_result(self, status, data, cookie=None):
        payload = json.dumps(data, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(payload)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        if cookie:
            self.send_header('Set-Cookie', cookie)
        self.end_headers()
        self.wfile.write(payload)

    def validate_origin(self):
        port = self.server.server_port
        allowed = {f'127.0.0.1:{port}', f'localhost:{port}'}
        if self.headers.get('Host') not in allowed:
            raise RequestError(403, '仅允许本机测试地址')
        origin = self.headers.get('Origin')
        if origin and origin not in {f'http://{host}' for host in allowed}:
            raise RequestError(403, '请求来源不允许')

    def read_body(self):
        if self.headers.get_content_type() != 'application/json':
            raise RequestError(415, '请使用JSON提交')
        try:
            length = int(self.headers.get('Content-Length', '0'))
            limit = 524_288 if urlsplit(self.path).path == '/api/grabbing/save' else 16_384
            if urlsplit(self.path).path in ('/api/data/legacy-preview','/api/data/legacy-archive','/api/history/import'):limit=5*1024*1024
            if not 0 < length <= limit:
                raise ValueError()
            body = json.loads(self.rfile.read(length))
            if not isinstance(body, dict):
                raise ValueError()
            return body
        except (ValueError, UnicodeError):
            raise RequestError(400, '提交内容无效')

    def session(self, db, *, approved=True, boss=False, csrf=False):
        try:
            cookies = SimpleCookie(self.headers.get('Cookie', ''))
            token = cookies['studio_session'].value
        except Exception:
            raise RequestError(401, '请先登录')
        token_digest = hashlib.sha256(token.encode()).hexdigest()
        row = db.execute('''SELECT u.*,s.csrf,s.expires_at FROM sessions s
                            JOIN users u ON u.id=s.user_id
                            WHERE s.token_hash=? AND s.expires_at>?''',
                         (token_digest, int(time.time()))).fetchone()
        if not row:
            raise RequestError(401, '登录已过期，请重新登录')
        if approved and row['status'] != 'approved':
            raise RequestError(403, '账号尚未审核通过或已停用')
        if boss and row['role'] != 'boss':
            raise RequestError(403, '只有老板可以进行此操作')
        if csrf and not hmac.compare_digest(self.headers.get('X-CSRF-Token', ''), row['csrf']):
            raise RequestError(403, '会话校验失败，请刷新后重试')
        return row

    def login_session(self, db, user):
        token, csrf = secrets.token_urlsafe(32), secrets.token_urlsafe(24)
        now = int(time.time())
        db.execute('DELETE FROM sessions WHERE expires_at<=?', (now,))
        db.execute('INSERT INTO sessions VALUES (?,?,?,?)',
                   (hashlib.sha256(token.encode()).hexdigest(), user['id'], csrf, now + SESSION_SECONDS))
        db.commit()
        cookie = f'studio_session={token}; HttpOnly; SameSite=Strict; Path=/api; Max-Age={SESSION_SECONDS}'
        self.send_result(200, {'user': {**public_user(user),'email':account.profile(db,user)['email']}, 'csrf': csrf}, cookie)

    def audit(self, db, actor, action, target, reason, before=None, after=None):
        db.execute('''INSERT INTO audit(actor_id,action,target_id,reason,before_json,after_json,created_at)
                      VALUES (?,?,?,?,?,?,?)''',
                   (actor, action, target, reason, json.dumps(before, ensure_ascii=False),
                    json.dumps(after, ensure_ascii=False), int(time.time())))

    def credentials(self, body):
        username = str(body.get('username', '')).strip().lower()
        password = body.get('password', '')
        name = str(body.get('name', '')).strip()
        if not re.fullmatch(r'[a-z0-9_.@+\-]{3,80}', username):
            raise RequestError(400, '账号需为3至80位字母、数字或邮箱格式')
        if not isinstance(password, str) or not 10 <= len(password) <= 128:
            raise RequestError(400, '密码长度需为10至128位')
        if not 1 <= len(name) <= 40:
            raise RequestError(400, '姓名需为1至40个字符')
        return username, password, name

    def do_GET(self):
        try:
            self.validate_origin()
            if urlsplit(self.path).path.startswith('/api/'):
                with closing(connect(self.server.db_path)) as db:
                    return self.get_api(db)
            return self.static_file()
        except (RequestError, scheduling.ScheduleError, proofs.ProofError, business.BusinessError, review.ReviewError, handoff.HandoffError, payroll.PayrollError) as error:
            self.send_result(error.status, {'error': error.message})
        except Exception:
            self.send_result(500, {'error': '服务暂时异常，请重试'})

    def get_api(self, db):
        path = urlsplit(self.path).path
        if path == '/api/status':
            return self.send_result(200, {'needsSetup': not db.execute('SELECT 1 FROM users LIMIT 1').fetchone(), 'environment': 'local-test'})
        if path == '/api/me':
            user = self.session(db, approved=False)
            return self.send_result(200, {'user': {**public_user(user),'recordsAdmin':handoff.is_manager(db,user)}, 'csrf': user['csrf']})
        user = self.session(db)
        if path == '/api/manual-shift':
            return self.send_result(200,manual_shifts.editor(db,user,parse_qs(urlsplit(self.path).query)))
        if path == '/api/account':
            return self.send_result(200,account.profile(db,user))
        if path == '/api/history':
            return self.send_result(200,history.imports(db,user))
        if path in ('/api/history/report','/api/history/records'):
            query=parse_qs(urlsplit(self.path).query)
            value=lambda key,default='':query.get(key,[default])[0]
            if path.endswith('/report'):
                result=history.report(db,user,value('digest'),value('month'),value('year'),value('shopId','all'))
            else:
                result=history.records(db,user,value('digest'),value('kind','shifts'),value('month'),value('employeeId'),value('shopId','all'),value('page','1'))
            return self.send_result(200,result)
        if path == '/api/data/legacy-archives':
            return self.send_result(200,legacy.archives(db,user))
        if path == '/api/backup/status':
            self.session(db, boss=True)
            counts = backup.check_database(Path(self.server.db_path))
            last = db.execute("SELECT created_at FROM audit WHERE action='backup.export' ORDER BY id DESC LIMIT 1").fetchone()
            return self.send_result(200, {'tables': counts, 'lastBackupAt': last[0] if last else None})
        if path == '/api/finance':
            query=parse_qs(urlsplit(self.path).query)
            return self.send_result(200,finance.overview(db,user,query.get('month',[scheduling.today_beijing()[:7]])[0],query.get('shopId',['all'])[0]))
        if path == '/api/finance/year':
            query=parse_qs(urlsplit(self.path).query)
            return self.send_result(200,finance.annual(db,user,query.get('year',[scheduling.today_beijing()[:4]])[0],query.get('shopId',['all'])[0]))
        if path == '/api/finance/day':
            query=parse_qs(urlsplit(self.path).query)
            return self.send_result(200,finance.daily(db,user,query.get('shopId',[''])[0],query.get('date',[''])[0]))
        if path == '/api/chat':
            return self.send_result(200,chat.messages(db,user,parse_qs(urlsplit(self.path).query)))
        if path == '/api/exchanges':
            return self.send_result(200,exchanges.overview(db,user))
        if path == '/api/exchanges/targets':
            recipient=parse_qs(urlsplit(self.path).query).get('recipientId',[''])[0]
            return self.send_result(200,exchanges.targets(db,user,recipient))
        if path == '/api/grabbing':
            return self.send_result(200,grabbing.overview(db,user))
        if path == '/api/settlement':
            query=parse_qs(urlsplit(self.path).query)
            month=query.get('month',[scheduling.today_beijing()[:7]])[0]
            result=settlement.preview(db,user,query['employeeId'][0],month) if 'employeeId' in query else settlement.overview(db,user,month)
            return self.send_result(200,result)
        if path == '/api/payroll/settings':
            return self.send_result(200,payroll.settings(db,user))
        if path == '/api/payroll/monthly':
            query=parse_qs(urlsplit(self.path).query)
            return self.send_result(200,payroll.monthly(db,user,query.get('month',[scheduling.today_beijing()[:7]])[0]))
        if path == '/api/payroll':
            query=parse_qs(urlsplit(self.path).query)
            result=payroll.unit(db,user,query['shiftId'][0]) if 'shiftId' in query else payroll.overview(db,user,query.get('date',[scheduling.today_beijing()])[0])
            return self.send_result(200,result)
        if path == '/api/records/access':
            return self.send_result(200,handoff.access_summary(db,user))
        if path == '/api/records':
            selected_date=parse_qs(urlsplit(self.path).query).get('date',[''])[0]
            return self.send_result(200,handoff.records(db,user,selected_date))
        if path == '/api/review':
            query=parse_qs(urlsplit(self.path).query)
            result=review.get(db,user,query['shiftId'][0]) if 'shiftId' in query else review.overview(db,user,query.get('date',[''])[0])
            return self.send_result(200,result)
        if path == '/api/business':
            source_id=parse_qs(urlsplit(self.path).query).get('sourceShiftId',[''])[0]
            return self.send_result(200,business.list_entries(db,user,source_id))
        if path == '/api/business/targets':
            query=parse_qs(urlsplit(self.path).query)
            return self.send_result(200,business.targets(db,user,query.get('sourceShiftId',[''])[0],query.get('shopId',[''])[0],query.get('date',[''])[0],query.get('entryId',[None])[0]))
        if path == '/api/proofs':
            shift_id=parse_qs(urlsplit(self.path).query).get('shiftId',[''])[0]
            shift=proofs.access(db,user,shift_id)
            return self.send_result(200, {**proofs.get(db,user,shift_id),'shift':scheduling.snapshot(db,shift)})
        if path.startswith('/api/proof-files/') or path.startswith('/api/business-files/') or path.startswith('/api/chat-files/'):
            reader=chat.file_access if path.startswith('/api/chat-files/') else business.file_access if path.startswith('/api/business-files/') else proofs.file_access
            target,content_type=reader(db,user,self.server.proof_root,path.rsplit('/',1)[1])
            payload=target.read_bytes()
            self.send_response(200)
            self.send_header('Content-Type',content_type)
            self.send_header('Content-Length',str(len(payload)))
            self.send_header('Cache-Control','private, no-store')
            self.send_header('X-Content-Type-Options','nosniff')
            self.send_header('Content-Disposition','inline')
            self.end_headers()
            self.wfile.write(payload)
            return
        if path == '/api/workspace':
            shop_rows = db.execute("SELECT * FROM shops WHERE status='active'").fetchall()
            staff_rows = db.execute(f'SELECT {PUBLIC_USER} FROM users').fetchall() if user['role']=='boss' else [user]
            return self.send_result(200, {'shops': [dict(s) for s in shop_rows],
                                         'staff': [public_user(r) for r in staff_rows],
                                         'shifts': handoff.workspace_shifts(db,user), 'records': []})
        if path == '/api/schedules/week':
            selected_date=parse_qs(urlsplit(self.path).query).get('date',[''])[0]
            return self.send_result(200, scheduling.week_rows(db,user,selected_date))
        if path == '/api/schedules':
            selected_date=parse_qs(urlsplit(self.path).query).get('date',[''])[0]
            return self.send_result(200, {'rows':[handoff.decorate(db,user,s) for s in scheduling.list_rows(db,user,selected_date)], 'history':scheduling.history(db,user,selected_date)})
        if path == '/api/wages':
            query = parse_qs(urlsplit(self.path).query)
            month = query.get('month', [''])[0]
            if not re.fullmatch(r'\d{4}-(0[1-9]|1[0-2])', month):
                raise RequestError(400, '请选择有效月份')
            if user['role'] != 'boss':
                if query.get('employeeId', [user['id']])[0] != user['id']:
                    raise RequestError(403, '只能查看本人工资')
                row = db.execute('SELECT COALESCE(SUM(amount_cents),0) amount,COUNT(*) n FROM wages WHERE employee_id=? AND month=?', (user['id'], month)).fetchone()
                # 不查询、不下发明细、比例、公式、其他员工金额。
                return self.send_result(200, {'month': month, 'amount': row['amount'] / 100, 'available': bool(row['n'])})
            rows = db.execute('SELECT w.*,u.name FROM wages w JOIN users u ON u.id=w.employee_id WHERE month=?', (month,)).fetchall()
            return self.send_result(200, {'month': month, 'rows': [{**dict(r), 'details': json.loads(r['details_json'])} for r in rows]})
        if path in ('/api/staff', '/api/shops', '/api/audit'):
            self.session(db, boss=True)
            if path == '/api/staff':
                rows = db.execute(f'SELECT {PUBLIC_USER} FROM users ORDER BY created_at,id').fetchall()
            elif path == '/api/shops':
                rows = db.execute('SELECT * FROM shops ORDER BY created_at,id').fetchall()
            else:
                rows = db.execute('SELECT * FROM audit ORDER BY id DESC LIMIT 100').fetchall()
            return self.send_result(200, {'rows': [{**dict(row),**({'recordsAdmin':handoff.is_manager(db,row),'email':account.profile(db,row)['email']} if path=='/api/staff' else {})} for row in rows]})
        raise RequestError(404, '接口不存在')

    def do_POST(self):
        # Serialize mutations and exports so the snapshot and image tree agree.
        with self.server.write_lock:
            self.handle_post()

    def handle_post(self):
        try:
            if urlsplit(self.path).path in ('/api/proof-files','/api/business-files','/api/chat-files'):
                try: length=int(self.headers.get('Content-Length','0'))
                except ValueError: raise RequestError(400,'文件大小无效')
                if not 0<length<=proofs.MAX_FILE:
                    raise RequestError(413,'每张图片不超过8MB')
                payload=self.rfile.read(length)
                self.validate_origin()
                query=parse_qs(urlsplit(self.path).query)
                with closing(connect(self.server.db_path)) as db:
                    user=self.session(db,csrf=True)
                    if urlsplit(self.path).path=='/api/chat-files':
                        result=chat.upload(db,user,self.server.proof_root,query.get('shopId',[''])[0],payload)
                    elif urlsplit(self.path).path=='/api/business-files':
                        result=business.upload(db,user,self.server.proof_root,query.get('entryId',[''])[0],query.get('sourceShiftId',[''])[0],query.get('shopId',[''])[0],payload)
                    else:
                        result=proofs.upload(db,user,self.server.proof_root,query.get('shiftId',[''])[0],query.get('shopId',[''])[0],query.get('phase',[''])[0],payload)
                return self.send_result(200,result)
            body = self.read_body()
            self.validate_origin()
            with closing(connect(self.server.db_path)) as db:
                self.post_api(db, body)
        except (RequestError, scheduling.ScheduleError, proofs.ProofError, business.BusinessError, review.ReviewError, handoff.HandoffError, payroll.PayrollError) as error:
            self.send_result(error.status, {'error': error.message})
        except sqlite3.IntegrityError:
            self.send_result(409, {'error': '账号已存在或记录冲突，请检查后重试'})
        except Exception:
            self.send_result(500, {'error': '保存失败，请稍后重试'})

    def post_api(self, db, body):
        path = urlsplit(self.path).path
        if path == '/api/manual-shift/save':
            user=self.session(db,boss=True,csrf=True)
            db.execute('BEGIN IMMEDIATE')
            result=manual_shifts.save(db,user,body)
            db.commit()
            return self.send_result(200,result)
        if path == '/api/history/schedules/import':
            user=self.session(db,boss=True,csrf=True)
            db.execute('BEGIN IMMEDIATE')
            result=history_roster.import_roster(db,user,body.get('digest'))
            db.commit()
            return self.send_result(200,result)
        if path == '/api/staff/import-history':
            user=self.session(db,boss=True,csrf=True)
            db.execute('BEGIN IMMEDIATE')
            result=account.import_employees(db,user,body.get('digest'),password_hash)
            db.commit()
            return self.send_result(200,result)
        if path in ('/api/account/email','/api/account/password'):
            user=self.session(db,csrf=True)
            db.execute('BEGIN IMMEDIATE')
            now=int(time.time());key='account:'+user['id']
            db.execute('DELETE FROM login_attempts WHERE created_at<?',(now-300,))
            if db.execute('SELECT count(*) FROM login_attempts WHERE username=? AND ip=?',(key,self.client_address[0])).fetchone()[0]>=5:
                raise RequestError(429,'原密码尝试次数过多，请5分钟后重试')
            current=body.get('currentPassword')
            saved=user['password_hash']
            if not isinstance(current,str) or len(current)>128 or not hmac.compare_digest(password_hash(current,saved.split(':')[0]),saved):
                db.execute('INSERT INTO login_attempts VALUES (?,?,?)',(key,self.client_address[0],now));db.commit()
                raise RequestError(401,'原密码不正确')
            if path.endswith('/email'):account.save_email(db,user,body.get('email'))
            else:account.save_password(db,user,body,password_hash)
            db.execute('DELETE FROM login_attempts WHERE username=? AND ip=?',(key,self.client_address[0]))
            db.execute('DELETE FROM sessions WHERE user_id=?',(user['id'],))
            updated=db.execute('SELECT * FROM users WHERE id=?',(user['id'],)).fetchone()
            return self.login_session(db,updated)
        if path == '/api/history/import':
            user=self.session(db,boss=True,csrf=True)
            return self.send_result(200,history.import_data(db,user,body))
        if path in ('/api/data/legacy-archive','/api/data/legacy-original'):
            user=self.session(db,boss=True,csrf=True)
            operation=legacy.archive if path.endswith('legacy-archive') else legacy.original
            return self.send_result(200,operation(db,user,body))
        if path == '/api/data/legacy-preview':
            user=self.session(db,boss=True,csrf=True)
            return self.send_result(200,legacy.preview(db,user,body.get('data')))
        if path == '/api/data/check':
            user = self.session(db, boss=True, csrf=True)
            db.execute('BEGIN')
            return self.send_result(200, diagnostics.inspect(db,user,self.server.proof_root))
        if path == '/api/backup/download':
            user = self.session(db, boss=True, csrf=True)
            with tempfile.TemporaryDirectory(dir=Path(self.server.db_path).resolve().parent) as temporary:
                archive = Path(temporary) / 'backup.zip'
                backup.create_backup(self.server.db_path, archive)
                self.audit(db, user['id'], 'backup.export', 'workspace', '老板下载完整备份')
                db.commit()
                with archive.open('rb') as source:
                    self.send_response(200)
                    self.send_header('Content-Type', 'application/zip')
                    self.send_header('Content-Length', str(archive.stat().st_size))
                    self.send_header('Content-Disposition', 'attachment; filename="studio-backup.zip"')
                    self.send_header('Cache-Control', 'no-store')
                    self.send_header('X-Content-Type-Options', 'nosniff')
                    self.end_headers()
                    while chunk := source.read(1024 * 1024):
                        self.wfile.write(chunk)
            return
        if path in ('/api/setup', '/api/register'):
            username, password, name = self.credentials(body)
            encoded = password_hash(password)
            db.execute('BEGIN IMMEDIATE')
            exists = db.execute('SELECT 1 FROM users LIMIT 1').fetchone()
            if path == '/api/setup' and exists:
                raise RequestError(409, '老板账号已初始化，请直接登录')
            if path == '/api/register' and not exists:
                raise RequestError(409, '请先由老板初始化测试系统')
            if not account.email_available(db,username):
                raise RequestError(409,'这个账号或邮箱已被使用')
            role, status = ('boss', 'approved') if path == '/api/setup' else ('employee', 'pending')
            user_id = 'usr_' + secrets.token_hex(8)
            db.execute('INSERT INTO users VALUES (?,?,?,?,?,?,?)',
                       (user_id, username, name, encoded, role, status, int(time.time())))
            self.audit(db, user_id, 'account.setup' if role == 'boss' else 'account.register', user_id, '本机测试初始化' if role == 'boss' else '员工自主注册', after={'name':name,'status':status,'role':role})
            user = db.execute('SELECT * FROM users WHERE id=?', (user_id,)).fetchone()
            return self.login_session(db, user)
        if path == '/api/login':
            username = str(body.get('username', '')).strip().lower()[:80]
            password = body.get('password', '')
            if not isinstance(password, str) or len(password) > 128:
                raise RequestError(400, '账号或密码无效')
            now = int(time.time())
            db.execute('BEGIN IMMEDIATE')
            db.execute('DELETE FROM login_attempts WHERE created_at<?', (now - 300,))
            attempts = db.execute('SELECT COUNT(*) FROM login_attempts WHERE username=? AND ip=?', (username, self.client_address[0])).fetchone()[0]
            if attempts >= 5:
                raise RequestError(429, '尝试次数过多，请5分钟后重试')
            user = db.execute('''SELECT u.* FROM users u LEFT JOIN account_profiles p ON p.user_id=u.id
                                 WHERE u.username=? COLLATE NOCASE OR p.email=? COLLATE NOCASE''',(username,username)).fetchone()
            saved = user['password_hash'] if user else '00' * 16 + ':' + '00' * 32
            if not hmac.compare_digest(password_hash(password, saved.split(':')[0]), saved):
                db.execute('INSERT INTO login_attempts VALUES (?,?,?)', (username, self.client_address[0], now))
                db.commit()
                raise RequestError(401, '账号或密码不正确')
            db.execute('DELETE FROM login_attempts WHERE username=? AND ip=?', (username, self.client_address[0]))
            return self.login_session(db, user)
        if path == '/api/logout':
            self.session(db, approved=False, csrf=True)
            cookie = SimpleCookie(self.headers.get('Cookie', ''))['studio_session'].value
            db.execute('DELETE FROM sessions WHERE token_hash=?', (hashlib.sha256(cookie.encode()).hexdigest(),))
            db.commit()
            return self.send_result(200, {'ok': True}, 'studio_session=; HttpOnly; SameSite=Strict; Path=/api; Max-Age=0')
        if path == '/api/finance/month-fee':
            user=self.session(db,boss=True,csrf=True)
            result=finance.save_month_fee(db,user,body)
            db.commit()
            return self.send_result(200,result)
        if path in ('/api/finance/save','/api/finance/void'):
            user=self.session(db,boss=True,csrf=True)
            result=finance.mutate(db,user,body,path.rsplit('/',1)[1])
            db.commit()
            return self.send_result(200,result)
        if path == '/api/chat/send':
            user=self.session(db,csrf=True)
            result=chat.send(db,user,body)
            db.commit()
            return self.send_result(200,result)
        if path in ('/api/exchanges/create','/api/exchanges/respond'):
            user=self.session(db,csrf=True)
            result=(exchanges.create if path.endswith('/create') else exchanges.respond)(db,user,body)
            db.commit()
            return self.send_result(200,result)
        if path in ('/api/grabbing/save','/api/grabbing/close','/api/grabbing/claim'):
            user=self.session(db,csrf=True)
            result={'save':grabbing.save,'close':grabbing.close,'claim':grabbing.claim}[path.rsplit('/',1)[1]](db,user,body)
            db.commit()
            return self.send_result(200,result)
        if path in ('/api/settlement/confirm','/api/settlement/publish','/api/settlement/cancel','/api/settlement/pay','/api/settlement/void-payment'):
            user=self.session(db,boss=True,csrf=True)
            result=settlement.mutate(db,user,body,path.rsplit('/',1)[1])
            db.commit()
            return self.send_result(200,result)
        if path in ('/api/payroll/settings','/api/payroll/inputs','/api/payroll/generate'):
            user=self.session(db,boss=True,csrf=True)
            result={'settings':payroll.save_setting,'inputs':payroll.save_inputs,'generate':payroll.generate}[path.rsplit('/',1)[1]](db,user,body)
            db.commit()
            return self.send_result(200,result)
        if path == '/api/work/start':
            user=self.session(db,csrf=True)
            result=handoff.start(db,user,body)
            db.commit()
            return self.send_result(200,result)
        if path in ('/api/review/shop','/api/review/business'):
            user=self.session(db,boss=True,csrf=True)
            result=(review.save_shop if path.endswith('/shop') else review.check_business)(db,user,body)
            db.commit()
            return self.send_result(200,result)
        if path == '/api/business/save':
            user=self.session(db,csrf=True)
            result=business.save(db,user,body)
            db.commit()
            return self.send_result(200,result)
        if path == '/api/proofs/save-batch':
            user=self.session(db,csrf=True)
            result=proofs.save_batch(db,user,body)
            db.commit()
            return self.send_result(200,result)
        if path == '/api/proofs/save':
            user=self.session(db,csrf=True)
            result=proofs.save(db,user,body)
            db.commit()
            return self.send_result(200,result)
        actor = self.session(db, boss=True, csrf=True)
        reason = body.get('reason')
        if not isinstance(reason, str) or not 1 <= len(reason.strip()) <= 500:
            raise RequestError(400, '请填写操作原因（1至500字）')
        reason = reason.strip()
        if path in ('/api/schedules/create','/api/schedules/update','/api/schedules/cancel'):
            target_id,before,after=scheduling.save(db,actor,path.rsplit('/',1)[1],body,reason)
            self.audit(db,actor['id'],'schedule.'+path.rsplit('/',1)[1],target_id,reason,before,after)
        elif path == '/api/staff/records-admin':
            db.execute('BEGIN IMMEDIATE')
            target=db.execute('SELECT * FROM users WHERE id=?',(body.get('id'),)).fetchone()
            enabled=body.get('enabled')
            if not target or target['role']=='boss' or target['status']!='approved' or type(enabled) is not bool:
                raise RequestError(400,'请选择已通过审核的员工及有效权限')
            before=handoff.is_manager(db,target)
            if enabled:
                db.execute('INSERT OR IGNORE INTO record_admins VALUES (?)',(target['id'],))
            else:
                db.execute('DELETE FROM record_admins WHERE user_id=?',(target['id'],))
            self.audit(db,actor['id'],'staff.records-admin',target['id'],reason,{'enabled':before},{'enabled':enabled})
        elif path == '/api/staff/update':
            db.execute('BEGIN IMMEDIATE')
            target = db.execute(f'SELECT {PUBLIC_USER} FROM users WHERE id=?', (body.get('id'),)).fetchone()
            if not target:
                raise RequestError(404, '员工不存在')
            if target['role'] == 'boss':
                raise RequestError(403, '此入口不能变更老板账号')
            status = body.get('status')
            transitions = {'pending': {'approved','rejected'}, 'approved': {'disabled'}, 'rejected': {'approved'}, 'disabled': {'approved'}}
            if status not in transitions[target['status']]:
                raise RequestError(409, '员工状态已变化，请刷新后重试')
            db.execute('UPDATE users SET status=? WHERE id=?', (status, target['id']))
            if status != 'approved':
                db.execute('DELETE FROM sessions WHERE user_id=?', (target['id'],))
            self.audit(db, actor['id'], 'staff.status', target['id'], reason, public_user(target), {'status':status})
        elif path in ('/api/shops/create', '/api/shops/update'):
            db.execute('BEGIN IMMEDIATE')
            name = str(body.get('name', '')).strip()
            note = str(body.get('note', '')).strip()
            if not 1 <= len(name) <= 40 or len(note) > 200:
                raise RequestError(400, '店名需为1至40字，备注最多200字')
            if path.endswith('create'):
                target_id = 'shop_' + secrets.token_hex(8)
                before = None
                db.execute('INSERT INTO shops VALUES (?,?,?,?,?)', (target_id, name, note, 'active', int(time.time())))
            else:
                target_id = body.get('id')
                target = db.execute('SELECT * FROM shops WHERE id=?', (target_id,)).fetchone()
                if not target:
                    raise RequestError(404, '店铺不存在')
                before = dict(target)
                status = body.get('status', target['status'])
                if status not in ('active', 'inactive'):
                    raise RequestError(400, '店铺状态无效')
                db.execute('UPDATE shops SET name=?,note=?,status=? WHERE id=?', (name,note,status,target_id))
            after = dict(db.execute('SELECT * FROM shops WHERE id=?', (target_id,)).fetchone())
            self.audit(db, actor['id'], 'shop.create' if before is None else 'shop.update', target_id, reason, before, after)
        else:
            raise RequestError(404, '接口不存在')
        db.commit()
        self.send_result(200, {'ok': True})

    def static_file(self):
        path = urlsplit(self.path).path
        if path in ('/', '/portal', '/portal/'):
            file = ROOT / 'index.html'
        elif path in ('/legacy', '/legacy/'):
            if path == '/legacy':
                self.send_response(302)
                self.send_header('Location', '/legacy/')
                self.end_headers()
                return
            file = ROOT.parent / 'index.html'
        elif path.startswith('/legacy/assets/'):
            file = (ROOT.parent / path.removeprefix('/legacy/')).resolve()
            if not file.is_relative_to(ROOT.parent / 'assets') or file.suffix not in ('.js', '.css', '.png', '.svg'):
                raise RequestError(404, '文件不存在')
        elif path.startswith('/portal/assets/') or path.startswith('/assets/'):
            relative = path.removeprefix('/portal/').lstrip('/')
            file = (ROOT / relative).resolve()
            if not file.is_relative_to(ROOT / 'assets') or file.suffix not in ('.js','.css','.png','.svg'):
                raise RequestError(404, '文件不存在')
        else:
            raise RequestError(404, '文件不存在')
        if not file.is_file():
            raise RequestError(404, '文件不存在')
        payload = file.read_bytes()
        self.send_response(200)
        content_type = mimetypes.guess_type(file.name)[0] or 'application/octet-stream'
        self.send_header('Content-Type', content_type + ('; charset=utf-8' if file.suffix in ('.html','.js','.css') else ''))
        self.send_header('Content-Length', str(len(payload)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('X-Frame-Options', 'DENY')
        self.send_header('Referrer-Policy', 'same-origin')
        self.send_header('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'")
        self.end_headers()
        self.wfile.write(payload)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='小小工作室本机测试服务')
    parser.add_argument('--port', type=int, default=8780)
    parser.add_argument('--db', type=Path, default=ROOT / '.local' / 'development.sqlite3')
    args = parser.parse_args()
    service = PortalServer(('127.0.0.1', args.port), args.db)
    print(f'本机测试环境：http://127.0.0.1:{service.server_port}/portal/\n数据文件：{args.db}\n按 Ctrl+C 停止。', flush=True)
    try:
        service.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        service.server_close()
