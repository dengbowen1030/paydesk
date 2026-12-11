import concurrent.futures
import http.client
import io
import json
import time
import unittest
import uuid
from contextlib import closing
from urllib.parse import urlencode

import test_portal_accounts as accounts
import test_portal_scheduling as schedules


class ProofsTest(unittest.TestCase):
    setUp=accounts.AccountsTest.setUp
    tearDown=accounts.AccountsTest.tearDown
    employee=accounts.AccountsTest.employee
    fixture=schedules.SchedulingTest.fixture
    create=schedules.SchedulingTest.create

    def test_batch_multishop_atomicity_and_retry(self):
        client,user,shops=self.fixture();shift=self.create(user,shops,'2026-11-25','evening')
        images=[self.upload(client,shift,shop) for shop in shops]
        items=[self.body(shift,shop,image) for shop,image in zip(shops,images)]
        bad={**items[1],'version':99}
        body={'requestId':str(uuid.uuid4()),'items':[items[0],bad]}
        self.assertEqual(client.request('/api/proofs/save-batch',body)[0],409)
        self.assertEqual(client.request('/api/proofs?shiftId='+shift['id'])[1]['rows'],[])
        body={'requestId':str(uuid.uuid4()),'items':items}
        first=client.request('/api/proofs/save-batch',body)
        self.assertEqual(first[0],200,first)
        self.assertEqual(client.request('/api/proofs/save-batch',body),first)
        self.assertEqual(len(client.request('/api/proofs?shiftId='+shift['id'])[1]['rows']),2)

    def raw(self,client,path,payload=None):
        connection=http.client.HTTPConnection('127.0.0.1',client.port,timeout=10)
        connection.request('POST' if payload is not None else 'GET',path,payload,
                           {'Cookie':client.cookie,'X-CSRF-Token':client.csrf,'Content-Type':'image/png'})
        response=connection.getresponse()
        data=response.read()
        if response.getheader('Content-Type','').startswith('application/json'):
            data=json.loads(data)
        status=response.status
        connection.close()
        return status,data

    def upload(self,client,shift,shop,phase='start',color='red'):
        stream=io.BytesIO()
        accounts.portal.proofs.Image.new('RGB',(8,8),color).save(stream,format='PNG')
        query=urlencode({'shiftId':shift['id'],'shopId':shop,'phase':phase})
        status,data=self.raw(client,'/api/proof-files?'+query,stream.getvalue())
        self.assertEqual(status,200,data)
        return data['id']

    def body(self,shift,shop,main,phase='start',**overrides):
        return {'shiftId':shift['id'],'shopId':shop,'phase':phase,'version':0,
                'mainFile':main,'extraFiles':[],'note':'材料备注','reason':'',
                'requestId':str(uuid.uuid4()),**overrides}

    def test_four_independent_store_phase_records_and_limits(self):
        client,user,shops=self.fixture()
        shift=self.create(user,shops)
        ids=[]
        for shop in shops:
            for phase in ('start','end'):
                main=self.upload(client,shift,shop,phase)
                ids.append(main)
                extras=[self.upload(client,shift,shop,phase,color=c) for c in ('blue','green','yellow')]
                body=self.body(shift,shop,main,phase,extraFiles=extras)
                self.assertEqual(client.request('/api/proofs/save',body)[0],200)
        result=client.request('/api/proofs?shiftId='+shift['id'])[1]
        self.assertEqual(len(result['rows']),4)
        self.assertEqual(len(set(ids)),4)
        self.assertTrue(result['shift']['workStarted'])
        self.assertTrue(all(len(r['extraFiles'])==3 for r in result['rows']))
        accounts.portal.initialize(self.db_path)
        self.assertEqual(len(client.request('/api/proofs?shiftId='+shift['id'])[1]['rows']),4)

    def test_file_and_proof_privacy_and_context_validation(self):
        client,user,shops=self.fixture()
        other,_=self.employee('outsider',approved=True)
        shift=self.create(user,shops)
        main=self.upload(client,shift,shops[0])
        self.assertEqual(other.request('/api/proofs?shiftId='+shift['id'])[0],403)
        self.assertEqual(self.raw(other,'/api/proof-files/'+main)[0],403)
        self.assertEqual(self.raw(accounts.Client(client.port),'/api/proof-files/'+main)[0],401)
        self.assertEqual(self.raw(self.boss,'/api/proof-files/'+main)[0],200)
        self.assertEqual(client.request('/api/proofs/save',self.body(shift,shops[1],main))[0],400)
        self.assertEqual(self.raw(other,'/api/proof-files?'+urlencode({'shiftId':shift['id'],'shopId':shops[0],'phase':'start'}),b'bad')[0],403)

    def test_invalid_images_main_required_and_too_many_extras(self):
        client,user,shops=self.fixture()
        shift=self.create(user,shops)
        query=urlencode({'shiftId':shift['id'],'shopId':shops[0],'phase':'start'})
        self.assertEqual(self.raw(client,'/api/proof-files?'+query,b'<svg>not a raster image</svg>')[0],400)
        main=self.upload(client,shift,shops[0])
        self.assertEqual(client.request('/api/proofs/save',self.body(shift,shops[0],''))[0],400)
        self.assertEqual(client.request('/api/proofs/save',self.body(shift,shops[0],main,extraFiles=[main]*4))[0],400)
        self.assertEqual(client.request('/api/proofs/save',self.body(shift,shops[0],main,extraFiles=[main]))[0],400)

    def test_twenty_four_hours_do_not_reset_and_boss_reason(self):
        client,user,shops=self.fixture()
        shift=self.create(user,shops)
        main=self.upload(client,shift,shops[0])
        first=client.request('/api/proofs/save',self.body(shift,shops[0],main))[1]['proof']
        change=self.body(shift,shops[0],main,version=1,reason='更正备注',note='已更正')
        result=client.request('/api/proofs/save',change)[1]['proof']
        self.assertEqual(result['firstSubmittedAt'],first['firstSubmittedAt'])
        expired=int(time.time())-86401
        with closing(accounts.portal.connect(self.db_path)) as db:
            db.execute('UPDATE proofs SET first_submitted_at=?',(expired,))
            db.commit()
        change=self.body(shift,shops[0],main,version=2,reason='再次更正')
        self.assertEqual(client.request('/api/proofs/save',change)[0],403)
        self.assertEqual(self.boss.request('/api/proofs/save',{**change,'reason':''})[0],400)
        result=self.boss.request('/api/proofs/save',change)[1]['proof']
        self.assertEqual(result['firstSubmittedAt'],expired)
        row=self.boss.request('/api/proofs?shiftId='+shift['id'])[1]['rows'][0]
        self.assertEqual(len(row['history']),3)
        self.assertEqual(row['history'][0]['before']['note'],'已更正')

    def test_idempotent_concurrent_save_and_schedule_lock(self):
        client,user,shops=self.fixture()
        shift=self.create(user,shops)
        main=self.upload(client,shift,shops[0])
        body=self.body(shift,shops[0],main)
        def submit(_):
            actor=accounts.Client(client.port)
            actor.cookie,actor.csrf=client.cookie,client.csrf
            return actor.request('/api/proofs/save',body)[0]
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(list(pool.map(submit,range(2))),[200,200])
        row=client.request('/api/proofs?shiftId='+shift['id'])[1]['rows'][0]
        self.assertEqual((row['version'],len(row['history'])),(1,1))
        self.assertEqual(client.request('/api/proofs/save',{**body,'requestId':str(uuid.uuid4())})[0],409)
        latest=self.boss.request('/api/schedules?date='+shift['date'])[1]['rows'][0]
        self.assertEqual(self.boss.request('/api/schedules/cancel',{**latest,'reason':'不能直接取消'})[0],409)


if __name__=='__main__':
    unittest.main(verbosity=2)
