import concurrent.futures
import unittest
from datetime import datetime
from unittest.mock import patch
from contextlib import closing

import test_portal_accounts as accounts
import test_portal_business as entries
import test_portal_proofs as materials


class HandoffTest(unittest.TestCase):
    setUp=accounts.AccountsTest.setUp
    tearDown=accounts.AccountsTest.tearDown
    employee=accounts.AccountsTest.employee
    fixture=entries.BusinessTest.fixture
    entry=entries.BusinessTest.entry
    raw=entries.BusinessTest.raw
    upload=materials.ProofsTest.upload
    body=materials.ProofsTest.body

    def create(self,user,shops,date,slot):
        self.assertEqual(self.boss.request('/api/schedules/create',{'employeeId':user['id'],'shopIds':shops,'date':date,'slot':slot,'reason':'测试排班'})[0],200)
        return next(s for s in self.boss.request('/api/schedules?date='+date)[1]['rows'] if s['employeeId']==user['id'] and s['slot']==slot)

    def setup_people(self,count=5):
        first,person,shops=self.fixture()
        people=[(first,person)]
        people.extend(self.employee('worker'+str(i),approved=True) for i in range(1,count))
        return [(client,user,self.create(user,shops,'2026-11-25','evening')) for client,user in people],shops

    def start(self,person,shops,at='2026-11-25T18:10:00+08:00'):
        with patch('handoff.time.time',return_value=datetime.fromisoformat(at).timestamp()):
            return person[0].request('/api/work/start',{'shiftId':person[2]['id'],'shopIds':shops})

    def records(self,client,date='2026-11-25'):
        return client.request('/api/records?date='+date)

    def test_four_distinct_people_and_replay_cannot_regain_access(self):
        people,shops=self.setup_people()
        self.assertEqual(self.records(people[0][0])[0],403)
        self.assertEqual(people[0][0].request('/api/records/access')[0],403)
        for p in people[:4]:
            self.assertEqual(self.start(p,shops[:1])[0],200)
        for p in people[:4]:
            self.assertEqual(self.records(p[0])[0],200)
            self.assertEqual(p[0].request('/api/records/access')[1]['shopIds'],sorted(shops[:1]))
        self.assertEqual(self.records(people[4][0])[0],403)
        self.assertEqual(self.start(people[4],shops[:1])[0],200)
        self.assertEqual(self.records(people[0][0])[0],403)
        self.assertEqual(self.start(people[0],shops[:1])[0],403)
        with closing(accounts.portal.connect(self.db_path)) as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM work_entries').fetchone()[0],5)
        self.assertEqual(len(self.records(people[4][0])[1]['accessMembers'][0]['people']),4)

    def test_each_shop_independent_and_cross_shop_data_redacted(self):
        people,shops=self.setup_people(2)
        self.assertEqual(self.start(people[0],shops[:1])[0],200)
        self.assertEqual(self.start(people[1],shops[1:])[0],200)
        main=self.upload(people[1][0],people[1][2],shops[1])
        self.assertEqual(people[1][0].request('/api/proofs/save',self.body(people[1][2],shops[1],main))[0],200)
        response=self.records(people[0][0])[1]
        self.assertEqual([s['id'] for s in response['shops']],shops[:1])
        self.assertTrue(all(s['shopIds']==shops[:1] for s in response['rows']))
        self.assertTrue(all(not b['proofs'] for b in response['bundles']))
        self.assertEqual(self.raw(people[0][0],'/api/proof-files/'+main)[0],403)

    def test_peer_read_only_files_revoked_but_own_history_retained(self):
        people,shops=self.setup_people()
        author=people[1]
        main=self.upload(author[0],author[2],shops[0])
        self.assertEqual(author[0].request('/api/proofs/save',self.body(author[2],shops[0],main))[0],200)
        body=self.entry(author[0],author[2],shops[0])
        self.assertEqual(author[0].request('/api/business/save',body)[0],200)
        for p in people[:4]:
            self.assertEqual(self.start(p,shops[:1])[0],200)
        viewer=people[0][0]
        draft=self.upload(author[0],author[2],shops[0],color='blue')
        self.assertEqual(self.raw(viewer,'/api/proof-files/'+draft)[0],403)
        self.assertEqual(self.raw(author[0],'/api/proof-files/'+draft)[0],200)
        self.assertEqual(self.raw(viewer,'/api/proof-files/'+main)[0],200)
        self.assertEqual(self.raw(viewer,'/api/business-files/'+body['files'][0])[0],200)
        self.assertEqual(self.raw(viewer,'/api/proof-files/'+body['files'][0])[0],404)
        bundle=next(b for b in self.records(viewer)[1]['bundles'] if b['shift']['id']==author[2]['id'])
        self.assertFalse(bundle['canOpenDetails'])
        self.assertFalse(bundle['business'][0]['canEdit'])
        self.assertNotIn('history',bundle['business'][0])
        self.assertEqual(viewer.request('/api/proofs?shiftId='+author[2]['id'])[0],403)
        self.assertEqual(viewer.request('/api/business/save',{**body,'version':1,'reason':'越权修改'})[0],403)
        self.start(people[4],shops[:1])
        self.assertEqual(self.records(viewer)[0],403)
        self.assertEqual(self.raw(viewer,'/api/proof-files/'+main)[0],403)
        self.assertEqual(self.raw(viewer,'/api/business-files/'+body['files'][0])[0],403)
        self.assertEqual(self.raw(author[0],'/api/proof-files/'+main)[0],200)

    def test_start_is_owner_only_in_shift_and_atomic(self):
        people,shops=self.setup_people(2)
        first,other=people
        self.assertEqual(self.start(first,shops,at='2026-11-25T17:59:59+08:00')[0],409)
        self.assertEqual(self.start(first,shops,at='2026-11-25T23:00:00+08:00')[0],409)
        self.assertEqual(self.start(first,[shops[0],'invalid'])[0],400)
        self.assertEqual(other[0].request('/api/work/start',{'shiftId':first[2]['id'],'shopIds':shops})[0],403)
        with closing(accounts.portal.connect(self.db_path)) as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM work_entries').fetchone()[0],0)
        self.assertEqual(self.start(first,shops)[0],200)
        self.assertEqual(self.start(first,shops,at='2026-11-25T23:10:00+08:00')[0],200)
        self.assertEqual(self.boss.request('/api/schedules/cancel',{**first[2],'version':1,'reason':'已上班不能取消'})[0],409)

    def test_admin_anytime_read_only_and_boss_only_assignment(self):
        people,shops=self.setup_people(2)
        viewer,author=people
        main=self.upload(author[0],author[2],shops[0])
        self.assertEqual(author[0].request('/api/proofs/save',self.body(author[2],shops[0],main))[0],200)
        grant={'id':viewer[1]['id'],'enabled':True,'reason':'授权记录查看'}
        self.assertEqual(viewer[0].request('/api/staff/records-admin',grant)[0],403)
        self.assertEqual(self.boss.request('/api/staff/records-admin',grant)[0],200)
        self.assertEqual(self.records(viewer[0])[0],200)
        self.assertEqual(self.raw(viewer[0],'/api/proof-files/'+main)[0],200)
        self.assertEqual(self.records(viewer[0],'2026-11-24')[0],200)
        self.assertEqual(viewer[0].request('/api/review?date=2026-11-25')[0],403)
        self.assertEqual(viewer[0].request('/api/wages?month=2026-11&employeeId='+author[1]['id'])[0],403)
        self.assertEqual(self.boss.request('/api/staff/records-admin',{**grant,'enabled':False})[0],200)
        self.assertEqual(self.records(viewer[0])[0],403)
        self.assertEqual(self.raw(viewer[0],'/api/proof-files/'+main)[0],403)
        self.assertEqual(self.records(self.boss)[0],200)

    def test_concurrent_repeat_start_no_duplicate_and_no_wages(self):
        people,shops=self.setup_people(1)
        with patch('handoff.time.time',return_value=datetime.fromisoformat('2026-11-25T18:10:00+08:00').timestamp()):
            def submit(_):
                client=accounts.Client(people[0][0].port)
                client.cookie,client.csrf=people[0][0].cookie,people[0][0].csrf
                return client.request('/api/work/start',{'shiftId':people[0][2]['id'],'shopIds':shops})
            with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
                result=list(pool.map(submit,range(2)))
        self.assertTrue(all(s[0]==200 for s in result),result)
        with closing(accounts.portal.connect(self.db_path)) as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM work_entries').fetchone()[0],2)
            self.assertEqual(db.execute('SELECT COUNT(*) FROM wages').fetchone()[0],0)

    def test_overnight_start_date_and_next_day_home_entry(self):
        client,user,shops=self.fixture()
        shift=self.create(user,shops,'2026-11-25','overnight')
        with patch('handoff.time.time',return_value=datetime.fromisoformat('2026-11-26T01:00:00+08:00').timestamp()),patch('scheduling.today_beijing',return_value='2026-11-26'):
            self.assertEqual(client.request('/api/work/start',{'shiftId':shift['id'],'shopIds':shops})[0],200)
            rows=client.request('/api/workspace')[1]['shifts']
            self.assertEqual(rows[0]['date'],'2026-11-25')
            self.assertTrue(rows[0]['canStartWork'])
        accounts.portal.initialize(self.db_path)
        self.assertEqual(self.records(client)[0],200)


if __name__=='__main__':
    unittest.main()
