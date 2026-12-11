"""三轮抢班真实HTTP回归；独立数据库，模拟服务端开放时间。"""
import concurrent.futures
import copy
import secrets
import time
import unittest
from datetime import datetime, timedelta
from unittest.mock import patch
from contextlib import closing
import test_portal_accounts as accounts
import grabbing


class GrabbingTest(unittest.TestCase):
    setUp = accounts.AccountsTest.setUp
    tearDown = accounts.AccountsTest.tearDown
    employee = accounts.AccountsTest.employee

    def fixture(self,quota=2,capacity=2):
        self.now=int(time.time())
        self.employee_client,self.user=self.employee(approved=True)
        for name in ('店A','店B'):
            self.assertEqual(self.boss.request('/api/shops/create',{'name':name,'reason':'测试准备'})[0],200)
        self.shops=[s['id'] for s in self.boss.request('/api/shops')[1]['rows']]
        self.day=(datetime.now(grabbing.TZ)+timedelta(days=3)).date().isoformat()
        fmt=lambda t:datetime.fromtimestamp(t,grabbing.TZ).strftime('%Y-%m-%dT%H:%M')
        body={'name':'三轮测试','startDate':self.day,'endDate':self.day,'reason':'准备抢班',
              'rounds':[{'quota':quota,'opens':fmt(self.now+300+i*1200),'closes':fmt(self.now+900+i*1200)} for i in range(3)],
              'cells':[{'date':self.day,'shopId':shop,'slot':slot,'capacity':capacity} for shop in self.shops for slot in grabbing.scheduling.SLOTS]}
        status,result=self.boss.request('/api/grabbing/save',body)
        self.assertEqual(status,200,result)
        self.plan_id=result['id']
        self.plan=self.boss.request('/api/grabbing')[1]['plans'][0]
        self.open=self.plan['rounds'][0]['opensAt']
        return body

    def claim(self,client=None,shops=None,slot='evening',**extra):
        body={'requestId':secrets.token_hex(16),'planId':self.plan_id,'version':1,'date':self.day,'slot':slot,'shopIds':shops or self.shops,**extra}
        return (client or self.employee_client).request('/api/grabbing/claim',body)

    def test_permissions_and_no_sensitive_fields(self):
        self.fixture()
        self.assertEqual(accounts.Client(self.server.server_port).request('/api/grabbing')[0],401)
        for action in ('save','close'):
            self.assertEqual(self.employee_client.request('/api/grabbing/'+action,{'reason':'越权'})[0],403)
        with patch('grabbing.time.time',return_value=self.open+1):
            self.assertEqual(self.claim(client=self.boss)[0],403)
            self.assertEqual(self.claim()[0],200)
        plan=self.employee_client.request('/api/grabbing')[1]['plans'][0]
        self.assertNotIn('history',plan)
        self.assertNotIn('employeeId',str(plan))
        self.assertNotIn('scheduleId',str(plan))

    def test_multishop_quota_and_merge_with_manual_schedule(self):
        self.fixture(quota=1)
        self.assertEqual(self.boss.request('/api/schedules/create',{'date':self.day,'slot':'evening','employeeId':self.user['id'],'shopIds':self.shops[:1],'reason':'老板先排'})[0],200)
        with patch('grabbing.time.time',return_value=self.open+1):
            self.assertEqual(self.claim(shops=self.shops[1:])[0],200)
            self.assertEqual(self.claim(slot='morning')[0],409)
            plan=self.employee_client.request('/api/grabbing')[1]['plans'][0]
        self.assertEqual(plan['used'],[1,0,0])
        cells=[c for c in plan['cells'] if c['slot']=='evening']
        self.assertEqual([c['used'] for c in cells],[0,1])
        rows=self.employee_client.request('/api/schedules?date='+self.day)[1]['rows']
        self.assertEqual(len(rows),1)
        self.assertEqual(set(rows[0]['shopIds']),set(self.shops))

    def test_cross_round_add_shop_counts_once_and_no_late_night_limits(self):
        self.fixture(quota=1)
        with patch('grabbing.time.time',return_value=self.open):
            self.assertEqual(self.claim(shops=self.shops[:1])[0],200)
        with patch('grabbing.time.time',return_value=self.plan['rounds'][1]['opensAt']):
            self.assertEqual(self.claim(shops=self.shops[1:])[0],200)
            self.assertEqual(self.claim(slot='overnight')[0],200)
            self.assertEqual(self.claim(slot='morning')[0],409)
            self.assertEqual(self.employee_client.request('/api/grabbing')[1]['plans'][0]['used'],[1,1,0])

    def test_start_end_gap_and_third_round_end(self):
        self.fixture()
        for timestamp in (self.open-1,self.plan['rounds'][0]['closesAt'],self.plan['rounds'][2]['closesAt']):
            with patch('grabbing.time.time',return_value=timestamp):
                self.assertEqual(self.claim()[0],409)
        with patch('grabbing.time.time',return_value=self.open):
            self.assertEqual(self.claim()[0],200)

    def test_idempotent_retry_and_payload_conflict(self):
        self.fixture()
        key=secrets.token_hex(16)
        with patch('grabbing.time.time',return_value=self.open+1):
            first=self.claim(requestId=key)
            self.assertEqual(first[0],200)
            self.assertEqual(self.claim(requestId=key),first)
            self.assertEqual(self.claim(requestId=key,slot='morning')[0],409)
        with closing(accounts.portal.connect(self.db_path)) as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM grab_units').fetchone()[0],1)
            self.assertEqual(db.execute('SELECT COUNT(*) FROM schedule_history').fetchone()[0],1)

    def test_concurrent_last_place_only_one_employee_wins(self):
        self.fixture(capacity=1)
        other,_=self.employee('other',approved=True)
        with patch('grabbing.time.time',return_value=self.open+1):
            with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
                results=list(pool.map(lambda client:self.claim(client=client)[0],[self.employee_client,other]))
            self.assertEqual(sorted(results),[200,409])
            plan=self.employee_client.request('/api/grabbing')[1]['plans'][0]
            self.assertTrue(all(c['used']==1 for c in plan['cells'] if c['slot']=='evening'))

    def test_concurrent_same_employee_cannot_exceed_quota(self):
        self.fixture(quota=1)
        def submit(slot):
            client=accounts.Client(self.server.server_port)
            client.cookie,client.csrf=self.employee_client.cookie,self.employee_client.csrf
            return self.claim(client=client,slot=slot)[0]
        with patch('grabbing.time.time',return_value=self.open+1):
            with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
                self.assertEqual(sorted(pool.map(submit,['morning','evening'])),[200,409])

    def test_multishop_failure_is_atomic_and_zero_capacity(self):
        body=self.fixture(capacity=1)
        body.update(id=self.plan_id,version=1)
        body['cells'][4+2]['capacity']=0
        self.assertEqual(self.boss.request('/api/grabbing/save',body)[0],200)
        with patch('grabbing.time.time',return_value=self.open+1):
            self.assertEqual(self.claim(version=2)[0],409)
        self.assertEqual(self.employee_client.request('/api/schedules?date='+self.day)[1]['rows'],[])

    def test_update_version_close_history_and_persistence(self):
        body=self.fixture()
        body.update(id=self.plan_id,version=1)
        self.assertEqual(self.boss.request('/api/grabbing/save',body)[0],200)
        self.assertEqual(self.boss.request('/api/grabbing/save',body)[0],409)
        with patch('grabbing.time.time',return_value=self.open+1):
            body['version']=2
            self.assertEqual(self.boss.request('/api/grabbing/save',body)[0],409)
            self.assertEqual(self.claim(version=2)[0],200)
            self.assertEqual(self.boss.request('/api/grabbing/close',{'id':self.plan_id,'version':2,'reason':'停止抢班'})[0],200)
            self.assertEqual(self.claim(slot='morning',version=3)[0],409)
        accounts.portal.initialize(self.db_path)
        p=self.boss.request('/api/grabbing')[1]['plans'][0]
        self.assertTrue(p['closed'])
        self.assertEqual(p['history'][0]['reason'],'停止抢班')
        self.assertEqual(len(self.employee_client.request('/api/schedules?date='+self.day)[1]['rows']),1)

    def test_boss_cancel_releases_claim_capacity_and_quota(self):
        self.fixture(quota=1,capacity=1)
        with patch('grabbing.time.time',return_value=self.open+1):
            self.assertEqual(self.claim()[0],200)
            shift=self.boss.request('/api/schedules?date='+self.day)[1]['rows'][0]
            self.assertEqual(self.boss.request('/api/schedules/cancel',{**shift,'reason':'取消安排'})[0],200)
            self.assertEqual(self.employee_client.request('/api/grabbing')[1]['plans'][0]['used'],[0,0,0])
            self.assertEqual(self.claim()[0],200)

    def test_plan_validation_and_overlap(self):
        original=self.fixture()
        for change in ({'name':''},{'rounds':[]},{'cells':[]},{'startDate':'bad'},
                       {'rounds':[{**r,'quota':True} for r in original['rounds']]},
                       {'cells':[original['cells'][0]]*2}):
            with self.subTest(change=change):
                self.assertEqual(self.boss.request('/api/grabbing/save',{**original,**change})[0],400)
        bad=copy.deepcopy(original)
        bad['rounds'][1]['opens']=bad['rounds'][0]['opens']
        self.assertEqual(self.boss.request('/api/grabbing/save',bad)[0],400)
        self.assertEqual(self.boss.request('/api/grabbing/save',original)[0],409)

    def test_disabled_shop_employee_and_started_schedule(self):
        self.fixture()
        self.assertEqual(self.boss.request('/api/shops/update',{'id':self.shops[0],'name':'店A','status':'inactive','reason':'停用店铺'})[0],200)
        with patch('grabbing.time.time',return_value=self.open+1):
            self.assertEqual(self.claim()[0],409)
            self.assertEqual(self.claim(shops=self.shops[1:])[0],200)
        with closing(accounts.portal.connect(self.db_path)) as db:
            db.execute('UPDATE schedules SET work_started=1');db.commit()
        with patch('grabbing.time.time',return_value=self.open+1):
            self.assertEqual(self.claim()[0],409)
        self.assertEqual(self.boss.request('/api/staff/update',{'id':self.user['id'],'status':'disabled','reason':'停用员工'})[0],200)
        self.assertEqual(self.employee_client.request('/api/grabbing')[0],401)


if __name__=='__main__':
    unittest.main(verbosity=2)
