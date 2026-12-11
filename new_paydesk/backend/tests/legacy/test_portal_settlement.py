import concurrent.futures
import json
import unittest
import uuid
from contextlib import closing
import test_portal_accounts as accounts
import test_portal_payroll as payroll_tests


class SettlementTest(unittest.TestCase):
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

    def prepared(self):
        context=self.ready_context()
        self.inputs(context[3]);self.generate(context[3])
        return context

    def monthly(self,user):
        status,data=self.boss.request('/api/settlement?month=2026-11&employeeId='+user['id'])
        self.assertEqual(status,200,data)
        return data

    def confirm_body(self,user):
        data=self.monthly(user)
        return {'employeeId':user['id'],'month':'2026-11','sourceHash':data['sourceHash'],
                'latestRevision':data['latestRevision'],'reason':'按班次快照确认本月工资','requestId':str(uuid.uuid4())}

    def confirm(self,user):
        status,result=self.boss.request('/api/settlement/confirm',self.confirm_body(user))
        self.assertEqual(status,200,result)
        return self.monthly(user)['statements'][0]

    def action_body(self,row,**values):
        return {'statementId':row['id'],'version':row['version'],'reason':'测试操作说明','requestId':str(uuid.uuid4()),**values}

    def action(self,user,row,action,**values):
        result=self.boss.request('/api/settlement/'+action,self.action_body(row,**values))
        self.assertEqual(result[0],200,result)
        return next(s for s in self.monthly(user)['statements'] if s['id']==row['id'])

    def published(self,user):
        return self.action(user,self.confirm(user),'publish')

    def test_diagnostics_published_mirror_and_overpayment(self):
        _,user,_,_=self.prepared()
        row=self.published(user)
        self.action(user,row,'pay',amount='170',paidOn='2026-11-25',method='bank')
        self.assertTrue(self.boss.request('/api/data/check',{})[1]['ok'])
        with closing(accounts.portal.connect(self.db_path)) as db:
            db.execute('UPDATE wages SET amount_cents=1 WHERE id=?',('statement_'+str(row['id']),))
            db.execute('UPDATE wage_payments SET amount_cents=17001 WHERE statement_id=?',(row['id'],))
            db.commit()
        report=self.boss.request('/api/data/check',{})[1]
        self.assertEqual(report['issueCount'],2,report)
        self.assertEqual({issue['kind'] for issue in report['issues']},{'published','payment'})

    def test_confirm_publish_pay_are_separate_and_employee_amount_only(self):
        client,user,_,_=self.prepared()
        row=self.confirm(user)
        self.assertIsNone(row['published_at'])
        self.assertFalse(client.request('/api/wages?month=2026-11')[1]['available'])
        self.assertEqual(self.boss.request('/api/settlement/pay',self.action_body(row,amount='170',paidOn='2026-11-25',method='bank'))[0],409)
        row=self.action(user,row,'publish')
        self.assertEqual(client.request('/api/wages?month=2026-11')[1],{'month':'2026-11','amount':170.0,'available':True})
        row=self.action(user,row,'pay',amount='100',paidOn='2026-11-25',method='bank')
        self.assertEqual((row['paidCents'],row['remainingCents']),(10000,7000))
        row=self.action(user,row,'pay',amount='70',paidOn='2026-11-25',method='wechat')
        self.assertEqual((row['paidCents'],row['remainingCents']),(17000,0))
        self.assertEqual(client.request('/api/wages?month=2026-11')[1]['amount'],170)
        self.assertEqual(len(row['payments']),2)
        self.assertEqual(len(row['history']),4)

    def test_paid_original_is_immutable_positive_difference_appends(self):
        client,user,_,shift=self.prepared()
        original=self.published(user)
        original=self.action(user,original,'pay',amount='170',paidOn='2026-11-25',method='cash')
        self.inputs(shift,rate='50',ad='20');self.generate(shift)
        diff=self.confirm(user)
        self.assertEqual((diff['kind'],diff['amount_cents'],diff['target_total_cents']),('difference',6000,23000))
        self.assertEqual(diff['base_statement_id'],original['id'])
        self.assertEqual(client.request('/api/wages?month=2026-11')[1]['amount'],170)
        diff=self.action(user,diff,'publish')
        self.assertEqual(client.request('/api/wages?month=2026-11')[1]['amount'],230)
        data=self.monthly(user)
        self.assertEqual((data['positiveRemainingCents'],data['paidCents']),(6000,17000))
        self.assertEqual(data['statements'][1]['amount_cents'],17000)
        diff=self.action(user,diff,'pay',amount='60',paidOn='2026-11-25',method='other')
        self.assertEqual(self.monthly(user)['positiveRemainingCents'],0)

    def test_negative_difference_pending_and_never_deducts_next_month(self):
        client,user,_,shift=self.prepared()
        original=self.published(user)
        self.action(user,original,'pay',amount='170',paidOn='2026-11-25',method='bank')
        self.inputs(shift,rate='20',ad='30');self.generate(shift)
        diff=self.action(user,self.confirm(user),'publish')
        self.assertEqual(diff['amount_cents'],-10000)
        self.assertEqual(self.monthly(user)['negativePendingCents'],-10000)
        self.assertEqual(client.request('/api/wages?month=2026-11')[1]['amount'],70)
        self.assertFalse(client.request('/api/wages?month=2026-12')[1]['available'])
        self.assertEqual(self.boss.request('/api/settlement/pay',self.action_body(diff,amount='100',paidOn='2026-11-25',method='bank'))[0],400)
        self.assertEqual(self.monthly(user)['paidCents'],17000)

    def test_stale_unpublished_confirmation_must_cancel_and_reconfirm(self):
        _,user,_,shift=self.prepared()
        original=self.confirm(user)
        self.inputs(shift,rate='50',ad='20');self.generate(shift)
        self.assertEqual(self.boss.request('/api/settlement/publish',self.action_body(original))[0],409)
        self.assertEqual(self.boss.request('/api/settlement/confirm',self.confirm_body(user))[0],409)
        old=self.action(user,original,'cancel')
        self.assertIsNotNone(old['cancelled_at'])
        new=self.confirm(user)
        self.assertEqual((new['kind'],new['amount_cents']),('original',23000))
        self.assertEqual(self.monthly(user)['statements'][1]['amount_cents'],17000)
        self.assertEqual(self.boss.request('/api/settlement/publish',self.action_body(old))[0],409)

    def test_published_statement_cannot_cancel_even_if_not_paid(self):
        _,user,_,_=self.prepared()
        row=self.published(user)
        self.assertEqual(self.boss.request('/api/settlement/cancel',self.action_body(row))[0],409)
        self.assertEqual(self.boss.request('/api/settlement/publish',self.action_body(row))[0],409)
        self.assertEqual(self.boss.request('/api/settlement/confirm',self.confirm_body(user))[0],409)

    def test_payment_validation_and_void_retains_history(self):
        client,user,_,_=self.prepared()
        row=self.published(user)
        for amount in ('0','-1','170.01','1.001','NaN'):
            self.assertEqual(self.boss.request('/api/settlement/pay',self.action_body(row,amount=amount,paidOn='2026-11-25',method='cash'))[0],400)
        self.assertEqual(self.boss.request('/api/settlement/pay',self.action_body(row,amount='1',paidOn='2099-01-01',method='cash'))[0],400)
        row=self.action(user,row,'pay',amount='170',paidOn='2026-11-25',method='alipay')
        payment_id=row['payments'][0]['id']
        row=self.action(user,row,'void-payment',paymentId=payment_id)
        self.assertEqual((row['paidCents'],row['remainingCents']),(0,17000))
        self.assertIsNotNone(row['payments'][0]['voided_at'])
        self.assertEqual(client.request('/api/wages?month=2026-11')[1]['amount'],170)
        self.assertEqual(self.boss.request('/api/settlement/void-payment',self.action_body(row,paymentId=payment_id))[0],409)

    def test_concurrent_confirmation_publication_and_payment_are_idempotent(self):
        client,user,_,_=self.prepared()
        def parallel(path,body):
            def send(_):
                actor=accounts.Client(client.port);actor.cookie,actor.csrf=self.boss.cookie,self.boss.csrf
                return actor.request(path,body)
            with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:return list(pool.map(send,range(2)))
        results=parallel('/api/settlement/confirm',self.confirm_body(user))
        self.assertTrue(all(r[0]==200 for r in results),results)
        row=self.monthly(user)['statements'][0]
        results=parallel('/api/settlement/publish',self.action_body(row))
        self.assertTrue(all(r[0]==200 for r in results),results)
        row=self.monthly(user)['statements'][0]
        body=self.action_body(row,amount='170',paidOn='2026-11-25',method='bank')
        results=parallel('/api/settlement/pay',body)
        self.assertTrue(all(r[0]==200 for r in results),results)
        self.assertEqual(len(self.monthly(user)['statements']),1)
        self.assertEqual(len(self.monthly(user)['statements'][0]['payments']),1)
        self.assertEqual(self.boss.request('/api/settlement/pay',{**body,'requestId':str(uuid.uuid4())})[0],409)
        self.assertEqual(self.boss.request('/api/settlement/cancel',body)[0],409)
        with closing(accounts.portal.connect(self.db_path)) as db:self.assertEqual(db.execute('SELECT COUNT(*) FROM wages').fetchone()[0],1)

    def test_employees_and_record_admins_cannot_read_or_write_settlements(self):
        client,user,_,_=self.prepared()
        self.boss.request('/api/staff/records-admin',{'id':user['id'],'enabled':True,'reason':'测试只读记录管理员'})
        for path in ('/api/settlement?month=2026-11','/api/settlement?month=2026-11&employeeId='+user['id']):self.assertEqual(client.request(path)[0],403)
        for action in ('confirm','publish','cancel','pay','void-payment'):self.assertEqual(client.request('/api/settlement/'+action,{})[0],403)
        self.assertEqual(self.boss.request('/api/settlement/confirm',{},headers={'X-CSRF-Token':'wrong'})[0],403)

    def test_missing_draft_and_stale_month_preview_block_confirmation(self):
        _,user,shops,shift=self.prepared()
        body=self.confirm_body(user)
        self.create(user,shops,'2026-11-26','evening')
        self.assertTrue(self.monthly(user)['issues'])
        self.assertEqual(self.boss.request('/api/settlement/confirm',body)[0],409)
        self.assertEqual(self.monthly(user)['statements'],[])

    def test_disabled_employee_and_zero_difference_preserve_published_total(self):
        client,user,_,shift=self.prepared()
        original=self.published(user)
        self.inputs(shift);self.generate(shift)
        zero=self.action(user,self.confirm(user),'publish')
        self.assertEqual(zero['amount_cents'],0)
        self.assertEqual(client.request('/api/wages?month=2026-11')[1]['amount'],170)
        self.boss.request('/api/staff/update',{'id':user['id'],'status':'disabled','reason':'历史工资保留'})
        result=self.boss.request('/api/settlement?month=2026-11')[1]
        self.assertEqual(result['rows'][0]['publishedCents'],17000)
        self.action(user,original,'pay',amount='170',paidOn='2026-11-25',method='bank')

    def test_legacy_wages_require_reconciliation_and_cannot_double_publish(self):
        client,user,_,_=self.prepared()
        with closing(accounts.portal.connect(self.db_path)) as db:
            db.execute('INSERT INTO wages VALUES (?,?,?,?,?)',('legacy',user['id'],'2026-11',17000,json.dumps({'legacy':True})));db.commit()
        self.assertTrue(any('旧工资' in issue for issue in self.monthly(user)['issues']))
        self.assertEqual(self.boss.request('/api/settlement/confirm',self.confirm_body(user))[0],409)
        self.assertEqual(client.request('/api/wages?month=2026-11')[1]['amount'],170)


if __name__=='__main__':unittest.main()
