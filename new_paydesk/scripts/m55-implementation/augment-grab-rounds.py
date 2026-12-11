"""Append round-2/round-3 fixtures to the one authorized synthetic M55 run.

This script intentionally accepts no database argument. It never alters an
existing plan, account, schedule, image, or production database. Use --check
for a read-only preflight. Running it twice is refused.
"""
from contextlib import closing
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import sqlite3
import sys
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[2]
RUN = ROOT / ".local/m55-implementation/run-20261206T041737-ad3e79"
DATABASE = RUN / "data/paydesk.sqlite3"
MANIFEST = RUN / "round-fixtures.json"
BEIJING = timezone(timedelta(hours=8))
sys.path.insert(0, str(ROOT / "backend"))
from app.schemas.grab_plans import SaveGrabPlanRequest
from app.services.grab_plans import current_round


def preflight(connection):
    assert DATABASE.resolve(strict=True) == DATABASE.absolute(), "Refusing a redirected database path"
    summary = json.loads((RUN / "summary.json").read_text(encoding="utf-8"))
    assert summary.get("synthetic") is True, "Missing synthetic seed marker"
    assert Path(summary["dbPath"]).resolve() == DATABASE.resolve(), "Seed database mismatch"
    assert not MANIFEST.exists(), "Round fixtures already appended"
    users = [dict(row) for row in connection.execute(
        "SELECT id,name,role,status FROM users WHERE id IN ('m0','e0') ORDER BY id")]
    assert users == [
        {"id": "e0", "name": "小禾", "role": "employee", "status": "approved"},
        {"id": "m0", "name": "演示店长", "role": "manager", "status": "approved"},
    ], "Unexpected seed users"
    shops = [dict(row) for row in connection.execute("SELECT id,name,status FROM shops ORDER BY id")]
    assert shops == [
        {"id": "A", "name": "云杉体验店", "status": "active"},
        {"id": "B", "name": "青禾体验店", "status": "active"},
        {"id": "C", "name": "已停用门店", "status": "inactive"},
    ], "Unexpected seed shops"
    assert connection.execute("SELECT 1 FROM grab_plans WHERE id=?", (summary["grabPlanId"],)).fetchone(), "Missing original seed plan"
    assert not connection.execute(
        "SELECT 1 FROM schedule_public_weeks WHERE week_start IN ('2026-12-21','2026-12-28')"
    ).fetchone(), "Fixture weeks must remain unpublished"
    assert not connection.execute(
        "SELECT 1 FROM grab_plans WHERE start_date<=? AND end_date>=?", ("2027-01-03", "2026-12-21")
    ).fetchone(), "Fixture dates overlap an existing plan"
    assert not connection.execute(
        "SELECT 1 FROM schedules WHERE employee_id='e0' AND status='active' AND date BETWEEN ? AND ?",
        ("2026-12-21", "2027-01-03"),
    ).fetchone(), "Employee already has schedules in fixture weeks"
    return {"synthetic": True, "database": str(DATABASE), "users": users, "shops": shops,
            "originalPlanId": summary["grabPlanId"], "targetWeeksUnpublished": True}


def make_plan(now, round_number, start_date):
    offsets = [(-6, -4), (-3, 8), (9, 12)] if round_number == 2 else [(-9, -7), (-6, -4), (-3, 8)]
    rounds = [{"opens": (now + timedelta(hours=start)).strftime("%Y-%m-%dT%H:%M"),
               "closes": (now + timedelta(hours=end)).strftime("%Y-%m-%dT%H:%M"), "quota": 2}
              for start, end in offsets]
    first = datetime.fromisoformat(start_date).date()
    body = SaveGrabPlanRequest.model_validate({
        "name": f"验收第{round_number}轮 · {start_date}", "startDate": start_date,
        "endDate": str(first + timedelta(days=6)), "rounds": rounds,
        "cells": [{"date": str(first + timedelta(days=day)), "slot": slot, "shopId": shop, "capacity": 2}
                  for day in range(7) for slot in ("morning", "afternoon", "evening", "overnight") for shop in ("A", "B")],
        "reason": "独立合成验收：模拟自然时间推进至指定抢班轮次",
    })
    stored_rounds = [{**item, "opensAt": int(datetime.fromisoformat(item["opens"]).replace(tzinfo=BEIJING).timestamp()),
                      "closesAt": int(datetime.fromisoformat(item["closes"]).replace(tzinfo=BEIJING).timestamp())}
                     for item in rounds]
    return body, stored_rounds


def main():
    assert sys.argv[1:] in ([], ["--check"]), "Only --check is supported"
    assert DATABASE.is_file(), "The authorized synthetic database must already exist"
    checking = sys.argv[1:] == ["--check"]
    with closing(sqlite3.connect(DATABASE.as_uri() + ("?mode=ro" if checking else "?mode=rw"), uri=True, timeout=10)) as connection:
        connection.row_factory = sqlite3.Row
        if not checking:
            connection.execute("BEGIN IMMEDIATE")
        verified = preflight(connection)
        if checking:
            print(json.dumps(verified, ensure_ascii=False))
            return
        now = datetime.now(BEIJING).replace(second=0, microsecond=0)
        fixtures = []
        for round_number, start_date in ((2, "2026-12-21"), (3, "2026-12-28")):
            body, rounds = make_plan(now, round_number, start_date)
            identifier = "grab_" + uuid4().hex
            cells = [cell.model_dump(mode="json", by_alias=True) for cell in body.cells]
            connection.execute(
                "INSERT INTO grab_plans(id,name,start_date,end_date,rounds_json,cells_json,version,closed,created_at) VALUES(?,?,?,?,?,?,1,0,?)",
                (identifier, body.name, body.start_date, body.end_date, json.dumps(rounds), json.dumps(cells), int((now-timedelta(hours=12)).timestamp())),
            )
            row = connection.execute("SELECT * FROM grab_plans WHERE id=?", (identifier,)).fetchone()
            assert current_round(row, int(now.timestamp())) == round_number
            fixtures.append({"planId": identifier, "name": body.name, "startDate": body.start_date,
                             "endDate": body.end_date, "currentRound": round_number, "version": 1,
                             "rounds": rounds, "cellCount": len(cells), "shopIds": ["A", "B"],
                             "recommendedClaim": {"date": start_date, "slot": "morning", "shopIds": ["A"]}})
        connection.commit()
    manifest = {"synthetic": True, "purpose": "Browser acceptance of rounds 2 and 3; prior plans unchanged",
                "dbPath": str(DATABASE), "createdAt": now.isoformat(), "employeeId": "e0", "items": fixtures}
    with MANIFEST.open("x", encoding="utf-8") as output:
        json.dump(manifest, output, ensure_ascii=False, indent=2)
    print(json.dumps({"manifestPath": str(MANIFEST), "items": fixtures}, ensure_ascii=False))


if __name__ == "__main__":
    main()
