import json
import unittest
from contextlib import closing
import test_portal_accounts as accounts


class AccountSettingsTest(unittest.TestCase):
    setUp=accounts.AccountsTest.setUp
    tearDown=accounts.AccountsTest.tearDown
    employee=accounts.AccountsTest.employee

    def imported(self,count=1):
        data={'version':6,'shops':[],'employees':[{'id':'old'+str(i),'name':'员工'+str(i),'status':'在职'} for i in range(count)],'shifts':[],'daily':[]}
        status,result=self.boss.request('/api/history/import',{'data':data,'name':'员工备份.json'})
        self.assertEqual(status,200,result)
        digest=result['digest']
        status,result=self.boss.request('/api/staff/import-history',{'digest':digest})
        self.assertEqual(status,200,result)
        return digest,result

    def signed_in_imported(self):
        digest,result=self.imported();person=result['employees'][0]
        client=accounts.Client(self.server.server_port)
        self.assertEqual(client.request('/api/login',{'username':person['email'],'password':person['password']})[0],200)
        return client,person

    def test_eleven_unique_accounts_password_hashes_and_idempotency(self):
        digest,result=self.imported(11)
        self.assertEqual(result['createdCount'],11)
        self.assertEqual(len({r['email'] for r in result['employees']}),11)
        self.assertEqual(len({r['password'] for r in result['employees']}),11)
        for row in result['employees']:
            client=accounts.Client(self.server.server_port)
            status,login=client.request('/api/login',{'username':row['email'],'password':row['password']})
            self.assertEqual(status,200);self.assertEqual(login['user']['role'],'employee')
            self.assertEqual(client.request('/api/history')[0],403)
        repeated=self.boss.request('/api/staff/import-history',{'digest':digest})[1]
        self.assertEqual((repeated['createdCount'],repeated['existingCount']),(0,11))
        self.assertTrue(all(r['password'] is None for r in repeated['employees']))
        with closing(accounts.portal.connect(self.db_path)) as db:
            dump='\n'.join(db.iterdump())
            self.assertEqual(db.execute('SELECT count(*) FROM users').fetchone()[0],12)
            for row in result['employees']:self.assertNotIn(row['password'],dump)

    def test_change_password_keeps_current_session_revokes_others_and_preserves_identity(self):
        client,person=self.signed_in_imported()
        other=accounts.Client(client.port);other.request('/api/login',{'username':person['email'],'password':person['password']})
        new='Changed-password-2026'
        status,result=client.request('/api/account/password',{'currentPassword':person['password'],'newPassword':new,'confirmPassword':new,'id':self.owner['id'],'role':'boss'})
        self.assertEqual(status,200,result)
        self.assertEqual(result['user']['id'],person['id']);self.assertEqual(result['user']['role'],'employee')
        self.assertEqual(client.request('/api/me')[0],200);self.assertEqual(other.request('/api/me')[0],401)
        stranger=accounts.Client(client.port)
        self.assertEqual(stranger.request('/api/login',{'username':person['email'],'password':person['password']})[0],401)
        self.assertEqual(stranger.request('/api/login',{'username':person['email'],'password':new})[0],200)

    def test_email_change_retires_old_email_normalizes_and_keeps_id(self):
        client,person=self.signed_in_imported()
        status,result=client.request('/api/account/email',{'email':' New.Employee@work.example ','currentPassword':person['password']})
        self.assertEqual(status,200,result)
        self.assertEqual(result['user']['username'],'new.employee@work.example')
        self.assertEqual(client.request('/api/account')[1]['email'],'new.employee@work.example')
        stranger=accounts.Client(client.port)
        self.assertEqual(stranger.request('/api/login',{'username':person['email'],'password':person['password']})[0],401)
        status,login=stranger.request('/api/login',{'username':'NEW.EMPLOYEE@work.example','password':person['password']})
        self.assertEqual(status,200);self.assertEqual(login['user']['id'],person['id'])

    def test_employee_and_boss_password_minimum_is_eight(self):
        employee,_ = self.employee(approved=True)
        for client in (employee,self.boss):
            with self.subTest(role='boss' if client is self.boss else 'employee'):
                body = {'currentPassword':accounts.PASSWORD,'newPassword':'1234567','confirmPassword':'1234567'}
                self.assertEqual(client.request('/api/account/password', body)[0],400)
                self.assertEqual(client.request('/api/account/password', body | {'newPassword':'12345678','confirmPassword':'12345678'})[0],200)

    def test_plain_username_kept_as_alias_and_email_cannot_collide_with_registration(self):
        status,result=self.boss.request('/api/account/email',{'email':'owner@work.example','currentPassword':accounts.PASSWORD})
        self.assertEqual(status,200,result);self.assertEqual(result['user']['username'],'owner')
        alias=accounts.Client(self.server.server_port)
        self.assertEqual(alias.request('/api/login',{'username':'owner@work.example','password':accounts.PASSWORD})[0],200)
        self.assertEqual(alias.request('/api/register',{'name':'冒用','username':'owner@work.example','password':accounts.PASSWORD})[0],409)
        employee,_=self.employee(approved=True)
        self.assertEqual(employee.request('/api/account/email',{'email':'OWNER@work.example','currentPassword':accounts.PASSWORD})[0],409)

    def test_current_password_rate_limit_csrf_and_validation(self):
        client,person=self.signed_in_imported()
        body={'currentPassword':person['password'],'email':'next@work.example'}
        self.assertEqual(client.request('/api/account/email',body,{'X-CSRF-Token':'bad'})[0],403)
        self.assertEqual(client.request('/api/account/email',body,{'Origin':'https://bad.example'})[0],403)
        self.assertEqual(accounts.Client(client.port).request('/api/account')[0],401)
        self.assertEqual(client.request('/api/account/email',body|{'email':'invalid'})[0],400)
        self.assertEqual(client.request('/api/account/password',{'currentPassword':person['password'],'newPassword':'short','confirmPassword':'short'})[0],400)
        self.assertEqual(client.request('/api/account/password',{'currentPassword':person['password'],'newPassword':'Long-enough-password','confirmPassword':'Different-password'})[0],400)
        for _ in range(5):self.assertEqual(client.request('/api/account/email',body|{'currentPassword':'wrong'})[0],401)
        self.assertEqual(client.request('/api/account/email',body)[0],429)
        self.assertEqual(client.request('/api/account')[0],200)

    def test_import_owner_only_and_transaction_failure_rolls_back(self):
        client,_=self.employee(approved=True)
        self.assertEqual(client.request('/api/staff/import-history',{'digest':'x'})[0],403)
        data={'version':6,'employees':[{'id':'e','name':'同名员工'}],'shops':[],'shifts':[],'daily':[]}
        digest=self.boss.request('/api/history/import',{'data':data,'name':'x'})[1]['digest']
        with closing(accounts.portal.connect(self.db_path)) as db:
            before=list(db.iterdump())
            db.execute("CREATE TRIGGER fail_profile BEFORE INSERT ON account_profiles BEGIN SELECT RAISE(ABORT,'test'); END");db.commit()
        self.assertEqual(self.boss.request('/api/staff/import-history',{'digest':digest})[0],409)
        with closing(accounts.portal.connect(self.db_path)) as db:
            db.execute('DROP TRIGGER fail_profile');db.commit()
            self.assertEqual(before,list(db.iterdump()))
