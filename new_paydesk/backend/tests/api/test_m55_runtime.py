"""M55 publication, ownership and conversation contracts through real HTTP."""
from uuid import uuid4
from app.services.public_weeks import week_range
from m2_helpers import M2World, assert_error
from m3_helpers import M3World, image_bytes


def test_local_bootstrap_shares_empty_database_and_production_token_guard(tmp_path):
    import pytest
    from app.api.v1.auth import initialize_manager
    from app.core.config import Settings
    from app.core.db import connect_db
    from app.core.migrate import migrate
    from app.core.errors import AppError
    from app.schemas.auth import SetupManagerRequest
    conn=connect_db(tmp_path/'bootstrap.sqlite3')
    try:
        migrate(conn)
        settings=Settings(env='prod',setup_token='test-init-token')
        body=SetupManagerRequest(name='首位店长',password='ExamplePass123',passwordConfirm='ExamplePass123')
        with pytest.raises(AppError) as error:
            initialize_manager(conn,settings,body)
        assert error.value.code=='SETUP_TOKEN_INVALID'
        body=body.model_copy(update={'setup_token':'test-init-token'})
        user,tokens=initialize_manager(conn,settings,body)
        assert user['role']=='manager' and user['status']=='approved' and tokens is None
        with pytest.raises(AppError) as error:
            initialize_manager(conn,settings,body)
        assert error.value.code=='SETUP_ALREADY_DONE'
        assert conn.execute('SELECT COUNT(*) FROM users').fetchone()[0]==1
        assert 'ExamplePass123' not in str([dict(r) for r in conn.execute('SELECT * FROM audit')])
    finally:
        conn.close()


def test_public_week_private_until_publish_and_grab_gate(client):
    w=M2World(client)
    mine=w.schedule('e0');other=w.schedule('e1',slot='afternoon')
    before=w.call('e0','GET',f'/schedules/public-week?date={w.date}').json()
    assert before['published'] is False and before['items']==[]
    assert w.call('e0','GET','/shift-changes/colleagues/e1/shifts').json()['items']==[]
    assert_error(w.change(mine,'swap',target=other),'FORBIDDEN',403)
    plan=w.plan()
    assert_error(w.call('m0','POST','/schedules/week/publish',{'date':w.date}),'WEEK_GRAB_NOT_FINISHED')
    w.sql('UPDATE grab_plans SET closed=1 WHERE id=?',(plan,))
    key=uuid4().hex
    published=w.call('m0','POST','/schedules/week/publish',{'date':w.date},key)
    assert published.status_code==200,published.text
    assert w.call('m0','POST','/schedules/week/publish',{'date':w.date},key).json()==published.json()
    public=w.call('e0','GET',f'/schedules/public-week?date={w.date}').json()
    assert len(public['items'])==2
    assert set(public['items'][0])=={'id','date','slot','employeeId','employeeName','shopIds','shopNames','startsAt','endsAt'}
    assert len(w.call('e0','GET',f'/schedules/week?date={w.date}').json()['items'])==1
    assert len(w.call('e0','GET','/shift-changes/colleagues/e1/shifts').json()['items'])==1
    assert_error(w.claim(plan),'GRAB_NOT_OPEN')
    assert_error(w.call('e0','POST','/schedules/week/publish',{'date':w.date}),'FORBIDDEN',403)


def test_public_week_clips_inactive_shops_but_own_history_remains(client):
    w=M2World(client)
    w.schedule('e0',['A','B'])
    w.schedule('e1',['B'],slot='afternoon')
    w.call('m0','POST','/schedules/week/publish',{'date':w.date})
    w.sql("UPDATE shops SET status='inactive' WHERE id='B'")
    result=w.call('e0','GET',f'/schedules/public-week?date={w.date}').json()
    assert len(result['items'])==1 and result['items'][0]['shopIds']==['A']
    assert result['items'][0]['shopNames']==['店A']
    assert w.call('e0','GET',f'/schedules/public-week?date={w.date}&shopId=B').json()['items']==[]
    assert w.call('e0','GET',f'/schedules/week?date={w.date}').json()['items'][0]['shopIds']==['A','B']


def test_end_proof_requires_exact_shop_checkin_and_own_artifact(client,monkeypatch):
    w=M3World(client,monkeypatch)
    shift=w.schedule('e0',['A','B'])
    assert_error(w.upload('e0','proofs',shift=shift,phase='end'),'PROOF_CONFLICT')
    proof=w.proof(shift)
    assert w.checkin(shift,shops=['A']).status_code==200
    assert_error(w.upload('e0','proofs',shift=shift,shop='B',phase='end'),'PROOF_CONFLICT')
    w.legacy_enter('e1',['A'])
    assert_error(w.call('e1','GET',f"/proofs/files/{proof['mainFileId']}"),'SHOP_WINDOW_FORBIDDEN',403)
    assert w.call('m0','GET',f"/proofs/files/{proof['mainFileId']}").status_code==200
    w.at(w.now+3600)
    assert w.upload('e0','proofs',shift=shift).status_code==201
    w.at(w.now+86400)
    assert_error(w.upload('e0','proofs',shift=shift),'ARTIFACT_EDIT_EXPIRED',403)


def test_business_default_time_and_unpublished_attribution(client,monkeypatch):
    w=M3World(client,monkeypatch)
    source=w.enter('e0');target=w.legacy_enter('e1')
    eid=uuid4().hex
    upload=w.upload('e0','business-entries',shift=source,entry_id=eid).json()['fileId']
    body=w.business_body(source,target,upload)
    body.pop('occurredAt')
    assert_error(w.call('e0','PUT',f'/business-entries/{eid}',body),'FORBIDDEN',403)
    assert w.call('m0','POST','/schedules/week/publish',{'date':w.date}).status_code==200
    saved=w.call('e0','PUT',f'/business-entries/{eid}',body)
    assert saved.status_code==200,saved.text
    entry=saved.json()['entry']
    assert entry['occurredAt']==entry['firstSubmittedAt']
    w.sql('DELETE FROM schedule_public_weeks')
    w.at(w.now+60)
    body.update(version=1,reason='更正金额',amountCents=500)
    updated=w.call('e0','PUT',f'/business-entries/{eid}',body)
    assert updated.status_code==200,updated.text
    assert updated.json()['entry']['occurredAt']==entry['occurredAt']
    assert w.call('e1','GET',f"/business-entries/files/{upload}").status_code==200
    assert_error(w.call('e2','GET',f"/business-entries/files/{upload}"),'SHOP_WINDOW_FORBIDDEN',403)


def test_independent_conversations_and_protected_images(client,monkeypatch):
    w=M3World(client,monkeypatch)
    conversations=w.call('e0','GET','/chat/conversations').json()['items']
    assert {c['id'] for c in conversations}=={'general','shop:A','shop:B','shop:C'}
    uploaded=client.post('/api/v1/chat/conversations/general/upload',files={'file':('a.png',image_bytes(),'image/png')},headers=w.headers['e0'])
    assert uploaded.status_code==201,uploaded.text
    fid=uploaded.json()['fileId']
    assert_error(w.call('e1','GET',f'/chat/files/{fid}'),'FORBIDDEN',403)
    assert_error(w.call('e0','POST','/chat/conversations/shop:A/messages',{'text':'','fileIds':[fid]}),'VALIDATION_ERROR',422)
    key=uuid4().hex
    body={'text':'总群','fileIds':[fid]}
    sent=w.call('e0','POST','/chat/conversations/general/messages',body,key)
    assert sent.status_code==201,sent.text
    assert w.call('e0','POST','/chat/conversations/general/messages',body,key).json()==sent.json()
    assert w.call('e1','GET',f'/chat/files/{fid}').status_code==200
    assert w.call('m0','GET','/chat/messages?shopId=all').json()['items']==[]
    legacy=w.call('e0','POST','/chat/messages',{'shopId':'A','text':'分店','fileIds':[]})
    assert legacy.status_code==201,legacy.text
    assert len(w.call('e1','GET','/chat/conversations/shop:A/messages').json()['items'])==1
    w.sql("UPDATE shops SET status='inactive' WHERE id='A'")
    assert w.call('e1','GET','/chat/conversations/shop:A/messages').status_code==200
    assert_error(w.call('e1','POST','/chat/conversations/shop:A/messages',{'text':'停用'}),'CHAT_READ_ONLY')
    w.sql("UPDATE users SET status='disabled' WHERE id='e1'")
    assert_error(w.call('e1','GET',f'/chat/files/{fid}'),'ACCOUNT_NOT_APPROVED',403)
