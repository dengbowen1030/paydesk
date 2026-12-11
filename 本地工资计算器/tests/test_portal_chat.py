"""聊天接口：分店授权、图片、增量、搜索、幂等及撤权。"""
import concurrent.futures
import io
import json
import secrets
import time
import unittest
from contextlib import closing
from datetime import datetime,timezone,timedelta
from types import SimpleNamespace
from unittest.mock import patch
from urllib.parse import urlencode
import test_portal_accounts as accounts
import test_portal_proofs as materials


class ChatTest(unittest.TestCase):
    setUp=accounts.AccountsTest.setUp
    tearDown=accounts.AccountsTest.tearDown
    employee=accounts.AccountsTest.employee
    raw=materials.ProofsTest.raw

    def fixture(self):
        self.a,self.ua=self.employee('alice',approved=True);self.b,self.ub=self.employee('bob',approved=True)
        for name in ('店A','店B'):self.assertEqual(self.boss.request('/api/shops/create',{'name':name,'reason':'聊天测试'})[0],200)
        self.shops=[r['id'] for r in self.boss.request('/api/shops')[1]['rows']]
        self.day=datetime.now(timezone(timedelta(hours=8))).date().isoformat()
        self.grant(self.ua,self.shops[:1]);self.grant(self.ub,self.shops[1:])

    def grant(self,user,shops):
        with closing(accounts.portal.connect(self.db_path)) as db:
            now=int(time.time())
            old=db.execute("SELECT * FROM schedules WHERE employee_id=? AND date=? AND slot='morning' AND status='active'",(user['id'],self.day)).fetchone()
            shift=old['id'] if old else 'shift_'+secrets.token_hex(8)
            if old:db.execute('UPDATE schedules SET shop_ids_json=? WHERE id=?',(json.dumps(sorted(set(json.loads(old['shop_ids_json']))|set(shops))),shift))
            else:db.execute('INSERT INTO schedules(id,date,slot,employee_id,shop_ids_json,work_started,created_at,updated_at) VALUES (?,?,?,?,?,1,?,?)',
                            (shift,self.day,'morning',user['id'],json.dumps(shops),now,now))
            for shop in shops:db.execute('INSERT OR IGNORE INTO work_entries(shift_id,shop_id,employee_id,entered_at) VALUES (?,?,?,?)',(shift,shop,user['id'],now))
            db.commit()

    def send(self,client=None,text='聊天测试',shop=None,**extra):
        return (client or self.a).request('/api/chat/send',{'requestId':secrets.token_hex(16),'shopId':shop or self.shops[0],'text':text,'files':[],**extra})

    def listing(self,client=None,**params):
        return (client or self.a).request('/api/chat?'+urlencode({'date':self.day,**params}))

    def image(self,client=None,shop=None,color='red'):
        stream=io.BytesIO();accounts.portal.proofs.Image.new('RGB',(8,8),color).save(stream,format='PNG')
        status,result=self.raw(client or self.a,'/api/chat-files?'+urlencode({'shopId':shop or self.shops[0]}),stream.getvalue())
        self.assertEqual(status,200,result);return result['id']

    def test_shop_isolation_global_aggregation_and_no_salary_fields(self):
        self.fixture();self.assertEqual(self.send()[0],200)
        self.assertEqual(self.send(client=self.b,shop=self.shops[1],text='店B消息')[0],200)
        self.assertEqual(self.listing()[1]['shopIds'],self.shops[:1]);self.assertEqual(len(self.listing()[1]['rows']),1)
        self.assertEqual(len(self.listing(client=self.boss)[1]['rows']),2)
        self.assertEqual(self.listing(shopId=self.shops[1])[0],403)
        self.assertEqual(self.send(shop=self.shops[1])[0],403)
        self.assertEqual(self.send(shop='all')[0],404)
        self.assertNotIn('username',json.dumps(self.listing()[1]));self.assertNotIn('wage',json.dumps(self.listing()[1]))

    def test_text_validation_and_read_write_auth_csrf(self):
        self.fixture()
        self.assertEqual(self.listing(client=accounts.Client(self.server.server_port))[0],401)
        for override in ({'text':''},{'text':' '*8},{'text':[]},{'text':'a'*2001},{'files':['a']*4},{'files':[[]]},{'shopId':[]}):
            self.assertEqual(self.send(**override)[0],400)
        body={'requestId':secrets.token_hex(16),'shopId':self.shops[0],'text':'越权','files':[]}
        self.assertEqual(self.a.request('/api/chat/send',body,{'X-CSRF-Token':'invalid'})[0],403)
        self.assertEqual(self.a.request('/api/chat/send',body,{'Origin':'https://example.invalid'})[0],403)
        self.assertEqual(self.listing()[1]['rows'],[])

    def test_admin_read_only_except_recent_work_and_boss_writes(self):
        self.fixture()
        self.assertEqual(self.boss.request('/api/staff/records-admin',{'id':self.ua['id'],'enabled':True,'reason':'记录管理员测试'})[0],200)
        listing=self.listing()[1];self.assertEqual(set(listing['shopIds']),set(self.shops));self.assertEqual(listing['sendShopIds'],self.shops[:1])
        self.assertEqual(self.send(shop=self.shops[1])[0],403)
        self.assertEqual(self.send(client=self.boss,shop=self.shops[1])[0],200)
        self.assertEqual(len(self.listing()[1]['rows']),1)

    def test_image_draft_ownership_publish_and_context_limits(self):
        self.fixture();file_id=self.image();self.assertEqual(self.image(),file_id)
        self.assertEqual(self.raw(self.boss,'/api/chat-files/'+file_id)[0],403)
        self.assertEqual(self.raw(self.a,'/api/chat-files/'+file_id)[0],200)
        self.grant(self.ub,self.shops[:1])
        self.assertEqual(self.raw(self.b,'/api/chat-files/'+file_id)[0],403)
        self.assertEqual(self.send(client=self.b,files=[file_id])[0],400)
        self.assertEqual(self.send(client=self.boss,shop=self.shops[1],files=[file_id])[0],400)
        self.assertEqual(self.send(text='',files=[file_id])[0],200)
        self.assertEqual(self.raw(self.b,'/api/chat-files/'+file_id)[0],200)
        self.assertEqual(self.raw(self.boss,'/api/chat-files/'+file_id)[0],200)
        self.assertEqual(self.raw(self.a,'/api/proof-files/'+file_id)[0],404)
        self.assertEqual(self.send(files=[file_id,file_id])[0],400)
        self.assertEqual(self.send(files=[file_id,self.image(color='blue'),self.image(color='green')])[0],200)

    def test_image_content_validation_and_missing_file(self):
        self.fixture()
        path='/api/chat-files?'+urlencode({'shopId':self.shops[0]})
        for payload in (b'not png',b'<svg></svg>',b'\x89PNG\r\n\x1a\n'):
            self.assertEqual(self.raw(self.a,path,payload)[0],400)
        file_id=self.image()
        with closing(accounts.portal.connect(self.db_path)) as db:
            ext=db.execute('SELECT extension FROM chat_files WHERE id=?',(file_id,)).fetchone()['extension']
        (self.server.proof_root/(file_id+'.'+ext)).unlink()
        self.assertEqual(self.raw(self.a,'/api/chat-files/'+file_id)[0],404)

    def test_revocation_blocks_own_messages_and_old_image_links(self):
        self.fixture();file_id=self.image();self.send(files=[file_id])
        # 4位后来员工进入本店，移出原发送人；与真实上班接口共用同一访问窗口。
        with closing(accounts.portal.connect(self.db_path)) as db:
            old=db.execute('SELECT * FROM users WHERE id=?',(self.ub['id'],)).fetchone()
            for i in range(4):
                user='replacement_'+str(i)
                db.execute('INSERT INTO users VALUES (?,?,?,?,?,?,?)',(user,user,user,old['password_hash'],'employee','approved',int(time.time())))
            db.commit()
        for i in range(4):self.grant({'id':'replacement_'+str(i)},self.shops[:1])
        self.assertEqual(self.listing()[0],403)
        self.assertEqual(self.raw(self.a,'/api/chat-files/'+file_id)[0],403)
        self.assertEqual(self.send()[0],403)
        self.assertEqual(self.listing(client=self.boss)[0],200)

    def test_incremental_cursor_search_and_literal_html(self):
        self.fixture();text='<img src=x onerror=alert(1)> 退款同步测试 %_'
        self.send(text=text);initial=self.listing()[1];cursor=initial['cursor']
        self.assertEqual(initial['rows'][0]['text'],text)
        self.assertEqual(self.listing(after=cursor)[1]['rows'],[])
        self.send(text='第二条消息');new=self.listing(after=cursor)[1]
        self.assertEqual(len(new['rows']),1);self.assertGreater(new['cursor'],cursor)
        self.assertEqual(len(self.listing(q='%_')[1]['rows']),1)
        self.assertEqual(len(self.listing(q='退款同步')[1]['rows']),1)
        self.assertEqual(self.listing(q='未出现')[1]['rows'],[])

    def test_history_and_incremental_pagination_never_skip_messages(self):
        self.fixture()
        with closing(accounts.portal.connect(self.db_path)) as db:
            for i in range(205):db.execute('INSERT INTO chat_messages(shop_id,sender_id,text,files_json,date,created_at) VALUES (?,?,?,\'[]\',?,?)',(self.shops[0],self.ua['id'],str(i),self.day,int(time.time())))
            db.commit()
        newest=self.listing()[1];self.assertEqual(len(newest['rows']),100);self.assertTrue(newest['hasMore'])
        older=self.listing(before=newest['oldest'])[1];self.assertEqual(len(older['rows']),100)
        first=self.listing(before=older['oldest'])[1];self.assertEqual(len(first['rows']),5);self.assertFalse(first['hasMore'])
        incremental=self.listing(after=first['cursor'])[1];self.assertEqual(len(incremental['rows']),100);self.assertTrue(incremental['hasMore'])
        final=self.listing(after=incremental['cursor'])[1];self.assertEqual(len(final['rows']),100);self.assertFalse(final['hasMore'])
        self.assertEqual(len({r['id'] for batch in (newest,older,first) for r in batch['rows']}),205)

    def test_retry_and_concurrent_send_only_one_message(self):
        self.fixture();key=secrets.token_hex(16)
        def submit(_):
            client=accounts.Client(self.server.server_port);client.cookie,client.csrf=self.a.cookie,self.a.csrf
            return self.send(client=client,requestId=key)
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:results=list(pool.map(submit,range(2)))
        self.assertEqual(results[0],results[1]);self.assertEqual(results[0][0],200)
        self.assertEqual(self.send(text='改内容',requestId=key)[0],409)
        self.assertEqual(len(self.listing()[1]['rows']),1)
        accounts.portal.initialize(self.db_path);self.assertEqual(len(self.listing()[1]['rows']),1)

    def test_beijing_date_and_no_effect_on_business_or_wages(self):
        self.fixture();stamp=datetime(2026,11,25,16,1,tzinfo=timezone.utc).timestamp()
        with patch('chat.time',SimpleNamespace(time=lambda:stamp)):
            status,result=self.send();self.assertEqual(status,200);self.assertEqual(result['date'],'2026-11-26')
        with closing(accounts.portal.connect(self.db_path)) as db:
            for table in ('proofs','business_entries','payroll_snapshots','wages'):
                self.assertEqual(db.execute('SELECT COUNT(*) FROM '+table).fetchone()[0],0)

    def test_inactive_shop_readonly_disabled_account_and_invalid_queries(self):
        self.fixture();self.send()
        self.assertEqual(self.boss.request('/api/shops/update',{'id':self.shops[0],'name':'店A','status':'inactive','reason':'停用测试'})[0],200)
        self.assertEqual(self.listing()[0],200);self.assertEqual(self.listing()[1]['sendShopIds'],[]);self.assertEqual(self.send()[0],409)
        for params in ({'after':'bad'},{'before':'-1'},{'after':1,'before':2},{'q':'a'*201},{'date':'bad'}):self.assertEqual(self.listing(**params)[0],400)
        self.assertEqual(self.boss.request('/api/staff/update',{'id':self.ua['id'],'status':'disabled','reason':'停用测试'})[0],200)
        self.assertEqual(self.listing()[0],401)


if __name__=='__main__':unittest.main(verbosity=2)
