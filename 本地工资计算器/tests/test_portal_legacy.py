import unittest
from contextlib import closing
import test_portal_accounts as accounts


class LegacyTest(unittest.TestCase):
    setUp=accounts.AccountsTest.setUp
    tearDown=accounts.AccountsTest.tearDown
    employee=accounts.AccountsTest.employee

    def data(self):
        return {'version':6,'employees':[],'shops':[],'shifts':[],'daily':[]}

    def test_read_only_empty_backup(self):
        with closing(accounts.portal.connect(self.db_path)) as db:before=list(db.iterdump())
        status,result=self.boss.request('/api/data/legacy-preview',{'data':self.data()})
        self.assertEqual(status,200,result)
        self.assertFalse(result['canImport']);self.assertEqual(result['counts']['shifts'],0)
        with closing(accounts.portal.connect(self.db_path)) as db:self.assertEqual(before,list(db.iterdump()))

    def test_same_name_is_candidate_and_duplicates_not_matched(self):
        _,person=self.employee(approved=True)
        data=self.data();data['employees']=[{'id':'old','name':person['name']}]
        result=self.boss.request('/api/data/legacy-preview',{'data':data})[1]
        self.assertEqual(result['matches']['employees'][0]['candidateId'],person['id'])
        data['employees']*=2
        result=self.boss.request('/api/data/legacy-preview',{'data':data})[1]
        self.assertTrue(result['issueCount']);self.assertIsNone(result['matches']['employees'][0]['candidateId'])

    def test_missing_ids_cross_shop_groups_and_unsupported_formula_flagged(self):
        data=self.data();data['formulas']=[{'expr':'custom'}];data['settlements']=[{}]
        data['shifts']=[{'empId':'missing','date':'2026-11-25','shiftType':'晚班','rateSnapshot':101}]*2
        status,result=self.boss.request('/api/data/legacy-preview',{'data':data})
        self.assertEqual(status,200,result);self.assertEqual(result['crossShopGroups'],1)
        self.assertGreater(result['issueCount'],5)

    def test_bad_shapes_and_owner_only(self):
        client,_=self.employee(approved=True)
        self.assertEqual(client.request('/api/data/legacy-preview',{'data':self.data()})[0],403)
        self.assertEqual(self.boss.request('/api/data/legacy-preview',{'data':self.data()},{'X-CSRF-Token':'bad'})[0],403)
        for data in ([],{},self.data()|{'employees':{}},self.data()|{'version':True},self.data()|{'version':7}):
            self.assertEqual(self.boss.request('/api/data/legacy-preview',{'data':data})[0],400)

    def test_archive_round_trip_and_no_ledger_changes(self):
        data=self.data()|{'settings':{'custom':'保留完整设置'},'daily':[{'date':'2026-10-01','liushui':123.45}],
                          'unknown':{'nested':[1,'历史备注']}}
        with closing(accounts.portal.connect(self.db_path)) as db:
            tables=('schedules','wages','finance_daily','payroll_snapshots','wage_statements')
            before={t:list(db.execute('SELECT * FROM '+t)) for t in tables}
        status,saved=self.boss.request('/api/data/legacy-archive',{'data':data,'name':'历史.json'})
        self.assertEqual(status,200,saved);self.assertFalse(saved['duplicate'])
        status,original=self.boss.request('/api/data/legacy-original',{'digest':saved['digest']})
        self.assertEqual(status,200);self.assertEqual(original['data'],data)
        archives=self.boss.request('/api/data/legacy-archives')[1]['archives']
        self.assertEqual(len(archives),1);self.assertEqual(archives[0]['name'],'历史.json')
        with closing(accounts.portal.connect(self.db_path)) as db:
            for table in tables:self.assertEqual(before[table],list(db.execute('SELECT * FROM '+table)))
            self.assertEqual(db.execute("SELECT count(*) FROM audit WHERE action='legacy.archive'").fetchone()[0],1)

    def test_archive_content_deduplication_and_permissions(self):
        data=self.data()
        first=self.boss.request('/api/data/legacy-archive',{'data':data,'name':'a.json'})[1]
        second=self.boss.request('/api/data/legacy-archive',{'data':dict(reversed(list(data.items()))),'name':'b.json'})[1]
        self.assertTrue(second['duplicate']);self.assertEqual(first['digest'],second['digest'])
        client,_=self.employee(approved=True)
        self.assertEqual(client.request('/api/data/legacy-archives')[0],403)
        for endpoint,body in (('legacy-archive',{'data':data,'name':'x'}),('legacy-original',{'digest':first['digest']})):
            self.assertEqual(client.request('/api/data/'+endpoint,body)[0],403)
            self.assertEqual(self.boss.request('/api/data/'+endpoint,body,{'X-CSRF-Token':'bad'})[0],403)
        self.assertEqual(self.boss.request('/api/data/legacy-original',{'digest':'missing'})[0],404)

    def test_archive_rejects_bad_name_and_nonfinite_without_writes(self):
        for body in ({'data':self.data(),'name':''},{'data':self.data(),'name':'x'*201},
                     {'data':self.data()|{'settings':{'invalid':float('nan')}},'name':'x'}):
            self.assertEqual(self.boss.request('/api/data/legacy-archive',body)[0],400)
        self.assertEqual(self.boss.request('/api/data/legacy-archives')[1]['archives'],[])
