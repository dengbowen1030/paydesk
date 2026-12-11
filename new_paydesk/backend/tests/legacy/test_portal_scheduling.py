import concurrent.futures
import json
import unittest
from contextlib import closing

import test_portal_accounts as accounts


class SchedulingTest(unittest.TestCase):
    setUp = accounts.AccountsTest.setUp
    tearDown = accounts.AccountsTest.tearDown
    employee = accounts.AccountsTest.employee

    def fixture(self):
        employee, user = self.employee(approved=True)
        for name in ('店A','店B'):
            self.assertEqual(self.boss.request('/api/shops/create', {'name':name,'reason':'测试准备'})[0],200)
        shops=[s['id'] for s in self.boss.request('/api/shops')[1]['rows']]
        return employee,user,shops

    def create(self, user, shops, date='2026-11-30', slot='overnight'):
        body={'date':date,'slot':slot,'employeeId':user['id'],'shopIds':shops,'reason':'测试安排'}
        self.assertEqual(self.boss.request('/api/schedules/create',body)[0],200)
        return self.boss.request('/api/schedules?date='+date)[1]['rows'][0]

    def test_multishop_overnight_and_tenant_filter(self):
        employee,user,shops=self.fixture()
        _,other=self.employee('other',approved=True)
        shift=self.create(user,shops)
        self.assertEqual(len(shift['shopIds']),2)
        self.assertEqual(shift['startsAt'],'2026-11-30T23:00:00+08:00')
        self.assertEqual(shift['endsAt'],'2026-12-01T06:00:00+08:00')
        self.assertEqual(employee.request('/api/schedules?date=2026-11-30')[1]['rows'][0]['employeeId'],user['id'])
        outsider=accounts.Client(self.server.server_port)
        outsider.request('/api/login',{'username':'other','password':accounts.PASSWORD})
        self.assertEqual(outsider.request('/api/schedules?date=2026-11-30')[1],{'rows':[],'history':[]})
        self.assertEqual(employee.request('/api/schedules/create',{'reason':'越权'})[0],403)

    def test_duplicate_rejected_and_add_shop_by_edit(self):
        _,user,shops=self.fixture()
        shift=self.create(user,shops[:1])
        payload={**shift,'reason':'新增第二家店','shopIds':shops}
        self.assertEqual(self.boss.request('/api/schedules/create',payload)[0],409)
        self.assertEqual(self.boss.request('/api/schedules/update',payload)[0],200)
        self.assertEqual(self.boss.request('/api/schedules/update',payload)[0],409)
        rows=self.boss.request('/api/schedules?date=2026-11-30')[1]['rows']
        self.assertEqual(len(rows),1)
        self.assertEqual(rows[0]['id'],shift['id'])
        self.assertEqual(len(rows[0]['shopIds']),2)

    def test_reassign_history_then_cancel_without_deletion(self):
        employee,user,shops=self.fixture()
        _,other=self.employee('replacement',approved=True)
        shift=self.create(user,shops)
        self.assertEqual(self.boss.request('/api/schedules/update',{**shift,'employeeId':other['id'],'reason':'改派员工'})[0],200)
        result=employee.request('/api/schedules?date=2026-11-30')[1]
        self.assertEqual(result['rows'],[])
        self.assertEqual(result['history'][0]['reason'],'改派员工')
        self.assertEqual(result['history'][0]['before']['employeeId'],user['id'])
        shift=self.boss.request('/api/schedules?date=2026-11-30')[1]['rows'][0]
        self.assertEqual(self.boss.request('/api/schedules/cancel',{**shift,'reason':'取消测试班'})[0],200)
        result=self.boss.request('/api/schedules?date=2026-11-30')[1]
        self.assertEqual(result['rows'],[])
        self.assertEqual(result['history'][0]['after']['status'],'cancelled')
        with closing(accounts.portal.connect(self.db_path)) as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM schedules').fetchone()[0],1)

    def test_move_date_keeps_original_history_and_persists(self):
        _,user,shops=self.fixture()
        shift=self.create(user,shops)
        self.assertEqual(self.boss.request('/api/schedules/update',{**shift,'date':'2026-12-07','reason':'调到下周'})[0],200)
        accounts.portal.initialize(self.db_path)
        self.assertEqual(self.boss.request('/api/schedules?date=2026-11-30')[1]['history'][0]['reason'],'调到下周')
        self.assertEqual(self.boss.request('/api/schedules?date=2026-12-07')[1]['rows'][0]['id'],shift['id'])

    def test_validation_and_started_business_guard(self):
        _,user,shops=self.fixture()
        base={'date':'2026-11-30','slot':'evening','employeeId':user['id'],'shopIds':shops,'reason':'测试'}
        for override in ({'date':'2026-02-30'},{'shopIds':[]},{'shopIds':[shops[0],shops[0]]},{'slot':'invalid'},{'reason':''}):
            self.assertEqual(self.boss.request('/api/schedules/create',{**base,**override})[0],400)
        shift=self.create(user,shops)
        with closing(accounts.portal.connect(self.db_path)) as db:
            db.execute('UPDATE schedules SET work_started=1 WHERE id=?',(shift['id'],))
            db.commit()
        for action in ('update','cancel'):
            self.assertEqual(self.boss.request('/api/schedules/'+action,{**shift,'reason':'不应直接修改'})[0],409)

    def test_concurrent_duplicate_only_one_success(self):
        _,user,shops=self.fixture()
        def submit(_):
            client=accounts.Client(self.server.server_port)
            client.cookie,client.csrf=self.boss.cookie,self.boss.csrf
            return client.request('/api/schedules/create',{'date':'2026-11-30','slot':'evening','employeeId':user['id'],'shopIds':shops,'reason':'并发测试'})[0]
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            results=list(pool.map(submit,range(2)))
        self.assertEqual(sorted(results),[200,409])

    def test_week_range_cross_month_and_employee_privacy(self):
        employee,user,shops=self.fixture()
        _,other=self.employee('other',approved=True)
        self.create(user,shops,date='2026-11-30')
        self.create(other,shops,date='2026-12-01',slot='morning')
        self.create(user,shops,date='2026-12-07',slot='evening')
        result=self.boss.request('/api/schedules/week?date=2026-12-02')[1]
        self.assertEqual((result['start'],result['end']),('2026-11-30','2026-12-06'))
        self.assertEqual(len(result['rows']),2)
        personal=employee.request('/api/schedules/week?date=2026-12-02')[1]
        self.assertEqual(len(personal['rows']),1)
        self.assertEqual(personal['rows'][0]['employeeId'],user['id'])
        self.assertEqual(self.boss.request('/api/schedules/week?date=bad')[0],400)

    def test_invalid_payloads_do_not_write_or_break_followup_requests(self):
        _,user,shops=self.fixture()
        base={'date':'2026-11-30','slot':'evening','employeeId':user['id'],'shopIds':shops,'reason':'测试'}
        for override in ({'employeeId':[]},{'employeeId':{}},
                         {'reason':None},{'reason':[]},{'reason':123},
                         {'date':'9999-12-31','slot':'overnight'}):
            with self.subTest(override=override):
                self.assertEqual(self.boss.request('/api/schedules/create',{**base,**override})[0],400)
        for action in ('update','cancel'):
            self.assertEqual(self.boss.request('/api/schedules/'+action,{**base,'id':[],'version':1})[0],400)
        self.assertEqual(self.boss.request('/api/schedules?date=2026-11-30')[1]['rows'],[])
        self.assertEqual(self.boss.request('/api/schedules?date=2026-11-30')[1]['history'],[])
        self.assertEqual(self.boss.request('/api/schedules/create',base)[0],200)

    def test_date_boundaries_return_validation_errors(self):
        self.assertEqual(self.boss.request('/api/schedules/week?date=9999-12-31')[0],400)
        self.assertEqual(self.boss.request('/api/schedules/week?date=0001-01-01')[0],200)
        _,user,shops=self.fixture()
        shift=self.create(user,shops,date='9999-12-31',slot='evening')
        self.assertEqual(shift['endsAt'],'9999-12-31T23:00:00+08:00')


if __name__=='__main__':
    unittest.main(verbosity=2)
