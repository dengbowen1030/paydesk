import concurrent.futures
import io
import json
import time
import unittest
import uuid
from contextlib import closing
from urllib.parse import urlencode
from unittest.mock import patch
from datetime import datetime

import test_portal_accounts as accounts
import test_portal_scheduling as schedules
import test_portal_proofs as proofs_tests


class BusinessTest(unittest.TestCase):
    setUp=accounts.AccountsTest.setUp
    tearDown=accounts.AccountsTest.tearDown
    employee=accounts.AccountsTest.employee
    fixture=schedules.SchedulingTest.fixture
    create=schedules.SchedulingTest.create
    raw=proofs_tests.ProofsTest.raw

    def context(self):
        client,user,shops=self.fixture()
        other,person=self.employee('person-b',approved=True)
        source=self.create(user,shops,'2026-11-25','evening')
        target=self.create(person,shops,'2026-11-24','morning')
        return client,other,source,target,shops

    def entry(self,client,source,shop,kind='refund',target=None):
        entry_id='entry_'+str(uuid.uuid4())
        stream=io.BytesIO()
        accounts.portal.proofs.Image.new('RGB',(8,8),'red').save(stream,format='PNG')
        query=urlencode({'entryId':entry_id,'sourceShiftId':source['id'],'shopId':shop})
        status,data=self.raw(client,'/api/business-files?'+query,stream.getvalue())
        self.assertEqual(status,200,data)
        return {'id':entry_id,'sourceShiftId':source['id'],'targetShiftId':(target or source)['id'],
                'shopId':shop,'type':kind,'amount':'30.25','occurredAt':'2026-11-25T18:12:00+08:00',
                'files':[data['id']],'note':'测试业务','version':0,'reason':'','requestId':str(uuid.uuid4())}

    def test_six_categories_and_formula_mapping(self):
        client,_,source,_,shops=self.context()
        for kind in accounts.portal.business.KINDS:
            body=self.entry(client,source,shops[0],kind)
            self.assertEqual(client.request('/api/business/save',body)[0],200)
        result=client.request('/api/business?sourceShiftId='+source['id'])[1]
        self.assertEqual(len(result['rows']),6)
        mapping={r['type']:r['formulaModule'] for r in result['rows']}
        self.assertEqual(mapping['usedDeposit'],'commission')
        self.assertEqual(mapping['deposit'],'deposit')
        self.assertTrue(all(r['amount']==30.25 for r in result['rows']))
        with closing(accounts.portal.connect(self.db_path)) as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM wages').fetchone()[0],0)

    def test_proxy_historical_refund_preserves_submitter_and_target(self):
        client,other,source,target,shops=self.context()
        body=self.entry(client,source,shops[0],target=target)
        result=client.request('/api/business/save',{**body,'submitterId':target['employeeId']})[1]['entry']
        self.assertEqual(result['submitterId'],source['employeeId'])
        self.assertEqual(result['target']['date'],'2026-11-24')
        self.assertEqual(result['source']['date'],'2026-11-25')
        received=other.request('/api/business?sourceShiftId='+target['id'])[1]['rows'][0]
        self.assertFalse(received['canEdit'])
        self.assertEqual(other.request('/api/business/save',{**body,'version':1,'reason':'归属人尝试修改'})[0],403)
        self.assertEqual(self.raw(other,'/api/business-files/'+body['files'][0])[0],200)

    def test_target_picker_redacted_and_transfer_proxy_allowed(self):
        client,other,source,target,shops=self.context()
        query=urlencode({'sourceShiftId':source['id'],'shopId':shops[0],'date':'2026-11-24'})
        choices=client.request('/api/business/targets?'+query)[1]['rows']
        self.assertEqual(choices[0]['id'],target['id'])
        self.assertFalse(any(k in json.dumps(choices) for k in ('username','amount','password','rate','details')))
        body=self.entry(client,source,shops[0],kind='transfer',target=target)
        self.assertEqual(client.request('/api/business/save',body)[0],200)
        self.assertEqual(other.request('/api/business/targets?'+query)[0],403)

    def test_all_categories_proxy_actual_work_windows_and_edit_keeps_original_window(self):
        client,other,source,target,shops=self.context()
        person={'id':target['employeeId']}
        following=self.create(person,shops,'2026-11-26','morning')
        timestamp=lambda value:int(datetime.fromisoformat(value+'+08:00').timestamp())
        before=timestamp('2026-11-25T19:00:00')
        boundary=timestamp('2026-11-26T06:10:00')
        with closing(accounts.portal.connect(self.db_path)) as db:
            for shift,at in ((target,before-86400),(following,boundary)):
                db.execute('INSERT INTO work_entries(shift_id,shop_id,employee_id,entered_at) VALUES (?,?,?,?)',(shift['id'],shops[0],target['employeeId'],at))
            db.commit()
        saved=[]
        for kind in accounts.portal.business.KINDS:
            body={**self.entry(client,source,shops[0],kind,target),'attributionMode':'window','targetEmployeeId':target['employeeId']}
            with patch('business.time.time',return_value=before):
                status,result=client.request('/api/business/save',body)
            self.assertEqual(status,200,result)
            self.assertEqual(result['entry']['targetShiftId'],target['id'])
            self.assertEqual(result['entry']['submitterId'],source['employeeId'])
            saved.append(body)
        body={**self.entry(client,source,shops[0],'transfer',target),'attributionMode':'window','targetEmployeeId':target['employeeId']}
        with patch('business.time.time',return_value=boundary):
            self.assertEqual(client.request('/api/business/save',body)[0],409)
            status,result=client.request('/api/business/save',{**body,'targetShiftId':following['id']})
        self.assertEqual(status,200,result)
        self.assertEqual(result['entry']['targetShiftId'],following['id'])
        with patch('business.time.time',return_value=boundary+1):
            status,result=client.request('/api/business/save',{**saved[0],'version':1,'reason':'修改不移动原窗口','requestId':str(uuid.uuid4())})
        self.assertEqual(status,200,result)
        self.assertEqual(result['entry']['targetShiftId'],target['id'])

    def test_window_edit_not_reassigned_by_a_later_start_in_the_same_second(self):
        client,other,source,target,shops=self.context()
        following=self.create({'id':target['employeeId']},shops,'2026-11-26','morning')
        at=int(time.time())
        with closing(accounts.portal.connect(self.db_path)) as db:
            db.execute('INSERT INTO work_entries(shift_id,shop_id,employee_id,entered_at) VALUES (?,?,?,?)',(target['id'],shops[0],target['employeeId'],at-10));db.commit()
        body={**self.entry(client,source,shops[0],target=target),'attributionMode':'window','targetEmployeeId':target['employeeId']}
        with patch('business.time.time',return_value=at):
            status,result=client.request('/api/business/save',body)
        self.assertEqual(status,200,result)
        with closing(accounts.portal.connect(self.db_path)) as db:
            db.execute('INSERT INTO work_entries(shift_id,shop_id,employee_id,entered_at) VALUES (?,?,?,?)',(following['id'],shops[0],target['employeeId'],at));db.commit()
        status,result=client.request('/api/business/save',{**body,'version':1,'reason':'保留首次提交窗口','requestId':str(uuid.uuid4())})
        self.assertEqual(status,200,result)
        self.assertEqual(result['entry']['targetShiftId'],target['id'])

    def test_image_amount_and_access_validation(self):
        client,other,source,target,shops=self.context()
        body=self.entry(client,source,shops[0])
        for override in ({'files':[]},{'files':body['files']*4},{'amount':'-30'},{'amount':'1.001'},{'amount':'NaN'}):
            self.assertEqual(client.request('/api/business/save',{**body,**override})[0],400)
        second=self.entry(client,source,shops[0])
        self.assertEqual(client.request('/api/business/save',{**body,'files':second['files']})[0],400)
        self.assertEqual(client.request('/api/business/save',body)[0],200)
        self.assertEqual(self.raw(other,'/api/business-files/'+body['files'][0])[0],403)
        self.assertEqual(other.request('/api/business?sourceShiftId='+source['id'])[0],403)
        self.assertEqual(self.raw(accounts.Client(client.port),'/api/business-files/'+body['files'][0])[0],401)

    def test_edit_window_history_and_pending_reset(self):
        client,_,source,_,shops=self.context()
        body=self.entry(client,source,shops[0])
        original=client.request('/api/business/save',body)[1]['entry']
        with closing(accounts.portal.connect(self.db_path)) as db:
            db.execute("UPDATE business_entries SET checked_status='confirmed'")
            db.commit()
        edited={**body,'version':1,'amount':'31.25','reason':'更正金额','requestId':str(uuid.uuid4())}
        result=client.request('/api/business/save',edited)[1]['entry']
        self.assertEqual(result['checkedStatus'],'pending')
        self.assertEqual(result['firstSubmittedAt'],original['firstSubmittedAt'])
        with closing(accounts.portal.connect(self.db_path)) as db:
            db.execute('UPDATE business_entries SET first_submitted_at=?',(int(time.time())-86401,))
            db.commit()
        edited={**edited,'version':2,'requestId':str(uuid.uuid4())}
        self.assertEqual(client.request('/api/business/save',edited)[0],403)
        self.assertEqual(self.boss.request('/api/business/save',{**edited,'reason':''})[0],400)
        self.assertEqual(self.boss.request('/api/business/save',edited)[0],200)
        row=self.boss.request('/api/business?sourceShiftId='+source['id'])[1]['rows'][0]
        self.assertEqual(len(row['history']),3)
        self.assertEqual(row['history'][-1]['after']['amount'],30.25)
        self.assertEqual(row['submitterId'],source['employeeId'])

    def test_concurrent_retry_one_record_and_source_target_lock(self):
        client,_,source,target,shops=self.context()
        body=self.entry(client,source,shops[0],target=target)
        def submit(_):
            actor=accounts.Client(client.port)
            actor.cookie,actor.csrf=client.cookie,client.csrf
            return actor.request('/api/business/save',body)[0]
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(list(pool.map(submit,range(2))),[200,200])
        row=client.request('/api/business?sourceShiftId='+source['id'])[1]['rows'][0]
        self.assertEqual((row['version'],len(row['history'])),(1,1))
        with closing(accounts.portal.connect(self.db_path)) as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM schedules WHERE work_started=1').fetchone()[0],2)
        accounts.portal.initialize(self.db_path)
        self.assertEqual(len(client.request('/api/business?sourceShiftId='+source['id'])[1]['rows']),1)


if __name__=='__main__':
    unittest.main(verbosity=2)
