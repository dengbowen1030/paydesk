"""Explicit weekly publication; private schedules remain owner scoped."""
from datetime import date, timedelta
import json

from app.core.audit import record_audit
from app.core.errors import AppError
from app.services.schedules import schedule_item, epoch_iso


def week_range(day):
    selected = date.fromisoformat(day)
    monday = selected - timedelta(days=selected.weekday())
    try:
        return monday.isoformat(), (monday + timedelta(days=6)).isoformat()
    except OverflowError:
        raise AppError('VALIDATION_ERROR', 422, '日期超出完整周范围') from None


def is_published(conn, day):
    return conn.execute('SELECT 1 FROM schedule_public_weeks WHERE week_start=?', (week_range(day)[0],)).fetchone() is not None


def can_select(conn, actor, shift, *, existing_target_id=None):
    return (actor['role'] == 'manager' or shift['employee_id'] == actor['id']
            or shift['id'] == existing_target_id or is_published(conn, shift['date']))


def reject_published_overlap(conn, start, end):
    if conn.execute("SELECT 1 FROM schedule_public_weeks WHERE week_start<=? AND date(week_start,'+6 days')>=?", (end,start)).fetchone():
        raise AppError('WEEK_ALREADY_PUBLISHED',409,'该日期所属周已公开，不能创建或调整覆盖它的抢班计划')


def response(conn, day, shop_id=None):
    start,end=week_range(day)
    publication=conn.execute('SELECT * FROM schedule_public_weeks WHERE week_start=?',(start,)).fetchone()
    items=[]
    active_shops={r['id'] for r in conn.execute("SELECT id FROM shops WHERE status='active'")}
    if publication:
        for row in conn.execute("SELECT * FROM schedules WHERE date BETWEEN ? AND ? AND status='active' ORDER BY date,slot,id",(start,end)):
            shops=[identifier for identifier in json.loads(row['shop_ids_json']) if identifier in active_shops]
            if not shops:
                continue
            if shop_id and shop_id not in shops:
                continue
            item=schedule_item(conn,row)
            public={key:item[key] for key in ('id','date','slot','employeeId','employeeName','shopIds','shopNames','startsAt','endsAt')}
            names=dict(zip(public['shopIds'],public['shopNames']))
            public['shopIds']=shops
            public['shopNames']=[names[identifier] for identifier in shops]
            if shop_id:
                idx=public['shopIds'].index(shop_id)
                public['shopIds']=[shop_id]
                public['shopNames']=[public['shopNames'][idx]]
            items.append(public)
    return {'startDate':start,'endDate':end,'published':bool(publication),
            'publishedAt':epoch_iso(publication['published_at']) if publication else None,'items':items}


def publish(conn, actor, day, now, ip):
    from app.services.grab_plans import minute_epoch
    start,end=week_range(day)
    if not is_published(conn,day):
        for plan in conn.execute('SELECT * FROM grab_plans WHERE start_date<=? AND end_date>=?',(end,start)):
            if not plan['closed'] and any(minute_epoch(r['closes'])>now for r in json.loads(plan['rounds_json'])):
                raise AppError('WEEK_GRAB_NOT_FINISHED',409,'本周仍有未结束的抢班计划，请结束或关闭后公开')
        conn.execute('INSERT INTO schedule_public_weeks VALUES(?,?,?)',(start,int(now),actor['id']))
        record_audit(conn,actor_id=actor['id'],action='schedule.week.publish',target_type='schedule_week',target_id=start,after={'startDate':start,'endDate':end},ip=ip)
    return response(conn,day)
