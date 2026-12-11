"""真实HTTP权限回归，所有数据保存在自动清理的临时目录。"""
import concurrent.futures
import http.client
import importlib.util
import json
import tempfile
import threading
import unittest
import sys
from contextlib import closing
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[2] / 'app' / 'domain'))
spec = importlib.util.spec_from_file_location('portal_server', Path(__file__).parents[2] / 'legacy_harness' / 'server.py')
portal = importlib.util.module_from_spec(spec)
spec.loader.exec_module(portal)
PASSWORD = 'Local-test-only-2026'


class Client:
    def __init__(self, port):
        self.port, self.cookie, self.csrf = port, '', ''

    def request(self, path, body=None, headers=None):
        connection = http.client.HTTPConnection('127.0.0.1', self.port, timeout=10)
        request_headers = {'Cookie':self.cookie, 'X-CSRF-Token':self.csrf}
        if body is not None:
            request_headers['Content-Type'] = 'application/json'
        request_headers.update(headers or {})
        connection.request('POST' if body is not None else 'GET', path,
                           json.dumps(body) if body is not None else None, request_headers)
        response = connection.getresponse()
        raw = response.read()
        if response.getheader('Set-Cookie'):
            self.cookie = response.getheader('Set-Cookie').split(';')[0]
        try:
            data = json.loads(raw)
        except (ValueError, UnicodeError):
            data = raw.decode('utf-8')
        if isinstance(data, dict) and data.get('csrf'):
            self.csrf = data['csrf']
        status = response.status
        connection.close()
        return status, data


class AccountsTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.db_path = Path(self.temp.name) / 'test.sqlite3'
        self.server = portal.PortalServer(('127.0.0.1', 0), self.db_path)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.boss = Client(self.server.server_port)
        status, result = self.boss.request('/api/setup', {'username':'owner','name':'测试老板','password':PASSWORD})
        self.assertEqual(status, 200)
        self.owner = result['user']

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join()
        self.temp.cleanup()

    def employee(self, username='employee', approved=False):
        client = Client(self.server.server_port)
        status, data = client.request('/api/register', {'username':username, 'password':PASSWORD, 'name':'同名员工', 'role':'boss','status':'approved'})
        self.assertEqual(status, 200)
        if approved:
            self.assertEqual(self.boss.request('/api/staff/update', {'id':data['user']['id'],'status':'approved','reason':'测试审核'})[0],200)
        return client, data['user']

    def test_registration_review_and_stable_ids(self):
        client, user = self.employee()
        self.assertEqual((user['role'],user['status']), ('employee','pending'))
        self.assertEqual(client.request('/api/workspace')[0],403)
        self.assertEqual(self.boss.request('/api/staff/update', {'id':user['id'],'status':'approved','reason':'核实身份'})[0],200)
        self.assertEqual(client.request('/api/me')[1]['user']['id'],user['id'])
        self.assertEqual(client.request('/api/workspace')[0],200)
        _, another = self.employee('second')
        self.assertNotEqual(user['id'],another['id'])
        self.assertEqual(Client(self.server.server_port).request('/api/setup', {'username':'attacker','name':'测试','password':PASSWORD})[0],409)

    def test_registration_password_minimum_is_eight(self):
        client = Client(self.server.server_port)
        body = {'username':'eightchars','name':'密码测试','password':'1234567'}
        self.assertEqual(client.request('/api/register', body)[0],400)
        status, result = client.request('/api/register', body | {'password':'12345678'})
        self.assertEqual(status,200,result)
        self.assertEqual(Client(self.server.server_port).request('/api/login', {'username':'eightchars','password':'12345678'})[0],200)

    def test_employee_cannot_read_or_mutate_management(self):
        client, user = self.employee(approved=True)
        for path in ('/api/staff','/api/shops','/api/audit'):
            self.assertEqual(client.request(path)[0],403)
        self.assertEqual(client.request('/api/staff/update', {'id':user['id'],'status':'approved','reason':'越权'})[0],403)
        self.assertEqual(client.request('/api/shops/create', {'name':'越权','reason':'越权'})[0],403)
        workspace = client.request('/api/workspace')[1]
        self.assertEqual(len(workspace['staff']),1)
        self.assertNotIn('password_hash',json.dumps(workspace))

    def test_employee_wages_only_own_amount_no_details(self):
        first, user = self.employee(approved=True)
        _, other = self.employee('another', approved=True)
        with closing(portal.connect(self.db_path)) as db:
            db.executemany('INSERT INTO wages VALUES (?,?,?,?,?)', [
                ('one',user['id'],'2026-11',17000,'{"rate":20,"refund":20}'),
                ('two',other['id'],'2026-11',99999,'{"rate":99}')])
            db.commit()
        status, result = first.request('/api/wages?month=2026-11')
        self.assertEqual(status,200)
        self.assertEqual(result,{'month':'2026-11','amount':170.0,'available':True})
        self.assertEqual(first.request('/api/wages?month=2026-11&employeeId='+other['id'])[0],403)
        self.assertEqual(len(self.boss.request('/api/wages?month=2026-11')[1]['rows']),2)
        self.assertEqual(first.request('/api/wages?month=2026-13')[0],400)

    def test_shop_persistence_audit_and_soft_disable(self):
        self.assertEqual(self.boss.request('/api/shops/create', {'name':'小满店','reason':'新增测试店铺'})[0],200)
        shop = self.boss.request('/api/shops')[1]['rows'][0]
        self.assertEqual(self.boss.request('/api/shops/update', {'id':shop['id'],'name':'新店名','status':'inactive','reason':'暂停经营'})[0],200)
        portal.initialize(self.db_path)
        self.assertEqual(self.boss.request('/api/shops')[1]['rows'][0]['id'],shop['id'])
        self.assertEqual(self.boss.request('/api/workspace')[1]['shops'],[])
        audit = self.boss.request('/api/audit')[1]['rows']
        self.assertEqual(audit[0]['reason'],'暂停经营')
        self.assertEqual(json.loads(audit[0]['before_json'])['name'],'小满店')

    def test_rejection_disabled_session_revocation_and_logout(self):
        client,user = self.employee(approved=True)
        self.assertEqual(self.boss.request('/api/staff/update', {'id':user['id'],'status':'disabled','reason':'暂停账号'})[0],200)
        self.assertEqual(client.request('/api/me')[0],401)
        self.assertEqual(client.request('/api/login', {'username':'employee','password':PASSWORD})[1]['user']['status'],'disabled')
        self.assertEqual(client.request('/api/workspace')[0],403)
        self.assertEqual(client.request('/api/logout',{})[0],200)
        self.assertEqual(client.request('/api/me')[0],401)

    def test_csrf_origin_static_and_auth_boundaries(self):
        self.assertEqual(Client(self.server.server_port).request('/api/staff')[0],401)
        self.assertEqual(self.boss.request('/api/shops/create', {'name':'店铺','reason':'测试'}, {'X-CSRF-Token':''})[0],403)
        self.assertEqual(self.boss.request('/api/shops/create', {'name':'店铺','reason':'测试'}, {'Origin':'https://untrusted.example'})[0],403)
        self.assertEqual(self.boss.request('/api/shops/create', {'name':'店铺'})[0],400)
        for path in ('/portal/server.py','/portal/.local/development.sqlite3','/portal/assets/../../server.py'):
            self.assertEqual(self.boss.request(path)[0],404)
        self.assertEqual(self.boss.request('/portal/')[0],200)

    def test_duplicate_registration_and_login_rate_limit(self):
        self.employee()
        self.assertEqual(Client(self.server.server_port).request('/api/register', {'username':'EMPLOYEE','name':'重复','password':PASSWORD})[0],409)
        stranger = Client(self.server.server_port)
        for _ in range(5):
            self.assertEqual(stranger.request('/api/login', {'username':'employee','password':'wrong-password'})[0],401)
        self.assertEqual(stranger.request('/api/login', {'username':'employee','password':'wrong-password'})[0],429)
        with closing(portal.connect(self.db_path)) as db:
            saved = db.execute("SELECT password_hash FROM users WHERE username='employee'").fetchone()[0]
        self.assertNotIn(PASSWORD,saved)

    def test_concurrent_review_is_one_transition(self):
        _,user=self.employee()
        def review(_):
            client=Client(self.server.server_port)
            client.cookie,client.csrf=self.boss.cookie,self.boss.csrf
            return client.request('/api/staff/update', {'id':user['id'],'status':'approved','reason':'并发审核'})[0]
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            results=list(pool.map(review,range(2)))
        self.assertEqual(sorted(results),[200,409])


if __name__=='__main__':
    unittest.main(verbosity=2)
