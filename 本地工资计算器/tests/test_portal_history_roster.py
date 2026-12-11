import unittest
from contextlib import closing
import test_portal_accounts as accounts
import test_portal_history as historical


class HistoryRosterTest(unittest.TestCase):
    setUp=accounts.AccountsTest.setUp
    tearDown=accounts.AccountsTest.tearDown
    employee=accounts.AccountsTest.employee

    def prepare(self,create_accounts=True):
        data=historical.HistoryTest.data(self)
        status,result=self.boss.request('/api/history/import',{'data':data,'name':'旧排班.json'})
        self.assertEqual(status,200,result);digest=result['digest']
        people=self.boss.request('/api/staff/import-history',{'digest':digest})[1]['employees'] if create_accounts else []
        for name in ('甲店','乙店'):self.assertEqual(self.boss.request('/api/shops/create',{'name':name,'reason':'建立店铺'})[0],200)
        return digest,people

    def import_roster(self,digest):
        status,result=self.boss.request('/api/history/schedules/import',{'digest':digest})
        self.assertEqual(status,200,result);return result

    def test_cross_shop_grouped_on_week_grid_and_no_active_payroll_created(self):
        digest,people=self.prepare();result=self.import_roster(digest)
        self.assertEqual((result['sourceRows'],result['scheduleCount'],result['crossShopUnits']),(2,1,1))
        status,week=self.boss.request('/api/schedules/week?date=2026-10-01')
        self.assertEqual(status,200);self.assertEqual(len(week['rows']),1)
        row=week['rows'][0]
        self.assertTrue(row['isHistorical']);self.assertEqual(row['employeeId'],people[0]['id'])
        self.assertEqual(set(row['shopNames']),{'甲店','乙店'})
        self.assertEqual(sorted(row['historyWages'].values()),[0,4000])
        self.assertEqual(row['sourceRowCount'],2)
        with closing(accounts.portal.connect(self.db_path)) as db:
            for table in ('schedules','payroll_snapshots','wages','wage_statements'):
                self.assertEqual(db.execute('SELECT count(*) FROM '+table).fetchone()[0],0)
        finance=self.boss.request('/api/finance?month=2026-10')[1]
        self.assertEqual(finance['wageUnits'],[])

    def test_repeat_import_keeps_ids_and_single_audit(self):
        digest,_=self.prepare();self.import_roster(digest)
        before=self.boss.request('/api/schedules/week?date=2026-10-01')[1]['rows']
        second=self.import_roster(digest)
        self.assertEqual((second['createdCount'],second['existingCount']),(0,1))
        self.assertEqual(before,self.boss.request('/api/schedules/week?date=2026-10-01')[1]['rows'])
        with closing(accounts.portal.connect(self.db_path)) as db:
            self.assertEqual(db.execute("SELECT count(*) FROM audit WHERE action='schedule.import-history'").fetchone()[0],1)

    def test_employee_only_own_historical_week_without_wage_or_source_details(self):
        digest,people=self.prepare();self.import_roster(digest)
        person=people[0];client=accounts.Client(self.server.server_port)
        client.request('/api/login',{'username':person['email'],'password':person['password']})
        status,week=client.request('/api/schedules/week?date=2026-10-01')
        self.assertEqual(status,200);self.assertEqual(len(week['rows']),1)
        row=week['rows'][0]
        self.assertNotIn('historyWages',row);self.assertNotIn('historyDigest',row);self.assertNotIn('legacyEmployeeId',row)
        other,_=self.employee(approved=True)
        self.assertEqual(other.request('/api/schedules/week?date=2026-10-01')[1]['rows'],[])
        self.assertEqual(client.request('/api/history/schedules/import',{'digest':digest})[0],403)

    def test_existing_active_schedule_preserved_and_conflict_reported(self):
        digest,people=self.prepare()
        shop=self.boss.request('/api/shops')[1]['rows'][0]
        status,result=self.boss.request('/api/schedules/create',{'date':'2026-10-01','slot':'evening','employeeId':people[0]['id'],'shopIds':[shop['id']],'reason':'现有排班'})
        self.assertEqual(status,200,result)
        imported=self.import_roster(digest);self.assertEqual(imported['currentConflicts'],1)
        week=self.boss.request('/api/schedules/week?date=2026-10-01')[1]['rows']
        self.assertEqual(len(week),2);self.assertEqual(sum(bool(r.get('isHistorical')) for r in week),1)

    def test_missing_employee_or_ambiguous_shop_rejected_before_partial_write(self):
        digest,_=self.prepare(create_accounts=False)
        self.assertEqual(self.boss.request('/api/history/schedules/import',{'digest':digest})[0],409)
        self.boss.request('/api/staff/import-history',{'digest':digest})
        self.boss.request('/api/shops/create',{'name':'甲店','reason':'重名店铺'})
        self.assertEqual(self.boss.request('/api/history/schedules/import',{'digest':digest})[0],409)
        with closing(accounts.portal.connect(self.db_path)) as db:
            self.assertEqual(db.execute('SELECT count(*) FROM history_roster').fetchone()[0],0)
            self.assertEqual(db.execute('SELECT count(*) FROM history_shop_links').fetchone()[0],0)

    def test_owner_csrf_and_history_link_source(self):
        digest,_=self.prepare()
        self.assertEqual(self.boss.request('/api/history/schedules/import',{'digest':digest},{'X-CSRF-Token':'bad'})[0],403)
        self.assertEqual(accounts.Client(self.server.server_port).request('/api/history/schedules/import',{'digest':digest})[0],401)
        self.import_roster(digest)
        row=self.boss.request('/api/schedules/week?date=2026-10-01')[1]['rows'][0]
        self.assertEqual(row['historyDigest'],digest);self.assertEqual(row['legacyEmployeeId'],'e')
