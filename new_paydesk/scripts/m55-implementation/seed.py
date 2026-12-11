"""Isolated synthetic M55 browser fixture. Never opens a pre-existing database."""
from pathlib import Path
from datetime import datetime,timedelta,timezone
import json
import secrets
import sys

ROOT=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(ROOT/'backend'),str(ROOT/'backend/tests/api')]
from fastapi.testclient import TestClient
from pytest import MonkeyPatch
from app.main import create_app
from app.core.config import Settings
from app.core.security import hash_password
from app.services.public_weeks import week_range
from m4_helpers import M4World
from m3_helpers import image_bytes


def main():
    current=datetime.now(timezone(timedelta(hours=8)))
    today=current.date()
    run=ROOT/'.local/m55-implementation'/('run-'+current.strftime('%Y%m%dT%H%M%S')+'-'+secrets.token_hex(3))
    run.mkdir(parents=True,exist_ok=False)
    data=run/'data'
    password='Demo-'+secrets.token_urlsafe(18)
    patch=MonkeyPatch()
    names={'m0':'演示店长','m1':'周店长','m2':'林店长','e0':'小禾','e1':'小舟','e2':'待审核同学','e3':'已拒绝同学','e4':'停用同学','e5':'小南'}
    try:
        with TestClient(create_app(Settings(data_dir=data))) as client:
            w=M4World(client,patch,employees=6)
            for ident,name in names.items():
                w.sql('UPDATE users SET username=?,name=?,password_hash=? WHERE id=?',(name,name,hash_password(password),ident))
            for ident,status in [('e2','pending'),('e3','rejected'),('e4','disabled')]:
                w.sql('UPDATE users SET status=? WHERE id=?',(status,ident))
            for ident,name in [('A','云杉体验店'),('B','青禾体验店'),('C','已停用门店')]:
                w.sql('UPDATE shops SET name=? WHERE id=?',(name,ident))

            # One completed previous-day shift supplies a published wage and editable history.
            previous=today-timedelta(days=1)
            w.at(f'{previous}T18:10:00+08:00')
            completed=w.ready(actor='e0',shops=['A','B'],date=str(previous),slot='evening',start=120000,end=258050)
            frozen=w.snapshot(completed)
            assert frozen.status_code==201,frozen.text
            month=previous.strftime('%Y-%m')
            confirmed=w.confirm(actor='e0',month=month)
            assert confirmed.status_code==200,confirmed.text
            statement=w.publish(confirmed.json()['statement'])

            # Use the actual Beijing shift so the running browser can check into the second store.
            hour=current.hour
            if hour<6:
                active_date,slot=previous,'overnight'
            elif hour<13:
                active_date,slot=today,'morning'
            elif hour<18:
                active_date,slot=today,'afternoon'
            elif hour<23:
                active_date,slot=today,'evening'
            else:
                active_date,slot=today,'overnight'
            w.at(int(current.timestamp()))
            active=w.schedule('e0',['A','B'],str(active_date),slot)
            check=w.checkin(active,shops=['A'])
            assert check.status_code==200,check.text
            w.proof(active,shop='A')
            w.business(active,shop='A')

            monday,_=week_range(str(today))
            public_day=(datetime.fromisoformat(monday).date()+timedelta(days=7))
            source=w.schedule('e0',['A'],str(public_day),'afternoon')
            target=w.schedule('e1',['B'],str(public_day),'morning')
            for day in {str(today),str(public_day)}:
                result=w.call('m0','POST','/schedules/week/publish',{'date':day})
                assert result.status_code==200,result.text
            pending=w.change(source,kind='transfer',recipient='e1')
            assert pending.status_code==201,pending.text
            swap_source=w.schedule('e1',['A'],str(public_day+timedelta(days=1)),'evening')
            swap_target=w.schedule('e0',['B'],str(public_day+timedelta(days=1)),'morning')
            swap=w.change(swap_source,kind='swap',recipient='e0',target=swap_target)
            assert swap.status_code==201,swap.text
            # Current open grab plan lives in a separate unpublished week.
            grab_day=public_day+timedelta(days=7)
            w.date=str(grab_day)
            plan=w.plan({'A':3,'B':2},quota=2,date=str(grab_day))
            w.sql('UPDATE grab_plans SET name=? WHERE id=?',('下一期三轮抢班',plan))

            for conversation,text in [('general','欢迎来到总聊天群，大家可在这里交流。'),('shop:A','云杉门店的交接记录已准备好。'),('shop:B','青禾门店请及时完成上班打卡。')]:
                sent=w.call('m0','POST',f'/chat/conversations/{conversation}/messages',{'text':text,'fileIds':[]})
                assert sent.status_code==201,sent.text
            upload=client.post('/api/v1/chat/conversations/general/upload',files={'file':('demo.png',image_bytes(size=(320,180),color='#7c2ee6'),'image/png')},headers=w.headers['e0'])
            assert upload.status_code==201,upload.text
            sent=w.call('e0','POST','/chat/conversations/general/messages',{'text':'已收到，这是演示截图。','fileIds':[upload.json()['fileId']]})
            assert sent.status_code==201,sent.text
            w.call('m0','POST','/chat/conversations/shop:C/messages',{'text':'停用门店保留历史，只读查看。','fileIds':[]})
            w.sql("UPDATE shops SET status='inactive' WHERE id='C'")
            # Keep a historical proof inside the edit window regardless of seed hour.
            w.sql('UPDATE proofs SET first_submitted_at=?,updated_at=? WHERE shift_id=?',(int(current.timestamp())-3600,int(current.timestamp())-3600,completed['id']))
            w.sql('DELETE FROM sessions')
            counts={table:w.sql(f'SELECT COUNT(*) AS n FROM {table}')[0]['n'] for table in ('users','shops','schedules','proofs','business_entries','wage_statements','chat_messages','schedule_public_weeks')}
    finally:
        patch.undo()
    credentials={key:{'name':names[ident],'password':password} for key,ident in [('manager','m0'),('employee','e0'),('colleague','e1'),('pending','e2'),('rejected','e3'),('disabled','e4')]}
    (run/'credentials.json').write_text(json.dumps(credentials,ensure_ascii=False,indent=2),encoding='utf-8')
    summary={'synthetic':True,'createdAt':current.isoformat(),'dataDir':str(data),'dbPath':str(data/'paydesk.sqlite3'),
             'credentialsFile':str(run/'credentials.json'),'activeShiftId':active['id'],'activeShiftDate':str(active_date),'activeSlot':slot,
             'historicalShiftId':completed['id'],'publicWeek':str(public_day),'unpublishedGrabWeek':str(grab_day),
             'grabPlanId':plan,'wageMonth':month,'publishedWageCents':statement['amountCents'],'counts':counts}
    (run/'summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2),encoding='utf-8')
    (ROOT/'.local/m55-implementation/latest.txt').write_text(str(run),encoding='utf-8')
    print(json.dumps({'runDir':str(run),'summaryFile':str(run/'summary.json'),'counts':counts},ensure_ascii=False))


if __name__=='__main__':
    main()
