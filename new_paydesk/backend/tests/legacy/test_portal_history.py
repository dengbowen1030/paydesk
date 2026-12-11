import json
import unittest
from contextlib import closing
import test_portal_accounts as accounts


class HistoryTest(unittest.TestCase):
    setUp=accounts.AccountsTest.setUp
    tearDown=accounts.AccountsTest.tearDown
    employee=accounts.AccountsTest.employee

    def data(self):
        return {'version':5,'shops':[{'id':'a','name':'甲店'},{'id':'b','name':'乙店'}],
                'employees':[{'id':'e','name':'老员工','rate':70}],
                'shifts':[{'id':'s1','date':'2026-10-01','empId':'e','shopId':'a','shiftType':'晚班','adSpend':30,
                           'modules':{'commute':{'start':[0],'end':[100]}}},
                          {'id':'s2','date':'2026-10-01','empId':'e','shopId':'b','shiftType':'晚班','adSpend':0,
                           'modules':{'commute':{'start':[0],'end':[0]}}}],
                'daily':[{'id':'d','date':'2026-10-01','shopId':'a','liushui':1000,'transfer':20,'refund':10,'cost':500,'adSpend':100,'fencheng':200}],
                'adjustments':[{'id':'j','date':'2026-10-01','empId':'e','shopId':'a','amount':5,'nature':'deduction'}],
                'expenses':[{'date':'2026-10-01','shopId':'a','nature':'expense','amount':5},
                            {'date':'2026-10-01','shopId':'b','nature':'income','amount':10}],
                'cashRecords':[{'amount':9,'unknown':'完整保留'}],'settlements':[{'status':'old'}],
                'formulas':[],'settings':{'monthFees':{'a':{'2026-10':30}},'defaultRate':70},'extra':{'preserved':True}}

    def do_import(self,data=None):
        status,result=self.boss.request('/api/history/import',{'data':data or self.data(),'name':'历史.json'})
        self.assertEqual(status,200,result)
        return result['digest']

    def report(self,digest,**params):
        from urllib.parse import urlencode
        status,result=self.boss.request('/api/history/report?'+urlencode({'digest':digest,'month':'2026-10',**params}))
        self.assertEqual(status,200,result);return result

    def test_full_import_preserves_all_source_and_does_not_publish_or_pay(self):
        data=self.data();digest=self.do_import(data)
        self.assertEqual(self.boss.request('/api/data/legacy-original',{'digest':digest})[1]['data'],data)
        report=self.report(digest)
        self.assertEqual(report['counts']['shifts'],2);self.assertEqual(report['counts']['cashRecords'],1)
        self.assertEqual(report['paymentStatus'],'unknown')
        with closing(accounts.portal.connect(self.db_path)) as db:
            for table in ('schedules','finance_daily','wage_statements','wages','payroll_snapshots'):
                self.assertEqual(db.execute('SELECT count(*) FROM '+table).fetchone()[0],0)
            self.assertEqual(db.execute("SELECT count(*) FROM history_records WHERE kind='shifts'").fetchone()[0],2)

    def test_wage_ranking_adjustments_frozen_rate_and_month_fee_once(self):
        digest=self.do_import();r=self.report(digest);w=r['wages'][0];m=r['monthly'][0]
        self.assertEqual((w['baseCents'],w['adjustmentCents'],w['totalCents']),(4000,-500,3500))
        self.assertEqual((w['shiftCount'],w['inferredRateCount']),(2,2))
        self.assertEqual((m['monthFee'],m['actualRevenueCents'],m['netEstimateCents']),(3000,101000,35000))
        self.assertEqual(r['daily'][0]['profitCents'],41000)
        self.assertEqual(self.report(digest,shopId='b')['wages'][0]['totalCents'],0)

    def test_deduplicate_retries_and_keep_duplicate_source_ids(self):
        data=self.data();data['shifts'][1]['id']='s1'
        digest=self.do_import(data)
        status,result=self.boss.request('/api/history/import',{'data':dict(reversed(list(data.items()))),'name':'renamed.json'})
        self.assertEqual(status,200);self.assertTrue(result['duplicate']);self.assertEqual(result['digest'],digest)
        with closing(accounts.portal.connect(self.db_path)) as db:
            self.assertEqual(db.execute('SELECT count(*) FROM history_imports').fetchone()[0],1)
            self.assertEqual(db.execute("SELECT count(*) FROM history_records WHERE kind='shifts'").fetchone()[0],2)
            self.assertEqual(db.execute("SELECT count(*) FROM audit WHERE action='history.import'").fetchone()[0],1)

    def test_unsupported_formula_preserved_without_false_totals_and_no_daily_month(self):
        data=self.data();data['formulas']=[{'id':'f','expr':'CUSTOM(100)'}]
        data['shifts'].append(data['shifts'][0]|{'id':'future','date':'2099-11-01'})
        digest=self.do_import(data);r=self.report(digest)
        self.assertIsNone(r['wages'][0]['totalCents']);self.assertIsNone(r['monthly'][0]['netEstimateCents'])
        future=self.report(digest,month='2099-11')
        self.assertEqual(future['wages'][0]['futureCount'],1)
        self.assertFalse(future['monthly'][-1]['hasDaily']);self.assertIsNone(future['monthly'][-1]['netEstimateCents'])

    def test_owner_csrf_and_record_pagination(self):
        data=self.data();data['shifts']=[data['shifts'][0]|{'id':str(i)} for i in range(51)]
        digest=self.do_import(data)
        _,r=self.boss.request('/api/history/records?digest='+digest+'&kind=shifts&page=2&month=2026-10&shopId=a&employeeId=e')
        self.assertEqual(r['total'],51);self.assertEqual(len(r['rows']),1)
        self.assertEqual(r['rows'][0]['ordinal'],50)
        client,_=self.employee(approved=True)
        for endpoint in ('/api/history','/api/history/report?digest='+digest,'/api/history/records?digest='+digest):
            self.assertEqual(client.request(endpoint)[0],403)
        self.assertEqual(client.request('/api/history/import',{'data':data,'name':'x'})[0],403)
        self.assertEqual(self.boss.request('/api/history/import',{'data':data,'name':'x'},{'X-CSRF-Token':'bad'})[0],403)
        self.assertEqual(self.boss.request('/api/history/records?digest='+digest+'&kind=invalid')[0],400)

    def test_failure_rolls_back_archive_import_and_audit(self):
        with closing(accounts.portal.connect(self.db_path)) as db:
            db.execute("CREATE TRIGGER fail_history BEFORE INSERT ON history_records BEGIN SELECT RAISE(ABORT,'test failure'); END")
            db.commit()
        self.assertEqual(self.boss.request('/api/history/import',{'data':self.data(),'name':'x'})[0],409)
        with closing(accounts.portal.connect(self.db_path)) as db:
            for table in ('history_imports','history_records','legacy_archives'):
                self.assertEqual(db.execute('SELECT count(*) FROM '+table).fetchone()[0],0)
            self.assertEqual(db.execute("SELECT count(*) FROM audit WHERE action='history.import'").fetchone()[0],0)
