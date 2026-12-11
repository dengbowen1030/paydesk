import copy
import json
import secrets
import unittest
from contextlib import closing
import test_portal_accounts as accounts
import test_portal_history_roster as roster_tests


class ManualShiftsTest(unittest.TestCase):
    setUp=accounts.AccountsTest.setUp
    tearDown=accounts.AccountsTest.tearDown
    employee=accounts.AccountsTest.employee
    prepare=roster_tests.HistoryRosterTest.prepare
    import_roster=roster_tests.HistoryRosterTest.import_roster

    def editing(self):
        digest,people=self.prepare();self.import_roster(digest)
        row=self.boss.request('/api/schedules/week?date=2026-10-01')[1]['rows'][0]
        shop=row['shopIds'][row['shopNames'].index('甲店')]
        status,editor=self.boss.request('/api/manual-shift?rosterId='+row['id']+'&shopId='+shop)
        self.assertEqual(status,200,editor)
        return digest,people,editor

    def body(self,editor):
        doc=copy.deepcopy(editor['document'])
        for key in ('refund','transfer','commission','deposit','cost','afterSales'):
            doc['modules'].setdefault(key,[0]);doc.setdefault('checkedModules',{})[key]=[True]*len(doc['modules'][key])
        return {'digest':editor['digest'],'entryId':editor['entryId'],'sourceOrdinal':editor['sourceOrdinal'],
                'version':editor['version'],'document':doc,'reason':'手工核对修订','requestId':secrets.token_hex(16)}

    def test_edit_recalculates_week_and_month_preserves_originals_and_current_payroll(self):
        digest,_,editor=self.editing();body=self.body(editor)
        body['document']['modules']['refund']=[10,5];body['document']['checkedModules']['refund']=[True,False]
        with closing(accounts.portal.connect(self.db_path)) as db:before=db.execute('SELECT data_json FROM legacy_archives WHERE digest=?',(digest,)).fetchone()[0]
        status,saved=self.boss.request('/api/manual-shift/save',body)
        self.assertEqual(status,200,saved);self.assertEqual(saved['amountCents'],2950)
        week=self.boss.request('/api/schedules/week?date=2026-10-01')[1]['rows'][0]
        self.assertEqual(sorted(week['historyWages'].values()),[0,2950])
        report=self.boss.request('/api/history/report?digest='+digest+'&month=2026-10')[1]
        self.assertEqual(report['wages'][0]['totalCents'],2450)
        rows=self.boss.request('/api/history/records?digest='+digest+'&kind=shifts')[1]['rows']
        edited=next(r for r in rows if r.get('manualVersion'))
        self.assertEqual(edited['source']['modules']['refund'],[10,5]);self.assertNotIn('refund',edited['originalSource']['modules'])
        self.assertTrue(self.boss.request('/api/data/check',{})[1]['ok'])
        with closing(accounts.portal.connect(self.db_path)) as db:
            self.assertEqual(before,db.execute('SELECT data_json FROM legacy_archives WHERE digest=?',(digest,)).fetchone()[0])
            for table in ('schedules','payroll_snapshots','wages','wage_statements'):
                self.assertEqual(db.execute('SELECT count(*) FROM '+table).fetchone()[0],0)

    def test_add_manual_record_and_edit_again(self):
        digest,_,editor=self.editing();body=self.body(editor)
        body.update(entryId='',sourceOrdinal=None,version=0)
        body['document']['date']='2026-10-02';body['document']['modules']['commute']['end']=[200]
        status,saved=self.boss.request('/api/manual-shift/save',body)
        self.assertEqual(status,200,saved);self.assertEqual(saved['amountCents'],11000)
        week=self.boss.request('/api/schedules/week?date=2026-10-02')[1]['rows']
        new=next(r for r in week if r['date']=='2026-10-02')
        status,next_editor=self.boss.request('/api/manual-shift?rosterId='+new['id']+'&shopId='+new['shopIds'][0])
        self.assertEqual(status,200,next_editor);self.assertEqual(next_editor['entryId'],saved['entryId'])
        next_body=self.body(next_editor);next_body['document']['adSpend']=20
        status,result=self.boss.request('/api/manual-shift/save',next_body)
        self.assertEqual(status,200,result);self.assertEqual(result['amountCents'],12000)
        self.assertEqual(self.boss.request('/api/history/records?digest='+digest+'&kind=shifts')[1]['total'],3)

    def test_duplicate_and_stale_version_and_idempotent_retry(self):
        _,_,editor=self.editing();body=self.body(editor)
        first=self.boss.request('/api/manual-shift/save',body)
        self.assertEqual(first[0],200,first)
        self.assertEqual(self.boss.request('/api/manual-shift/save',body),first)
        self.assertEqual(self.boss.request('/api/manual-shift/save',body|{'reason':'different'})[0],409)
        self.assertEqual(self.boss.request('/api/manual-shift/save',body|{'requestId':secrets.token_hex(16)})[0],409)
        duplicate=body|{'entryId':'','sourceOrdinal':None,'version':0,'requestId':secrets.token_hex(16)}
        self.assertEqual(self.boss.request('/api/manual-shift/save',duplicate)[0],409)
        with closing(accounts.portal.connect(self.db_path)) as db:self.assertEqual(db.execute('SELECT count(*) FROM manual_shift_events').fetchone()[0],1)

    def test_move_date_rebuilds_projection_without_duplication(self):
        _,_,editor=self.editing();body=self.body(editor);body['document']['date']='2026-10-03'
        status,result=self.boss.request('/api/manual-shift/save',body);self.assertEqual(status,200,result)
        week=self.boss.request('/api/schedules/week?date=2026-10-01')[1]['rows']
        self.assertEqual(sorted(r['date'] for r in week),['2026-10-01','2026-10-03'])
        self.assertEqual(sum(sum(r['historyWages'].values()) for r in week),4000)

    def test_validation_permissions_and_no_partial_write(self):
        _,people,editor=self.editing();body=self.body(editor)
        client=accounts.Client(self.server.server_port)
        client.request('/api/login',{'username':people[0]['email'],'password':people[0]['password']})
        self.assertEqual(client.request('/api/manual-shift?rosterId=x')[0],403)
        self.assertEqual(client.request('/api/manual-shift/save',body)[0],403)
        self.assertEqual(self.boss.request('/api/manual-shift/save',body,{'X-CSRF-Token':'bad'})[0],403)
        for mutate in ('many','flags','nan'):
            invalid=copy.deepcopy(body)
            if mutate=='many':invalid['document']['modules']['commute']['start']=[0]*6
            elif mutate=='flags':invalid['document']['checkedModules']['refund']=[]
            else:invalid['document']['modules']['refund']=[float('nan')]
            self.assertEqual(self.boss.request('/api/manual-shift/save',invalid)[0],400)
        with closing(accounts.portal.connect(self.db_path)) as db:self.assertEqual(db.execute('SELECT count(*) FROM manual_shift_entries').fetchone()[0],0)

    def test_modified_manual_cache_is_detected(self):
        _,_,editor=self.editing();body=self.body(editor)
        self.assertEqual(self.boss.request('/api/manual-shift/save',body)[0],200)
        with closing(accounts.portal.connect(self.db_path)) as db:
            db.execute('UPDATE manual_shift_entries SET amount_cents=amount_cents+1');db.commit()
        report=self.boss.request('/api/data/check',{})[1]
        self.assertFalse(report['ok']);self.assertTrue(any(r['kind']=='manual' for r in report['issues']))
