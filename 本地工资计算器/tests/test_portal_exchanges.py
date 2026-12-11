"""退班/转班/换班真实接口回归；所有账号及数据库均为独立测试数据。"""
import concurrent.futures
import json
import secrets
import time
import unittest
from contextlib import closing
from datetime import datetime,timedelta
from unittest.mock import patch
from types import SimpleNamespace
import test_portal_accounts as accounts
import grabbing


class ExchangesTest(unittest.TestCase):
    setUp=accounts.AccountsTest.setUp
    tearDown=accounts.AccountsTest.tearDown
    employee=accounts.AccountsTest.employee

    def fixture(self):
        self.a,self.ua=self.employee('alice',approved=True)
        self.b,self.ub=self.employee('bob',approved=True)
        self.c,self.uc=self.employee('carol',approved=True)
        for name in ('店A','店B','店C'):
            self.assertEqual(self.boss.request('/api/shops/create',{'name':name,'reason':'测试准备'})[0],200)
        self.shops=[s['id'] for s in self.boss.request('/api/shops')[1]['rows']]
        self.day=(datetime.now(grabbing.TZ)+timedelta(days=3)).date().isoformat()
        self.later=(datetime.now(grabbing.TZ)+timedelta(days=4)).date().isoformat()

    def schedule(self,user,shops=None,day=None,slot='evening'):
        day=day or self.day
        status,result=self.boss.request('/api/schedules/create',{'date':day,'slot':slot,'employeeId':user['id'],'shopIds':shops or self.shops[:2],'reason':'测试排班'})
        self.assertEqual(status,200,result)
        return next(s for s in self.boss.request('/api/schedules?date='+day)[1]['rows'] if s['employeeId']==user['id'] and s['slot']==slot)

    def rows(self,client,day=None):return client.request('/api/schedules?date='+(day or self.day))[1]['rows']

    def create(self,source,kind='transfer',ids=None,target=None,client=None,**extra):
        body={'requestId':secrets.token_hex(16),'kind':kind,'sourceId':source['id'],'sourceVersion':source['version'],
              'shopIds':ids or source['shopIds'],'recipientId':self.ub['id'],'reason':'员工申请调整',**extra}
        if target:body.update(targetId=target['id'],targetVersion=target['version'],targetShopIds=extra.get('targetShopIds',target['shopIds']))
        return (client or self.a).request('/api/exchanges/create',body)

    def respond(self,result,action='accept',client=None,**extra):
        return (client or self.b).request('/api/exchanges/respond',{'requestId':secrets.token_hex(16),'id':result['id'],'version':1,'action':action,'reason':'对方确认处理',**extra})

    def grab(self,client,shops=None,slot='evening'):
        with patch('grabbing.time.time',return_value=self.opens+1):
            status,result=client.request('/api/grabbing/claim',{'requestId':secrets.token_hex(16),'planId':self.plan_id,'version':1,'date':self.day,'slot':slot,'shopIds':shops or self.shops[:2]})
        self.assertEqual(status,200,result)
        return next(s for s in self.rows(client) if s['slot']==slot)

    def plan(self,capacity=2):
        now=int(time.time());fmt=lambda t:datetime.fromtimestamp(t,grabbing.TZ).strftime('%Y-%m-%dT%H:%M')
        body={'name':'额度验证','startDate':self.day,'endDate':self.day,'reason':'测试设置',
              'rounds':[{'quota':1,'opens':fmt(now+300+i*1200),'closes':fmt(now+900+i*1200)} for i in range(3)],
              'cells':[{'date':self.day,'slot':slot,'shopId':s,'capacity':capacity} for s in self.shops for slot in grabbing.scheduling.SLOTS]}
        status,result=self.boss.request('/api/grabbing/save',body);self.assertEqual(status,200,result)
        self.plan_id=result['id'];self.opens=self.a.request('/api/grabbing')[1]['plans'][0]['rounds'][0]['opensAt']

    def test_partial_withdraw_immediate_preserves_other_shop_and_history(self):
        self.fixture();s=self.schedule(self.ua)
        status,result=self.create(s,kind='withdraw',ids=s['shopIds'][:1])
        self.assertEqual((status,result['status']),(200,'completed'))
        row=self.rows(self.a)[0];self.assertEqual(row['shopIds'],s['shopIds'][1:])
        self.assertEqual(self.b.request('/api/exchanges')[1]['rows'],[])
        self.assertEqual(self.boss.request('/api/exchanges')[1]['rows'][0]['status'],'completed')
        self.assertEqual(len(self.a.request('/api/schedules?date='+self.day)[1]['history']),2)

    def test_transfer_pending_then_only_recipient_accepts(self):
        self.fixture();s=self.schedule(self.ua)
        status,result=self.create(s,ids=s['shopIds'][:1]);self.assertEqual(status,200)
        self.assertEqual(self.rows(self.a)[0]['shopIds'],s['shopIds']);self.assertEqual(self.rows(self.b),[])
        self.assertEqual(self.respond(result,client=self.c)[0],403)
        self.assertEqual(self.respond(result,client=self.a)[0],403)
        self.assertEqual(self.respond(result,client=self.boss)[0],403)
        self.assertEqual(self.respond(result)[0],200)
        self.assertEqual(self.rows(self.a)[0]['shopIds'],s['shopIds'][1:]);self.assertEqual(self.rows(self.b)[0]['shopIds'],s['shopIds'][:1])

    def test_merge_destination_without_duplicate_schedule(self):
        self.fixture();s=self.schedule(self.ua,shops=self.shops[:1]);t=self.schedule(self.ub,shops=self.shops[1:2])
        status,result=self.create(s);self.assertEqual(status,200)
        self.assertEqual(self.respond(result)[0],200)
        self.assertEqual(self.rows(self.a),[])
        self.assertEqual(self.rows(self.b)[0]['id'],t['id']);self.assertEqual(set(self.rows(self.b)[0]['shopIds']),set(self.shops[:2]))

    def test_reject_cancel_and_duplicate_pending_leave_schedule_unchanged(self):
        self.fixture();s=self.schedule(self.ua)
        _,r=self.create(s)
        self.assertEqual(self.create(s,kind='withdraw')[0],409)
        self.assertEqual(self.respond(r,action='reject')[0],200)
        self.assertEqual(self.respond(r)[0],409)
        _,r=self.create(s)
        self.assertEqual(self.respond(r,action='cancel',client=self.b)[0],403)
        self.assertEqual(self.respond(r,action='cancel',client=self.a)[0],200)
        self.assertEqual(self.rows(self.a)[0]['version'],s['version'])

    def test_partial_swap_different_dates(self):
        self.fixture();s=self.schedule(self.ua);t=self.schedule(self.ub,shops=self.shops[1:],day=self.later,slot='overnight')
        _,r=self.create(s,kind='swap',ids=s['shopIds'][:1],target=t,targetShopIds=t['shopIds'][:1])
        self.assertEqual(self.respond(r)[0],200)
        self.assertEqual(self.rows(self.a)[0]['shopIds'],s['shopIds'][1:])
        self.assertEqual(self.rows(self.a,self.later)[0]['shopIds'],t['shopIds'][:1])
        self.assertEqual(self.rows(self.b)[0]['shopIds'],s['shopIds'][:1])
        self.assertEqual(self.rows(self.b,self.later)[0]['shopIds'],t['shopIds'][1:])

    def test_started_or_time_boundary_blocks_create_and_accept(self):
        self.fixture();s=self.schedule(self.ua)
        timestamp=datetime.fromisoformat(s['startsAt']).timestamp()
        with patch('exchanges.time',SimpleNamespace(time=lambda:timestamp)):self.assertEqual(self.create(s)[0],409)
        _,r=self.create(s)
        with closing(accounts.portal.connect(self.db_path)) as db:
            db.execute('UPDATE schedules SET work_started=1 WHERE id=?',(s['id'],));db.commit()
        status,result=self.respond(r);self.assertEqual((status,result['status']),(200,'invalid'))
        self.assertEqual(self.rows(self.a)[0]['shopIds'],s['shopIds']);self.assertEqual(self.rows(self.b),[])

    def test_stale_source_and_target_versions_are_not_overwritten(self):
        self.fixture();s=self.schedule(self.ua);t=self.schedule(self.ub,day=self.later)
        _,r=self.create(s,kind='swap',target=t)
        self.assertEqual(self.boss.request('/api/schedules/update',{**t,'shopIds':self.shops[:1],'reason':'老板修改目标'})[0],200)
        self.assertTrue(self.a.request('/api/exchanges')[1]['rows'][0]['stale'])
        self.assertEqual(self.respond(r)[1]['status'],'invalid')
        self.assertEqual(self.rows(self.a)[0]['version'],s['version'])

    def test_idempotence_concurrent_confirmation_only_once(self):
        self.fixture();s=self.schedule(self.ua);_,r=self.create(s)
        def submit(_):
            c=accounts.Client(self.server.server_port);c.cookie,c.csrf=self.b.cookie,self.b.csrf
            return self.respond(r,client=c)[0]
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:self.assertEqual(sorted(pool.map(submit,range(2))),[200,409])
        self.assertEqual(len(self.rows(self.b)),1)
        accounts.portal.initialize(self.db_path)
        self.assertEqual(self.a.request('/api/exchanges')[1]['rows'][0]['status'],'completed')

    def test_retry_of_creation_and_confirmation_returns_saved_result(self):
        self.fixture();s=self.schedule(self.ua);key=secrets.token_hex(16)
        first=self.create(s,requestId=key);self.assertEqual(self.create(s,requestId=key),first)
        self.assertEqual(self.create(s,kind='withdraw',requestId=key)[0],409)
        response_key=secrets.token_hex(16);result=self.respond(first[1],requestId=response_key)
        self.assertEqual(self.respond(first[1],requestId=response_key),result)

    def test_permissions_targets_and_private_fields(self):
        self.fixture();s=self.schedule(self.ua);self.schedule(self.ub,day=self.later)
        self.assertEqual(accounts.Client(self.server.server_port).request('/api/exchanges')[0],401)
        self.assertEqual(self.create(s,client=self.c)[0],403)
        self.assertEqual(self.create(s,client=self.boss)[0],403)
        _,r=self.create(s)
        self.assertEqual(self.c.request('/api/exchanges')[1]['rows'],[])
        data=self.a.request('/api/exchanges')[1]
        self.assertEqual(set(data['people'][0]),{'id','name'})
        self.assertNotIn('username',json.dumps(data));self.assertNotIn('ratePercent',json.dumps(data))
        result=self.a.request('/api/exchanges/targets?recipientId='+self.ub['id'])[1]['rows']
        self.assertEqual(len(result),1)
        self.assertNotIn('wage',json.dumps(result))

    def test_quota_partial_and_full_transfer_recipient_free_but_seat_occupied(self):
        self.fixture();self.plan(capacity=1);s=self.grab(self.a)
        _,r=self.create(s,ids=s['shopIds'][:1]);self.assertEqual(self.respond(r)[0],200)
        self.assertEqual(self.a.request('/api/grabbing')[1]['plans'][0]['used'],[1,0,0])
        self.assertEqual(self.b.request('/api/grabbing')[1]['plans'][0]['used'],[0,0,0])
        s=self.rows(self.a)[0];_,r=self.create(s);self.assertEqual(self.respond(r)[0],200)
        self.assertEqual(self.a.request('/api/grabbing')[1]['plans'][0]['used'],[0,0,0])
        plan=self.b.request('/api/grabbing')[1]['plans'][0]
        self.assertEqual([c['used'] for c in plan['cells'] if c['slot']=='evening'],[1,1,0])
        with patch('grabbing.time.time',return_value=self.opens+1):
            status,_=self.c.request('/api/grabbing/claim',{'requestId':secrets.token_hex(16),'planId':self.plan_id,'version':1,'date':self.day,'slot':'evening','shopIds':self.shops[:1]})
            self.assertEqual(status,409)
        # 不重复扣接班人额度，其仍可正常抢另一个班。
        self.grab(self.b,slot='morning')

    def test_withdraw_frees_quota_and_capacity_and_reclaim_no_double_seats(self):
        self.fixture();self.plan(capacity=1);s=self.grab(self.a)
        self.assertEqual(self.create(s,kind='withdraw',ids=s['shopIds'][:1])[0],200)
        self.assertEqual(self.a.request('/api/grabbing')[1]['plans'][0]['used'],[1,0,0])
        self.grab(self.a,shops=s['shopIds'][:1])
        self.assertTrue(all(c['used']<=1 for c in self.a.request('/api/grabbing')[1]['plans'][0]['cells']))
        s=self.rows(self.a)[0];self.assertEqual(self.create(s,kind='withdraw')[0],200)
        self.assertEqual(self.a.request('/api/grabbing')[1]['plans'][0]['used'],[0,0,0]);self.grab(self.c)

    def test_same_slot_swap_seats_move_once_and_quota_returned(self):
        self.fixture();self.plan(capacity=2)
        s=self.grab(self.a,shops=self.shops[:1]);t=self.grab(self.b,shops=self.shops[1:2])
        _,r=self.create(s,kind='swap',target=t);self.assertEqual(self.respond(r)[0],200)
        for c in (self.a,self.b):
            plan=c.request('/api/grabbing')[1]['plans'][0]
            self.assertEqual(plan['used'],[0,0,0])
            self.assertEqual(next(cell for cell in plan['cells'] if cell['slot']=='evening' and cell['shopId']==self.shops[0])['used'],1)
            self.assertEqual(len(self.rows(c)),1)

    def test_invalid_shops_duplicate_destination_and_disabled_recipient(self):
        self.fixture();s=self.schedule(self.ua);self.schedule(self.ub,shops=s['shopIds'][:1])
        self.assertEqual(self.create(s)[0],409)
        self.assertEqual(self.create(s,kind='withdraw',shopIds=[])[0],400)
        self.assertEqual(self.create(s,kind='withdraw',shopIds=[self.shops[2]])[0],400)
        self.assertEqual(self.create(s,kind='withdraw',sourceVersion=True)[0],409)
        _,r=self.create(s,ids=s['shopIds'][1:])
        self.assertEqual(self.boss.request('/api/staff/update',{'id':self.ua['id'],'status':'disabled','reason':'停用申请人'})[0],200)
        self.assertEqual(self.respond(r)[1]['status'],'invalid')

    def test_legacy_claim_seat_migration_is_repeatable(self):
        self.fixture();self.plan();self.grab(self.a)
        with closing(accounts.portal.connect(self.db_path)) as db:
            db.execute('DELETE FROM grab_seats');db.execute('DELETE FROM grab_migrations');db.commit()
        accounts.portal.initialize(self.db_path);accounts.portal.initialize(self.db_path)
        with closing(accounts.portal.connect(self.db_path)) as db:self.assertEqual(db.execute('SELECT COUNT(*) FROM grab_seats').fetchone()[0],2)
        self.assertEqual(self.a.request('/api/grabbing')[1]['plans'][0]['used'],[1,0,0])


if __name__=='__main__':unittest.main(verbosity=2)
