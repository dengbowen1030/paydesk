import concurrent.futures
import unittest
import uuid
from contextlib import closing

import test_portal_accounts as accounts
import test_portal_review as review_tests


class PayrollTest(unittest.TestCase):
    setUp=accounts.AccountsTest.setUp
    tearDown=accounts.AccountsTest.tearDown
    employee=review_tests.ReviewTest.employee
    fixture=review_tests.ReviewTest.fixture
    create=review_tests.ReviewTest.create
    raw=review_tests.ReviewTest.raw
    upload=review_tests.ReviewTest.upload
    body=review_tests.ReviewTest.body
    entry=review_tests.ReviewTest.entry
    detail=review_tests.ReviewTest.detail
    shop_body=review_tests.ReviewTest.shop_body
    check_body=review_tests.ReviewTest.check_body
    save_materials=review_tests.ReviewTest.save_materials

    def ready_context(self):
        client,user,shops=self.fixture()
        shift=self.create(user,shops,'2026-11-25','evening')
        self.ready_shift(client,shift,shops)
        return client,user,shops,shift

    def ready_shift(self,client,shift,shops,ends=('300','200')):
        for shop,end in zip(shops,ends):
            self.save_materials(client,shift,shop)
            self.assertEqual(self.boss.request('/api/review/shop',self.shop_body(shift,shop,startAmount='0',endAmount=end))[0],200)

    def unit(self,shift):
        status,data=self.boss.request('/api/payroll?shiftId='+shift['id'])
        self.assertEqual(status,200,data)
        return data

    def settings(self,kind,key,value,version=0):
        body={'kind':kind,'targetId':key,'version':version,'reason':'明确计薪参数','requestId':str(uuid.uuid4()),
              'ratePercent' if kind=='rate' else 'adAmount':value}
        return self.boss.request('/api/payroll/settings',body)

    def inputs(self,shift,rate='40',ad='30'):
        body={'shiftId':shift['id'],'bookingShopId':shift['shopIds'][0],'ratePercent':rate,'adAmount':ad,'version':self.unit(shift)['inputs']['version'],
              'reason':'确认本班独立参数','requestId':str(uuid.uuid4())}
        self.assertEqual(self.boss.request('/api/payroll/inputs',body)[0],200)

    def generate_body(self,shift):
        unit=self.unit(shift)
        return {'shiftId':shift['id'],'sourceHash':unit['sourceHash'],'inputVersion':unit['inputs']['version'],
                'latestRevision':unit['latestRevision'],'reason':'资料和参数核对无误','requestId':str(uuid.uuid4())}

    def generate(self,shift):
        result=self.boss.request('/api/payroll/generate',self.generate_body(shift))
        self.assertEqual(result[0],200,result)
        return result[1]

    def test_merge_six_categories_apply_rate_and_ad_once_170(self):
        client,user,shops,shift=self.ready_context()
        for kind,amount in [('refund','60'),('transfer','80'),('usedDeposit','50'),('deposit','40'),('cost','20'),('afterSales','10')]:
            body={**self.entry(client,shift,shops[0],kind),'amount':amount}
            row=client.request('/api/business/save',body)[1]['entry']
            self.assertEqual(self.boss.request('/api/review/business',self.check_body(row))[0],200)
        self.inputs(shift)
        calc=self.unit(shift)['calculation']
        self.assertEqual((calc['differenceCents'],calc['baseCents'],calc['adCents']),(50000,50000,3000))
        self.assertEqual(self.generate(shift)['amount'],170)
        frozen=self.unit(shift)['history'][0]['snapshot']
        self.assertEqual(len(frozen['source']['shops']),2)
        self.assertEqual(len(frozen['source']['entries']),6)
        self.assertEqual(frozen['calculation']['formulaId'],'merged_shift_v1')
        self.assertEqual(client.request('/api/wages?month=2026-11')[1],{'month':'2026-11','amount':0.0,'available':False})
        with closing(accounts.portal.connect(self.db_path)) as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM wages').fetchone()[0],0)

    def test_staff_and_records_admin_cannot_access_or_spoof_amount(self):
        client,user,shops,shift=self.ready_context()
        self.assertEqual(self.boss.request('/api/staff/records-admin',{'id':user['id'],'enabled':True,'reason':'只读管理员'})[0],200)
        for path in ('/api/payroll?date=2026-11-25','/api/payroll?shiftId='+shift['id'],'/api/payroll/settings'):
            self.assertEqual(client.request(path)[0],403)
        for path in ('/api/payroll/settings','/api/payroll/inputs','/api/payroll/generate'):
            self.assertEqual(client.request(path,{})[0],403)
        self.inputs(shift)
        body={**self.generate_body(shift),'amount':9999,'baseCents':999999,'ratePercent':100}
        self.assertEqual(self.boss.request('/api/payroll/generate',body)[1]['amount'],170)
        self.assertEqual(self.boss.request('/api/payroll/inputs',{},headers={'X-CSRF-Token':'wrong'})[0],403)

    def test_no_invented_defaults_and_settings_validation(self):
        _,user,_,shift=self.ready_context()
        unit=self.unit(shift)
        self.assertFalse(unit['inputsSaved'])
        self.assertIsNone(unit['inputs']['ratePercent'])
        self.assertIsNone(unit['inputs']['adAmount'])
        self.assertIsNone(unit['calculation'])
        self.assertEqual(self.boss.request('/api/payroll/generate',self.generate_body(shift))[0],409)
        for value in ('-1','100.01','1.001','NaN',True):
            self.assertEqual(self.settings('rate',user['id'],value)[0],400)
        for value in ('-1','1.001','Infinity',''):
            self.assertEqual(self.settings('default','evening',value)[0],400)
        self.assertEqual(self.settings('rate',user['id'],'0')[0],200)
        self.assertEqual(self.settings('default','evening','0')[0],200)
        self.assertEqual(self.settings('rate',user['id'],'50')[0],409)
        self.assertEqual(self.unit(shift)['inputs']['ratePercent'],0)

    def test_global_rate_or_default_changes_never_change_existing_unit(self):
        _,user,shops,shift=self.ready_context()
        self.assertEqual(self.settings('rate',user['id'],'40')[0],200)
        self.assertEqual(self.settings('default','evening','30')[0],200)
        self.inputs(shift)
        self.generate(shift)
        self.assertEqual(self.settings('rate',user['id'],'80',1)[0],200)
        self.assertEqual(self.settings('default','evening','100',1)[0],200)
        unit=self.unit(shift)
        self.assertEqual((unit['inputs']['ratePercent'],unit['inputs']['adAmount']),(40,30))
        self.assertFalse(unit['stale'])
        self.assertEqual(unit['history'][0]['amount'],170)
        later=self.create(user,shops,'2026-11-26','evening')
        self.assertEqual((self.unit(later)['inputs']['ratePercent'],self.unit(later)['inputs']['adAmount']),(80,100))

    def test_unit_override_requires_explicit_recalculation_and_preserves_old(self):
        _,_,_,shift=self.ready_context()
        self.inputs(shift);self.generate(shift)
        self.inputs(shift,rate='50',ad='20')
        unit=self.unit(shift)
        self.assertTrue(unit['stale'])
        self.assertEqual(unit['history'][0]['amount'],170)
        self.assertEqual(self.generate(shift)['amount'],230)
        unit=self.unit(shift)
        self.assertEqual([h['amount'] for h in unit['history']],[230,170])
        self.assertEqual(unit['history'][1]['snapshot']['calculation']['rateBp'],4000)
        self.assertEqual(len(unit['inputHistory']),2)

    def test_new_business_needs_review_then_regenerate(self):
        client,_,shops,shift=self.ready_context()
        self.inputs(shift);self.generate(shift)
        row=client.request('/api/business/save',{**self.entry(client,shift,shops[0]),'amount':'30'})[1]['entry']
        unit=self.unit(shift)
        self.assertTrue(unit['stale'])
        self.assertIsNone(unit['calculation'])
        self.assertEqual(unit['history'][0]['amount'],170)
        self.assertEqual(self.boss.request('/api/payroll/generate',self.generate_body(shift))[0],409)
        self.boss.request('/api/review/business',self.check_body(row))
        self.assertEqual(self.generate(shift)['amount'],158)

    def test_proof_edit_invalidates_ready_but_not_frozen_values(self):
        client,_,shops,shift=self.ready_context()
        self.inputs(shift);self.generate(shift)
        proof=client.request('/api/proofs?shiftId='+shift['id'])[1]['rows'][0]
        changed=self.body(shift,proof['shopId'],proof['mainFile'],proof['phase'],version=1,reason='补充备注')
        self.assertEqual(client.request('/api/proofs/save',changed)[0],200)
        self.assertTrue(self.unit(shift)['stale'])
        self.assertEqual(self.boss.request('/api/payroll/generate',self.generate_body(shift))[0],409)
        old=self.unit(shift)['history'][0]['snapshot']['source']['shops']
        self.assertTrue(all(p['version']==1 for s in old for p in s['proofs']))
        self.assertEqual(self.unit(shift)['history'][0]['amount'],170)

    def test_historical_refund_affects_target_and_departed_history_survives(self):
        client,_,shops,source=self.ready_context()
        other,person=self.employee('historical-owner',approved=True)
        target=self.create(person,shops,'2026-11-24','morning')
        self.ready_shift(other,target,shops)
        for shift in (source,target):self.inputs(shift);self.generate(shift)
        row=client.request('/api/business/save',{**self.entry(client,source,shops[0],target=target),'amount':'30'})[1]['entry']
        self.assertFalse(self.unit(source)['stale'])
        self.assertTrue(self.unit(target)['stale'])
        self.assertEqual(self.boss.request('/api/review/business',self.check_body(row))[0],200)
        self.assertEqual(self.generate(target)['amount'],158)
        self.boss.request('/api/staff/update',{'id':person['id'],'status':'disabled','reason':'测试离职'})
        result=self.boss.request('/api/payroll?date=2026-11-24')[1]
        self.assertEqual(result['draftTotal'],158)
        self.assertEqual(result['rows'][0]['latest']['amount'],158)

    def test_final_half_cent_rounding_and_negative_kept(self):
        client,user,shops=self.fixture()
        shift=self.create(user,shops,'2026-11-25','evening')
        self.ready_shift(client,shift,shops,ends=('0.01','0'))
        self.inputs(shift,rate='50',ad='0')
        self.assertEqual(self.generate(shift)['amount'],0.01)
        self.inputs(shift,rate='50',ad='0.01')
        self.assertEqual(self.generate(shift)['amount'],-0.01)
        self.assertEqual(self.unit(shift)['history'][0]['snapshot']['calculation']['unroundedCents'],'-0.5')

    def test_concurrent_idempotency_and_stale_preview_conflict(self):
        client,_,_,shift=self.ready_context()
        self.inputs(shift)
        body=self.generate_body(shift)
        def run(_):
            actor=accounts.Client(client.port);actor.cookie,actor.csrf=self.boss.cookie,self.boss.csrf
            return actor.request('/api/payroll/generate',body)
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:results=list(pool.map(run,range(2)))
        self.assertTrue(all(r[0]==200 for r in results),results)
        self.assertEqual(len(self.unit(shift)['history']),1)
        self.assertEqual(self.boss.request('/api/payroll/generate',{**body,'requestId':str(uuid.uuid4())})[0],409)
        self.assertEqual(self.boss.request('/api/payroll/generate',{**body,'reason':'复用编号改内容'})[0],409)
        stale=self.generate_body(shift)
        self.inputs(shift,ad='31')
        self.assertEqual(self.boss.request('/api/payroll/generate',stale)[0],409)


    def test_monthly_ranking_latest_snapshot_multishop_negative_and_missing(self):
        client,user,shops,shift=self.ready_context()
        self.inputs(shift)
        self.generate(shift)
        self.inputs(shift,ad='20')
        self.generate(shift)
        other,employee=self.employee('rank-second',approved=True)
        second=self.create(employee,shops,'2026-11-25','afternoon')
        self.ready_shift(other,second,shops,ends=('0','0'))
        self.inputs(second,ad='20')
        self.generate(second)
        self.create(user,shops,'2026-11-26','evening')
        self.create(user,shops,'2026-10-25','evening')
        status,data=self.boss.request('/api/payroll/monthly?month=2026-11')
        self.assertEqual(status,200,data)
        self.assertEqual([r['amountCents'] for r in data['rows']],[18000,-2000])
        self.assertEqual(data['totalCents'],16000)
        self.assertEqual(len(data['rows'][0]['units']),2)
        self.assertEqual(data['rows'][0]['units'][0]['amountCents'],18000)
        self.assertEqual(len(data['rows'][0]['units'][0]['shopNames']),2)
        self.assertEqual((data['rows'][0]['shiftCount'],data['rows'][0]['draftCount'],data['missingCount']),(2,1,1))
        self.inputs(shift,ad='21')
        self.assertEqual(self.boss.request('/api/payroll/monthly?month=2026-11')[1]['staleCount'],1)
        self.assertEqual(self.boss.request('/api/staff/update',{'id':user['id'],'status':'disabled','reason':'保留历史工资'})[0],200)
        self.assertEqual(self.boss.request('/api/payroll/monthly?month=2026-11')[1]['totalCents'],16000)
        self.assertEqual(self.boss.request('/api/payroll/monthly?month=2026-12')[1]['totalCents'],0)

    def test_monthly_boss_only_and_month_validation(self):
        client,_=self.employee(approved=True)
        self.assertEqual(client.request('/api/payroll/monthly?month=2026-11')[0],403)
        self.assertEqual(accounts.Client(client.port).request('/api/payroll/monthly?month=2026-11')[0],401)
        for month in ('2026-13','0000-01','9999-12','invalid'):
            self.assertEqual(self.boss.request('/api/payroll/monthly?month='+month)[0],400)

    def test_diagnostics_detects_snapshot_amount_mismatch(self):
        _,_,_,shift=self.ready_context()
        self.inputs(shift)
        self.generate(shift)
        self.assertTrue(self.boss.request('/api/data/check',{})[1]['ok'])
        with closing(accounts.portal.connect(self.db_path)) as db:
            db.execute('UPDATE payroll_snapshots SET amount_cents=amount_cents+1 WHERE shift_id=?',(shift['id'],))
            db.commit()
        status,report=self.boss.request('/api/data/check',{})
        self.assertEqual(status,200,report)
        self.assertEqual(report['issueCount'],1)
        self.assertEqual(report['issues'][0]['kind'],'payroll')

    def test_booking_store_snapshot_and_boss_only_roster_zero_other_store(self):
        client,user,shops,shift=self.ready_context()
        self.inputs(shift);self.generate(shift)
        row=next(r for r in self.boss.request('/api/schedules/week?date=2026-11-25')[1]['rows'] if r['id']==shift['id'])
        self.assertEqual(row['wageDisplay']['bookingShopId'],shops[0])
        self.assertEqual(row['wageDisplay']['amountCents'],17000)
        employee=client.request('/api/schedules/week?date=2026-11-25')[1]['rows'][0]
        self.assertNotIn('wageDisplay',employee)
        body={'shiftId':shift['id'],'bookingShopId':shops[1],'ratePercent':'40','adAmount':'30','version':1,'reason':'改为另一家店记账','requestId':str(uuid.uuid4())}
        self.assertEqual(self.boss.request('/api/payroll/inputs',body)[0],200)
        self.assertTrue(self.unit(shift)['stale'])
        self.assertEqual(self.unit(shift)['history'][0]['snapshot']['inputs']['bookingShopId'],shops[0])
        self.generate(shift)
        self.assertEqual(self.unit(shift)['history'][0]['snapshot']['inputs']['bookingShopId'],shops[1])


if __name__=='__main__':unittest.main()
