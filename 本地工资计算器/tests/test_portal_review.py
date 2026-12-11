import concurrent.futures
import unittest
import uuid
from contextlib import closing

import test_portal_accounts as accounts
import test_portal_business as entries
import test_portal_proofs as materials


class ReviewTest(unittest.TestCase):
    setUp=accounts.AccountsTest.setUp
    tearDown=accounts.AccountsTest.tearDown
    employee=accounts.AccountsTest.employee
    fixture=entries.BusinessTest.fixture
    create=entries.BusinessTest.create
    context=entries.BusinessTest.context
    entry=entries.BusinessTest.entry
    raw=entries.BusinessTest.raw
    upload=materials.ProofsTest.upload
    body=materials.ProofsTest.body

    def detail(self,shift):
        status,data=self.boss.request('/api/review?shiftId='+shift['id'])
        self.assertEqual(status,200,data)
        return data

    def save_materials(self,client,shift,shop):
        for phase in ('start','end'):
            image=self.upload(client,shift,shop,phase)
            self.assertEqual(client.request('/api/proofs/save',self.body(shift,shop,image,phase))[0],200)

    def shop_body(self,shift,shop,action='confirm',**overrides):
        data=next(s for s in self.detail(shift)['shops'] if s['id']==shop)
        return {'shiftId':shift['id'],'shopId':shop,'action':action,
                'version':data['review']['version'],'proofVersions':data['currentProofVersions'],
                'startAmount':'100.00','endAmount':'250.25','reason':'按截图核对',
                'requestId':str(uuid.uuid4()),**overrides}

    def check_body(self,row,action='confirm',**overrides):
        return {'entryId':row['id'],'version':row['version'],'action':action,'reason':'金额截图及归属一致',
                'requestId':str(uuid.uuid4()),**overrides}

    def test_boss_only_and_csrf(self):
        client,other,source,_,shops=self.context()
        for actor in (client,other):
            self.assertEqual(actor.request('/api/review?shiftId='+source['id'])[0],403)
            self.assertEqual(actor.request('/api/review?date=2026-11-25')[0],403)
            self.assertEqual(actor.request('/api/review/shop',{})[0],403)
            self.assertEqual(actor.request('/api/review/business',{})[0],403)
        self.assertEqual(self.boss.request('/api/review/shop',{},headers={'X-CSRF-Token':'wrong'})[0],403)
        self.assertEqual(accounts.Client(client.port).request('/api/review?date=2026-11-25')[0],401)

    def test_draft_validation_zero_and_missing_proofs(self):
        _,_,source,_,shops=self.context()
        body=self.shop_body(source,shops[0],action='draft',startAmount='0',endAmount=None)
        self.assertEqual(self.boss.request('/api/review/shop',body)[0],200)
        row=self.detail(source)['shops'][0]['review']
        self.assertEqual((row['startAmount'],row['endAmount'],row['status']),(0,None,'pending'))
        self.assertEqual(self.boss.request('/api/review/shop',self.shop_body(source,shops[0]))[0],400)
        for amount in ('-1','1.001','NaN','Infinity','1000000000',True):
            self.assertEqual(self.boss.request('/api/review/shop',self.shop_body(source,shops[0],action='draft',startAmount=amount))[0],400)
        self.assertEqual(self.boss.request('/api/review/shop',self.shop_body(source,shops[0],action='draft',reason=''))[0],400)
        with closing(accounts.portal.connect(self.db_path)) as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM wages').fetchone()[0],0)

    def test_shop_confirmation_independent_and_persistent(self):
        client,_,source,_,shops=self.context()
        for shop in shops:
            self.save_materials(client,source,shop)
        first=self.shop_body(source,shops[0],startAmount='300',endAmount='0')
        self.assertEqual(self.boss.request('/api/review/shop',first)[0],200)
        data=self.detail(source)
        self.assertFalse(data['ready'])
        self.assertEqual(data['shops'][1]['review']['status'],'pending')
        self.assertEqual(self.boss.request('/api/review/shop',self.shop_body(source,shops[1]))[0],200)
        accounts.portal.initialize(self.db_path)
        data=self.detail(source)
        self.assertTrue(data['ready'])
        self.assertEqual(data['shops'][0]['review']['endAmount'],0)
        self.assertEqual(data['shops'][0]['history'][0]['actorName'],'测试老板')

    def test_proof_change_invalidates_only_affected_shop_and_stale_editor(self):
        client,_,source,_,shops=self.context()
        for shop in shops:
            self.save_materials(client,source,shop)
            self.assertEqual(self.boss.request('/api/review/shop',self.shop_body(source,shop))[0],200)
        stale=self.shop_body(source,shops[0])
        proof=next(p for p in client.request('/api/proofs?shiftId='+source['id'])[1]['rows'] if p['shopId']==shops[0] and p['phase']=='start')
        update=self.body(source,shops[0],proof['mainFile'],version=proof['version'],reason='补充说明',note='新备注')
        self.assertEqual(client.request('/api/proofs/save',update)[0],200)
        data=self.detail(source)
        self.assertFalse(data['ready'])
        self.assertEqual([s['review']['status'] for s in data['shops']],['pending','checked'])
        self.assertEqual(data['shops'][0]['review']['startAmount'],100)
        self.assertIn('重新核对',data['shops'][0]['history'][0]['reason'])
        self.assertEqual(self.boss.request('/api/review/shop',stale)[0],409)
        stale['version']=data['shops'][0]['review']['version']
        stale['requestId']=str(uuid.uuid4())
        self.assertEqual(self.boss.request('/api/review/shop',stale)[0],409)

    def test_business_check_edit_reset_and_history(self):
        client,_,source,_,shops=self.context()
        body=self.entry(client,source,shops[0])
        row=client.request('/api/business/save',body)[1]['entry']
        self.assertEqual(self.boss.request('/api/review/business',self.check_body(row))[0],200)
        checked=self.detail(source)['business'][0]
        self.assertEqual(checked['checkedStatus'],'confirmed')
        self.assertEqual(client.request('/api/business/save',{**body,'version':1,'reason':'旧版本','requestId':str(uuid.uuid4())})[0],409)
        result=client.request('/api/business/save',{**body,'version':checked['version'],'reason':'更正金额','amount':'40','requestId':str(uuid.uuid4())})
        self.assertEqual(result[0],200,result)
        changed=self.detail(source)['business'][0]
        self.assertEqual(changed['checkedStatus'],'pending')
        self.assertEqual(changed['firstSubmittedAt'],row['firstSubmittedAt'])
        self.assertEqual(len(changed['reviewHistory']),2)
        self.assertEqual(changed['reviewHistory'][0]['before']['amount'],30.25)
        self.assertEqual(changed['reviewHistory'][0]['after']['amount'],40)
        self.assertEqual(self.boss.request('/api/review/business',self.check_body(changed))[0],200)
        checked=self.detail(source)['business'][0]
        self.assertEqual(self.boss.request('/api/review/business',self.check_body(checked,'reset'))[0],200)
        self.assertEqual(self.detail(source)['business'][0]['checkedStatus'],'pending')

    def test_concurrent_idempotency_and_conflicts(self):
        client,_,source,_,shops=self.context()
        self.save_materials(client,source,shops[0])
        body=self.shop_body(source,shops[0])
        def submit(_):
            actor=accounts.Client(client.port)
            actor.cookie,actor.csrf=self.boss.cookie,self.boss.csrf
            return actor.request('/api/review/shop',body)
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            results=list(pool.map(submit,range(2)))
        self.assertTrue(all(r[0]==200 for r in results),results)
        self.assertEqual(len(self.detail(source)['shops'][0]['history']),1)
        self.assertEqual(self.boss.request('/api/review/shop',{**body,'endAmount':'999'})[0],409)
        self.assertEqual(self.boss.request('/api/review/shop',{**body,'requestId':str(uuid.uuid4())})[0],409)

    def test_historical_target_controls_readiness_and_no_salary_write(self):
        client,other,source,target,shops=self.context()
        for shift,actor in ((source,client),(target,other)):
            for shop in shops:
                self.save_materials(actor,shift,shop)
                self.assertEqual(self.boss.request('/api/review/shop',self.shop_body(shift,shop))[0],200)
        body=self.entry(client,source,shops[0],target=target)
        row=client.request('/api/business/save',body)[1]['entry']
        self.assertTrue(self.detail(source)['ready'])
        self.assertFalse(self.detail(target)['ready'])
        before=self.boss.request('/api/review?date=2026-11-24')[1]['rows'][0]
        self.assertEqual(before['pendingBusiness'],1)
        self.assertEqual(self.boss.request('/api/review/business',self.check_body(row))[0],200)
        self.assertTrue(self.detail(target)['ready'])
        self.assertEqual(self.boss.request('/api/staff/update',{'id':target['employeeId'],'status':'disabled','reason':'测试离职'})[0],200)
        self.assertTrue(self.detail(target)['ready'])
        self.assertIn(other.request('/api/me')[0],(401,403))
        with closing(accounts.portal.connect(self.db_path)) as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM wages').fetchone()[0],0)


if __name__=='__main__':
    unittest.main()
