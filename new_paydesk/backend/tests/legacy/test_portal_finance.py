"""经营流水与利润口径真实接口回归。"""
import concurrent.futures
import secrets
import json
import unittest
from contextlib import closing
from unittest.mock import patch
import test_portal_accounts as accounts
import test_portal_payroll as payroll_tests
import test_portal_settlement as settlement_tests
import finance


class FinanceTest(unittest.TestCase):
    setUp=accounts.AccountsTest.setUp
    tearDown=accounts.AccountsTest.tearDown
    employee=payroll_tests.PayrollTest.employee
    fixture=payroll_tests.PayrollTest.fixture
    create=payroll_tests.PayrollTest.create
    raw=payroll_tests.PayrollTest.raw
    upload=payroll_tests.PayrollTest.upload
    body=payroll_tests.PayrollTest.body
    entry=payroll_tests.PayrollTest.entry
    detail=payroll_tests.PayrollTest.detail
    shop_body=payroll_tests.PayrollTest.shop_body
    check_body=payroll_tests.PayrollTest.check_body
    save_materials=payroll_tests.PayrollTest.save_materials
    ready_shift=payroll_tests.PayrollTest.ready_shift
    ready_context=payroll_tests.PayrollTest.ready_context
    unit=payroll_tests.PayrollTest.unit
    inputs=payroll_tests.PayrollTest.inputs
    generate=payroll_tests.PayrollTest.generate
    generate_body=payroll_tests.PayrollTest.generate_body
    monthly=settlement_tests.SettlementTest.monthly
    confirm_body=settlement_tests.SettlementTest.confirm_body
    confirm=settlement_tests.SettlementTest.confirm
    action_body=settlement_tests.SettlementTest.action_body
    action=settlement_tests.SettlementTest.action

    def ledger_body(self,shop,version=0,**amounts):
        return {'shopId':shop,'date':'2026-11-25','version':version,'requestId':secrets.token_hex(16),'reason':'测试经营流水','note':'独立测试',
                'amounts':{k:str(amounts.get(k,0)) for k in finance.FIELDS}}

    def ledger(self,shop,version=0,**amounts):
        status,result=self.boss.request('/api/finance/save',self.ledger_body(shop,version,**amounts));self.assertEqual(status,200,result);return result

    def report(self,shop='all'):
        status,result=self.boss.request('/api/finance?month=2026-11&shopId='+shop);self.assertEqual(status,200,result);return result

    def fee_body(self,shop,amount='10',version=0,month='2026-11'):
        return {'shopId':shop,'month':month,'amount':amount,'version':version,'reason':'月末填写抽成','requestId':secrets.token_hex(16)}

    def test_formula_manual_amounts_share_is_reference_and_multishop_sum(self):
        _,_,shops=self.fixture()
        self.ledger(shops[0],revenue='1000',transfer='200',refund='50',cost='100',adSpend='80',otherExpense='40',otherIncome='20',referenceShare='9999')
        self.ledger(shops[1],revenue='100')
        self.assertEqual(self.boss.request('/api/finance/month-fee',self.fee_body(shops[0]))[0],200)
        r=self.report();self.assertEqual(r['actualRevenueCents'],125000);self.assertEqual(r['operatingCents'],104000);self.assertEqual(r['netCents'],104000)
        self.assertEqual(r['effectiveWageCents'],0);self.assertEqual(r['recordCount'],2)
        self.assertEqual(self.report(shops[0])['operatingCents'],94000)

    def test_all_store_wage_once_and_ad_deduction_not_operating_expense(self):
        _,_,shops,shift=self.ready_context();self.inputs(shift);self.generate(shift)
        self.ledger(shops[0],revenue='1000',adSpend='50');self.ledger(shops[1],revenue='500',adSpend='20')
        r=self.report();self.assertEqual(r['effectiveWageCents'],17000);self.assertEqual(r['operatingCents'],143000);self.assertEqual(r['netCents'],126000)
        self.assertEqual(len(r['wageUnits']),1);self.assertTrue(r['complete'])
        for shop in shops:
            single=self.report(shop);self.assertIsNone(single['effectiveWageCents']);self.assertIsNone(single['netCents'])

    def test_stale_latest_not_fallback_and_recalculation_only_latest(self):
        _,_,shops,shift=self.ready_context();self.inputs(shift);self.generate(shift)
        for shop in shops:self.ledger(shop,revenue='500')
        self.inputs(shift,rate='50',ad='20')
        r=self.report();self.assertFalse(r['complete']);self.assertIsNone(r['netCents']);self.assertEqual(r['effectiveWageCents'],0)
        self.assertTrue(any('重核' in i['message'] for i in r['issues']))
        self.generate(shift);r=self.report();self.assertEqual(r['effectiveWageCents'],23000);self.assertEqual(r['netCents'],77000)

    def test_missing_draft_or_missing_ledger_does_not_show_final_profit(self):
        _,user,shops=self.fixture();shift=self.create(user,shops,'2026-11-25','evening')
        self.ledger(shops[0],revenue='1000');r=self.report();self.assertIsNone(r['netCents']);self.assertFalse(r['complete'])
        self.assertEqual(r['effectiveWageCents'],0);self.assertTrue(any('尚未录入' in i['message'] for i in r['issues']))
        self.assertIsNone(r['days'][0]['netCents'])

    def test_valid_wage_missing_second_store_ledger_then_restore_completeness(self):
        _,_,shops,shift=self.ready_context();self.inputs(shift);self.generate(shift)
        self.ledger(shops[0],revenue='500');self.assertIsNone(self.report()['netCents'])
        self.ledger(shops[1]);self.assertEqual(self.report()['netCents'],33000)

    def test_negative_wages_and_disabled_employee_history_kept(self):
        _,user,shops,shift=self.ready_context();self.inputs(shift,rate='0',ad='30');self.generate(shift)
        for shop in shops:self.ledger(shop)
        self.assertEqual(self.boss.request('/api/staff/update',{'id':user['id'],'status':'disabled','reason':'保留离职历史'})[0],200)
        r=self.report();self.assertEqual(r['effectiveWageCents'],-3000);self.assertEqual(r['netCents'],3000)

    def test_publish_and_payment_never_double_count_latest_draft(self):
        _,user,shops,shift=self.ready_context();self.inputs(shift);self.generate(shift)
        for shop in shops:self.ledger(shop,revenue='500')
        statement=self.confirm(user);statement=self.action(user,statement,'publish');self.action(user,statement,'pay',amount='100',paidOn='2026-11-25',method='cash')
        r=self.report();self.assertEqual(r['effectiveWageCents'],17000);self.assertEqual(r['netCents'],83000)

    def test_single_day_unique_edit_cumulative_history_and_version(self):
        _,_,shops=self.fixture();self.ledger(shops[0],revenue='100');self.assertEqual(self.boss.request('/api/finance/save',self.ledger_body(shops[0],revenue='300'))[0],409)
        self.ledger(shops[0],version=1,revenue='300');r=self.report();self.assertEqual(r['totals']['revenue'],30000);self.assertEqual(r['recordCount'],1)
        result=self.boss.request('/api/finance/day?date=2026-11-25&shopId='+shops[0])[1];self.assertEqual(len(result['history']),2)
        self.assertEqual(result['history'][0]['before']['amounts']['revenue'],10000)

    def test_void_soft_delete_restore_and_persistence(self):
        _,_,shops=self.fixture();self.ledger(shops[0],revenue='100')
        body={'shopId':shops[0],'date':'2026-11-25','version':1,'reason':'作废测试','requestId':secrets.token_hex(16)}
        self.assertEqual(self.boss.request('/api/finance/void',body)[0],200)
        r=self.report();self.assertEqual(r['recordCount'],0);self.assertEqual(r['totals']['revenue'],0);self.assertTrue(r['records'][0]['voided'])
        self.ledger(shops[0],version=2,revenue='200');accounts.portal.initialize(self.db_path)
        self.assertEqual(self.report()['totals']['revenue'],20000)
        self.assertEqual(len(self.boss.request('/api/finance/day?shopId='+shops[0]+'&date=2026-11-25')[1]['history']),3)

    def test_validation_authorization_csrf_and_unknown_salary_fields(self):
        client,user,shops=self.fixture();self.assertEqual(client.request('/api/finance?month=2026-11')[0],403)
        self.assertEqual(self.boss.request('/api/staff/records-admin',{'id':user['id'],'enabled':True,'reason':'管理员只读'})[0],200)
        self.assertEqual(client.request('/api/finance/day?shopId='+shops[0]+'&date=2026-11-25')[0],403)
        body=self.ledger_body(shops[0]);self.assertEqual(client.request('/api/finance/save',body)[0],403)
        self.assertEqual(self.boss.request('/api/finance/save',body,{'X-CSRF-Token':'bad'})[0],403)
        for value in ('-1','1.001','Infinity','NaN','',None,True):
            bad={**body,'amounts':{**body['amounts'],'adSpend':value}}
            self.assertEqual(self.boss.request('/api/finance/save',bad)[0],400)
        for bad in ({**body,'date':'2026-02-30'},{**body,'date':'9999-01-01'},{**body,'version':True},{**body,'reason':None},{**body,'amounts':{**body['amounts'],'wage':'0'}}):
            self.assertIn(self.boss.request('/api/finance/save',bad)[0],(400,409))
        self.assertEqual(self.report()['recordCount'],0)

    def test_concurrent_duplicate_and_retry_only_one_row(self):
        _,_,shops=self.fixture();body=self.ledger_body(shops[0],revenue='123.45')
        def submit(_):
            c=accounts.Client(self.server.server_port);c.cookie,c.csrf=self.boss.cookie,self.boss.csrf
            return c.request('/api/finance/save',body)
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:results=list(pool.map(submit,range(2)))
        self.assertEqual(results[0],results[1]);self.assertEqual(results[0][0],200)
        self.assertEqual(self.report()['recordCount'],1)
        self.assertEqual(self.boss.request('/api/finance/save',{**body,'note':'不同内容'})[0],409)

    def test_checked_business_reference_does_not_auto_add_money(self):
        client,_,shops,shift=self.ready_context()
        body={**self.entry(client,shift,shops[0],'refund'),'amount':'60'}
        entry=client.request('/api/business/save',body)[1]['entry']
        self.assertEqual(self.boss.request('/api/review/business',self.check_body(entry))[0],200)
        self.ledger(shops[0],refund='10');day=self.boss.request('/api/finance/day?shopId='+shops[0]+'&date=2026-11-25')[1]
        self.assertEqual(day['reference']['refund'],6000);self.assertEqual(day['record']['amounts']['refund'],1000)

    def test_inactive_shop_new_records_rejected_existing_history_editable(self):
        _,_,shops=self.fixture();self.ledger(shops[0],revenue='100')
        for shop in shops:self.assertEqual(self.boss.request('/api/shops/update',{'id':shop,'name':'历史店铺','status':'inactive','reason':'停用测试'})[0],200)
        self.assertEqual(self.boss.request('/api/finance/save',self.ledger_body(shops[1]))[0],409)
        self.ledger(shops[0],version=1,revenue='200');self.assertEqual(self.report()['totals']['revenue'],20000)

    def test_month_fee_once_daily_profit_and_month_totals(self):
        _,_,shops,shift=self.ready_context();self.inputs(shift);self.generate(shift)
        self.ledger(shops[0],revenue='1000',cost='100',adSpend='50',otherExpense='20',otherIncome='10')
        self.ledger(shops[1],revenue='500')
        body=self.fee_body(shops[0],'30')
        first=self.boss.request('/api/finance/month-fee',body)
        self.assertEqual(first[0],200,first)
        self.assertEqual(self.boss.request('/api/finance/month-fee',body),first)
        r=self.report()
        self.assertEqual((r['grossProfitCents'],r['monthFeeCents'],r['netCents']),(140000,3000,114000))
        self.assertEqual((r['days'][0]['profitCents'],r['days'][0]['afterWageCents']),(135000,118000))
        self.assertEqual(self.boss.request('/api/finance/month-fee',self.fee_body(shops[0],'40'))[0],409)
        self.assertEqual(self.boss.request('/api/finance/month-fee',self.fee_body(shops[0],'40',1))[0],200)
        self.assertEqual(self.report()['monthFeeCents'],4000)
        self.assertEqual(len(self.report(shops[0])['monthFee']['history']),2)
        self.assertIsNone(self.report(shops[0])['netCents'])
        self.assertEqual(self.boss.request('/api/finance?month=2026-10')[1]['monthFeeCents'],0)
        bad=self.ledger_body(shops[1],1)
        bad['amounts']['platformFee']='99'
        self.assertEqual(self.boss.request('/api/finance/save',bad)[0],400)

    def test_old_daily_fees_migrate_once_preserve_sources_and_month_override(self):
        _,_,shops=self.fixture();self.ledger(shops[0],revenue='100')
        with closing(accounts.portal.connect(self.db_path)) as db:
            row=db.execute('SELECT * FROM finance_daily WHERE shop_id=?',(shops[0],)).fetchone()
            amounts=json.loads(row['amounts_json']);amounts['platformFee']=1234
            db.execute('UPDATE finance_daily SET amounts_json=? WHERE id=?',(json.dumps(amounts),row['id']))
            db.execute("DELETE FROM finance_migrations WHERE name='monthly_fee_v1'");db.commit()
        accounts.portal.initialize(self.db_path)
        self.assertEqual(self.report()['monthFeeCents'],1234)
        self.assertEqual(self.report()['netCents'],8766)
        self.assertEqual(self.report()['days'][0]['profitCents'],10000)
        self.assertTrue(self.report(shops[0])['monthFee']['migrated'])
        self.assertEqual(self.boss.request('/api/finance/month-fee',self.fee_body(shops[0],'20',1))[0],200)
        accounts.portal.initialize(self.db_path)
        self.assertEqual(self.report()['netCents'],8000)
        with closing(accounts.portal.connect(self.db_path)) as db:
            raw=json.loads(db.execute('SELECT amounts_json FROM finance_daily WHERE shop_id=?',(shops[0],)).fetchone()[0])
            self.assertEqual(raw['platformFee'],1234)
            self.assertEqual(db.execute('SELECT count(*) FROM finance_month_fees').fetchone()[0],1)

    def test_month_fee_authorization_precision_and_period(self):
        client,_,shops=self.fixture();body=self.fee_body(shops[0])
        self.assertEqual(client.request('/api/finance/month-fee',body)[0],403)
        self.assertEqual(self.boss.request('/api/finance/month-fee',body,{'X-CSRF-Token':'bad'})[0],403)
        for amount in ('-1','1.001','NaN',True):
            self.assertEqual(self.boss.request('/api/finance/month-fee',{**body,'amount':amount})[0],400)
        for month in ('2026-13','9999-12','2027-01'):
            self.assertEqual(self.boss.request('/api/finance/month-fee',{**body,'month':month})[0],400)


    @patch.object(finance.scheduling, 'today_beijing', return_value='2026-11-30')
    def test_annual_monthly_equivalence_no_double_count_and_incomplete_year(self, _today):
        _,_,shops,shift=self.ready_context();self.inputs(shift);self.generate(shift)
        self.ledger(shops[0],revenue='1000',cost='100',adSpend='50')
        self.ledger(shops[1],revenue='500')
        self.assertEqual(self.boss.request('/api/finance/month-fee',self.fee_body(shops[0],'30'))[0],200)
        status,year=self.boss.request('/api/finance/year?year=2026')
        self.assertEqual(status,200,year)
        self.assertEqual(len(year['months']),12)
        month=self.report()
        for key in ('actualRevenueCents','grossProfitCents','monthFeeCents','operatingCents','effectiveWageCents'):
            self.assertEqual(year['months'][10][key],month[key])
            self.assertEqual(year[key],month[key])
        self.assertEqual(year['months'][10]['netCents'],115000)
        self.assertFalse(year['complete']);self.assertIsNone(year['netCents'])
        self.assertIn('2026-01',year['missingMonths']);self.assertTrue(year['months'][11]['future'])
        self.inputs(shift,ad='31')
        changed=self.boss.request('/api/finance/year?year=2026')[1]
        self.assertIn('2026-11',changed['incompleteMonths'])
        self.assertIsNone(changed['months'][10]['netCents'])
        single=self.boss.request('/api/finance/year?year=2026&shopId='+shops[0])[1]
        self.assertIsNone(single['effectiveWageCents']);self.assertIsNone(single['netCents'])
        # The same empty December becomes missing, rather than future, at rollover.
        with patch.object(finance.scheduling, 'today_beijing', return_value='2026-12-01'):
            status,december=self.boss.request('/api/finance/year?year=2026')
        self.assertEqual(status,200,december)
        self.assertFalse(december['months'][11]['future'])
        self.assertIn('2026-12',december['missingMonths'])

    def test_annual_complete_past_year_totals_and_monthly_fees(self):
        _,_,shops=self.fixture()
        for month in range(1,13):
            body=self.ledger_body(shops[0],revenue='100')
            body['date']=f'2025-{month:02d}-15'
            self.assertEqual(self.boss.request('/api/finance/save',body)[0],200)
        self.assertEqual(self.boss.request('/api/finance/month-fee',self.fee_body(shops[0],'10',month='2025-12'))[0],200)
        result=self.boss.request('/api/finance/year?year=2025')[1]
        self.assertTrue(result['complete'],result)
        self.assertEqual(result['recordedMonths'],12)
        self.assertEqual((result['actualRevenueCents'],result['monthFeeCents'],result['netCents']),(120000,1000,119000))
        self.assertEqual(result['totals']['revenue'],120000)
        self.assertEqual(self.boss.request('/api/finance/year?year=2024')[1]['recordedMonths'],0)

    def test_annual_authorization_and_year_validation(self):
        client,_,shops=self.fixture()
        self.assertEqual(client.request('/api/finance/year?year=2026')[0],403)
        self.assertEqual(accounts.Client(client.port).request('/api/finance/year?year=2026')[0],401)
        for year in ('0','0000','9999','2026.1','abcd','26','10000'):
            self.assertEqual(self.boss.request('/api/finance/year?year='+year)[0],400)
        self.assertEqual(self.boss.request('/api/finance/year?year=2026&shopId=missing')[0],404)


if __name__=='__main__':unittest.main(verbosity=2)
