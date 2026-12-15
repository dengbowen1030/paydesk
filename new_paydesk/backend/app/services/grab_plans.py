"""Three-round allocation; callers hold the process writer lock and transaction."""
from collections import defaultdict
from datetime import datetime
import json
import secrets

from app.core.audit import record_audit
from app.core.errors import AppError
from app.services.m2_common import BEIJING


def get_plan(connection, plan_id):
    row = connection.execute("SELECT * FROM grab_plans WHERE id=?", (plan_id,)).fetchone()
    if row is None:
        raise AppError("NOT_FOUND", 404, "抢班计划不存在")
    return row


def minute_epoch(value):
    return int(datetime.fromisoformat(value).replace(tzinfo=BEIJING).timestamp())


def current_round(row, now):
    if row["closed"]:
        return None
    return next((index for index, item in enumerate(json.loads(row["rounds_json"]), 1)
                 if minute_epoch(item["opens"]) <= now < minute_epoch(item["closes"])), None)


def has_unfinished_plan(connection, start, end, now, *, exclude_id=None):
    """A scheduled plan still reserves its dates before and between rounds."""
    plans = connection.execute(
        """SELECT id,rounds_json FROM grab_plans
           WHERE closed=0 AND start_date<=? AND end_date>=?""", (end, start))
    return any(plan["id"] != exclude_id and
               any(minute_epoch(r["closes"]) > now for r in json.loads(plan["rounds_json"]))
               for plan in plans)


def occupied_cells(connection, start, end):
    """The live roster includes manual assignments and seats from every plan."""
    return {(r[0], r[1], r[2]) for r in connection.execute(
        """SELECT s.date,s.slot,j.value FROM schedules s, json_each(s.shop_ids_json) j
           WHERE s.date BETWEEN ? AND ? AND s.status='active'""", (start, end))}


def plan_document(row):
    return {"id": row["id"], "name": row["name"], "startDate": row["start_date"],
            "endDate": row["end_date"], "version": row["version"], "closed": bool(row["closed"]),
            "rounds": [{key: item[key] for key in ("opens", "closes", "quota")}
                       for item in json.loads(row["rounds_json"])], "cells": json.loads(row["cells_json"])}


def live_seats(connection, plan_id):
    """One indexed join, including transferred seats; no per-seat queries."""
    rows = connection.execute("""SELECT s.*,u.date,u.slot,u.round_number AS unit_round_number,
            u.employee_id AS unit_employee_id,sch.shop_ids_json,u.plan_id,
            employee.name AS employee_name
        FROM grab_seats s JOIN grab_units u ON u.id=s.unit_id
        JOIN schedules sch ON sch.id=s.schedule_id
        JOIN users employee ON employee.id=s.employee_id
        WHERE u.plan_id=? AND s.retired=0 AND sch.status='active'
            AND sch.employee_id=s.employee_id AND sch.date=u.date AND sch.slot=u.slot""", (plan_id,))
    shop_sets = {}
    result = []
    for row in rows:
        if row["schedule_id"] not in shop_sets:
            shop_sets[row["schedule_id"]] = set(json.loads(row["shop_ids_json"]))
        if row["shop_id"] in shop_sets[row["schedule_id"]]:
            result.append(dict(row))
    return result


def live_units(seats):
    """A unit consumes quota only while its owner retains a charged live seat."""
    result = {}
    for seat in seats:
        if seat["charge_quota"] and seat["employee_id"] == seat["unit_employee_id"]:
            unit = result.setdefault(seat["unit_id"], {
                "id": seat["unit_id"], "employee_id": seat["unit_employee_id"],
                "date": seat["date"], "slot": seat["slot"],
                "round_number": seat["unit_round_number"], "shops": set(),
            })
            unit["shops"].add(seat["shop_id"])
    return list(result.values())


def plan_item(connection, row, actor, now, *, shops=None):
    plan = plan_document(row)
    seats = live_seats(connection, row["id"])
    units = live_units(seats)
    by_cell = defaultdict(list)
    for seat in seats:
        by_cell[(seat["date"], seat["slot"], seat["shop_id"])].append(seat)
    if shops is None:
        shops = {shop["id"]: shop for shop in connection.execute("SELECT id,name,status FROM shops")}
    plan["currentRound"] = current_round(row, now)
    plan["myUsedByRound"] = [sum(unit["employee_id"] == actor["id"] and unit["round_number"] == number
                                    for unit in units) for number in (1, 2, 3)]
    manager = actor["role"] == "manager"
    occupied = occupied_cells(connection, row["start_date"], row["end_date"])
    cells = []
    for raw in plan["cells"]:
        cell = {key: raw[key] for key in ("date", "slot", "shopId", "capacity")}
        assigned = by_cell[(cell["date"], cell["slot"], cell["shopId"])]
        cell["capacity"] = min(1, cell["capacity"])
        taken = (cell["date"], cell["slot"], cell["shopId"]) in occupied
        shop = shops.get(cell["shopId"])
        cell.update(shopName=shop["name"] if shop is not None else cell["shopId"],
                    used=len(assigned), remaining=0 if taken else max(0, cell["capacity"] - len(assigned)),
                    mine=any(seat["employee_id"] == actor["id"] for seat in assigned),
                    shopActive=shop is not None and shop["status"] == "active")
        if manager:
            cell["assignees"] = [{"employeeId": seat["employee_id"], "employeeName": seat["employee_name"],
                                   "roundNumber": seat["claim_round_number"]} for seat in assigned]
        cells.append(cell)
    plan["cells"] = cells
    if manager:
        plan["events"] = [{"id": event["id"], "actorId": event["actor_id"], "actorName": event["actor_name"],
                           "action": event["action"], "reason": event["reason"],
                           **({k: v for k, v in json.loads(event["after_json"] or "{}").items()
                               if k in ("date", "slot", "shopIds")} if event["action"] == "claim" else {}),
                           "createdAt": datetime.fromtimestamp(event["created_at"], BEIJING).isoformat()}
                          for event in connection.execute("""SELECT e.*,u.name AS actor_name FROM grab_events e
                              JOIN users u ON u.id=e.actor_id WHERE e.plan_id=? ORDER BY e.id DESC LIMIT 100""",
                                                          (row["id"],))]
    return plan


def log(connection, actor, plan_id, action, reason, before, after, now, ip):
    connection.execute("""INSERT INTO grab_events(plan_id,actor_id,action,reason,before_json,after_json,created_at)
                          VALUES (?,?,?,?,?,?,?)""",
                       (plan_id, actor["id"], action, reason, json.dumps(before, ensure_ascii=False),
                        json.dumps(after, ensure_ascii=False), int(now)))
    record_audit(connection, actor_id=actor["id"], action="grab_plan." + action, target_type="grab_plan",
                 target_id=plan_id, reason=reason, before=before, after=after, ip=ip)


def save_plan(connection, actor, body, now, ip, *, plan_id=None):
    row = get_plan(connection, plan_id) if plan_id is not None else None
    if row is not None:
        if row["version"] != body.version:
            raise AppError("VERSION_CONFLICT", 409, "抢班计划已更新，请刷新后重试")
        if row["closed"] or now >= minute_epoch(json.loads(row["rounds_json"])[0]["opens"]):
            raise AppError("GRAB_PLAN_LOCKED", 409, "已开始或已关闭的计划不能修改")
    rounds = [item.model_dump(mode="json", by_alias=True) for item in body.rounds]
    if minute_epoch(rounds[0]["opens"]) <= now:
        raise AppError("VALIDATION_ERROR", 422, "第一轮须设置在当前时间之后")
    active = {shop["id"] for shop in connection.execute("SELECT id FROM shops WHERE status='active'")}
    if any(cell.shop_id not in active for cell in body.cells):
        raise AppError("VALIDATION_ERROR", 422, "只能选择经营中的店铺")
    if has_unfinished_plan(connection, body.start_date, body.end_date, now, exclude_id=plan_id):
        raise AppError("GRAB_PLAN_OVERLAP", 409, "所选日期有未结束的抢班计划，请等待结束或先关闭原计划")
    # Freeze the vacancies at publication. A later cancellation must not open
    # a shop that already had an assignee when this plan was saved.
    occupied = occupied_cells(connection, body.start_date, body.end_date)
    cells = [cell.model_dump(mode="json", by_alias=True) for cell in body.cells
             if not cell.capacity or (cell.date, cell.slot, cell.shop_id) not in occupied]
    if not any(cell["capacity"] for cell in cells):
        raise AppError("GRAB_CAPACITY_FULL", 409, "所选门店和日期没有可开放的空班，请调整范围")
    before = plan_document(row) if row is not None else None
    plan_id = plan_id or "grab_" + secrets.token_hex(16)
    # Retain epoch fields for compatibility with existing legacy readers.
    stored_rounds = [{**item, "opensAt": minute_epoch(item["opens"]), "closesAt": minute_epoch(item["closes"])}
                     for item in rounds]
    values = (body.name.strip(), body.start_date, body.end_date, json.dumps(stored_rounds),
              json.dumps(cells), plan_id)
    if row is not None:
        connection.execute("""UPDATE grab_plans SET name=?,start_date=?,end_date=?,rounds_json=?,cells_json=?,
                            version=version+1 WHERE id=?""", values)
    else:
        connection.execute("""INSERT INTO grab_plans(name,start_date,end_date,rounds_json,cells_json,id,version,closed,created_at)
                              VALUES (?,?,?,?,?,?,1,0,?)""", (*values, int(now)))
    after_row = get_plan(connection, plan_id)
    log(connection, actor, plan_id, "update" if row is not None else "create", body.reason,
        before, plan_document(after_row), now, ip)
    return plan_item(connection, after_row, actor, now)


def close_plan(connection, actor, plan_id, body, now, ip):
    row = get_plan(connection, plan_id)
    if row["version"] != body.version:
        raise AppError("VERSION_CONFLICT", 409, "抢班计划已更新，请刷新后重试")
    if row["closed"]:
        raise AppError("GRAB_PLAN_LOCKED", 409, "抢班计划已关闭")
    connection.execute("UPDATE grab_plans SET closed=1,version=version+1 WHERE id=?", (plan_id,))
    after_row = get_plan(connection, plan_id)
    log(connection, actor, plan_id, "close", body.reason, plan_document(row), plan_document(after_row), now, ip)
    return plan_item(connection, after_row, actor, now)


def claim_shift(connection, actor, plan_id, body, now, ip):
    from app.services.schedules import schedule_item, write_history

    row = get_plan(connection, plan_id)
    if row["version"] != body.version:
        raise AppError("VERSION_CONFLICT", 409, "抢班设置已更新，请刷新后重试")
    current = current_round(row, now)
    if current is None:
        raise AppError("GRAB_NOT_OPEN", 409, "当前不在抢班开放时间内")
    shift = connection.execute("""SELECT * FROM schedules WHERE employee_id=? AND date=? AND slot=?
                                  AND status='active'""", (actor["id"], body.date, body.slot)).fetchone()
    if shift is not None and shift["work_started"]:
        raise AppError("SCHEDULE_LOCKED", 409, "排班已锁定，不能通过抢班修改店铺")
    existing = json.loads(shift["shop_ids_json"]) if shift is not None else []
    if set(existing).intersection(body.shop_ids):
        raise AppError("SCHEDULE_CONFLICT", 409, "已负责所选店铺，请仅选择要增加的店铺")
    if len(existing) + len(body.shop_ids) > 100:
        raise AppError("SCHEDULE_CONFLICT", 409, "同一班次最多负责 100 家门店")
    seats = live_seats(connection, plan_id)
    units = live_units(seats)
    own = next((unit for unit in units if unit["employee_id"] == actor["id"] and
                unit["date"] == body.date and unit["slot"] == body.slot), None)
    rounds = json.loads(row["rounds_json"])
    if own is None and sum(unit["employee_id"] == actor["id"] and unit["round_number"] == current
                           for unit in units) >= rounds[current - 1]["quota"]:
        raise AppError("GRAB_QUOTA_EXCEEDED", 409, "本轮每人额度已用完")
    cells = {(cell["date"], cell["slot"], cell["shopId"]): cell for cell in json.loads(row["cells_json"])}
    # Recheck under the writer lock, including assignments since publication.
    occupied = occupied_cells(connection, body.date, body.date)
    active = {shop["id"] for shop in connection.execute("SELECT id FROM shops WHERE status='active'")}
    for shop_id in body.shop_ids:
        key = (body.date, body.slot, shop_id)
        cell = cells.get(key)
        if key in occupied or cell is None or shop_id not in active or cell["capacity"] < 1:
            raise AppError("GRAB_CAPACITY_FULL", 409, "所选店铺班次未开放或名额已满")
    if connection.execute(
        """SELECT 1 FROM m5_legacy_records WHERE kind='shifts' AND voided=0
           AND employee_id=? AND date=? AND slot=? AND shop_id IN (SELECT value FROM json_each(?))""",
        (actor["id"], body.date, body.slot, json.dumps(body.shop_ids)),
    ).fetchone():
        raise AppError("SCHEDULE_CONFLICT", 409, "该班次已有本人的历史记录，请联系店长核对")
    before = schedule_item(connection, shift) if shift is not None else None
    shift_id = shift["id"] if shift is not None else "shift_" + secrets.token_hex(16)
    merged = existing + list(body.shop_ids)
    if shift is not None:
        connection.execute("UPDATE schedules SET shop_ids_json=?,version=version+1,updated_at=? WHERE id=?",
                           (json.dumps(merged), int(now), shift_id))
    else:
        connection.execute("""INSERT INTO schedules(id,date,slot,employee_id,shop_ids_json,created_at,updated_at)
                              VALUES (?,?,?,?,?,?,?)""",
                           (shift_id, body.date, body.slot, actor["id"], json.dumps(merged), int(now), int(now)))
    previous = connection.execute("""SELECT id FROM grab_units WHERE plan_id=? AND employee_id=? AND date=? AND slot=?""",
                                  (plan_id, actor["id"], body.date, body.slot)).fetchone()
    unit_shops = sorted((own["shops"] if own is not None else set()).union(body.shop_ids))
    if previous is not None:
        unit_id = previous["id"]
        connection.execute("UPDATE grab_units SET schedule_id=?,round_number=?,shop_ids_json=? WHERE id=?",
                           (shift_id, own["round_number"] if own is not None else current, json.dumps(unit_shops), unit_id))
    else:
        cursor = connection.execute("""INSERT INTO grab_units(plan_id,employee_id,date,slot,round_number,schedule_id,
                                        shop_ids_json,created_at) VALUES (?,?,?,?,?,?,?,?)""",
                                    (plan_id, actor["id"], body.date, body.slot, current, shift_id,
                                     json.dumps(unit_shops), int(now)))
        unit_id = cursor.lastrowid
    for shop_id in body.shop_ids:
        connection.execute("UPDATE grab_seats SET retired=1 WHERE schedule_id=? AND shop_id=?", (shift_id, shop_id))
        connection.execute("""INSERT INTO grab_seats(unit_id,shop_id,schedule_id,employee_id,charge_quota,retired,claim_round_number)
                              VALUES (?,?,?,?,1,0,?)""", (unit_id, shop_id, shift_id, actor["id"], current))
    after = schedule_item(connection, connection.execute("SELECT * FROM schedules WHERE id=?", (shift_id,)).fetchone())
    reason = f"三轮抢班：{row['name']} · 第{current}轮"
    write_history(connection, actor["id"], "update" if shift is not None else "create", before, after, reason, int(now))
    log(connection, actor, plan_id, "claim", reason, before,
        {"scheduleId": shift_id, "date": body.date, "slot": body.slot,
         "shopIds": list(body.shop_ids), "round": current}, now, ip)
    return {"schedule": after, "roundNumber": current}
