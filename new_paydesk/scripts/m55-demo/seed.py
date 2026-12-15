"""Synthetic screenshot fixture; create a new isolated directory, never production."""
from pathlib import Path
import json, secrets, sys
from datetime import datetime, timedelta, timezone
ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / "backend"), str(ROOT / "backend/tests/api")]
from fastapi.testclient import TestClient
from pytest import MonkeyPatch
from app.main import create_app
from app.core.config import Settings
from app.core.security import hash_password
from app.services.legacy_calculation import DEFAULT_EXPR
from m4_helpers import M4World

run = ROOT / ".local/m55-handoff" / ("demo-" + datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ"))
run.mkdir(parents=True, exist_ok=False)
data = run / "data"
current = datetime.now(timezone(timedelta(hours=8)))
today, month = current.date(), current.strftime("%Y-%m")
password = "Demo-" + secrets.token_urlsafe(15)
patch = MonkeyPatch()
with TestClient(create_app(Settings(data_dir=data))) as client:
    w = M4World(client, patch, employees=4)
    names = {"m0":"演示店长", "m1":"周店长", "m2":"林店长", "e0":"小禾", "e1":"小舟", "e2":"新同学", "e3":"小南"}
    for ident, name in names.items():
        w.sql("UPDATE users SET username=?,name=?,password_hash=? WHERE id=?", (name,name,hash_password(password),ident))
    w.sql("UPDATE users SET status='pending' WHERE id='e2'")
    w.sql("UPDATE users SET status='disabled' WHERE id='e3'")
    for ident,name in (("A","云杉体验店"),("B","青禾体验店"),("C","星河体验店")):
        w.sql("UPDATE shops SET name=? WHERE id=?", (name,ident))
    w.sql("UPDATE shops SET status='inactive' WHERE id='C'")
    w.date = today.isoformat()
    w.at(f"{today}T06:10:00+08:00")
    shift = w.ready(actor="e0", shops=["A","B"], date=str(today), slot="morning", start=120000, end=258050)
    result=w.snapshot(shift)
    assert result.status_code==201, result.text
    adjustment=w.adjustment(12500, actor="e0", date=str(today), kind="全勤/绩效奖金")
    assert adjustment.status_code==201,adjustment.text
    confirmed=w.confirm(actor="e0",month=month)
    assert confirmed.status_code==200, confirmed.text
    statement=w.publish(confirmed.json()["statement"])
    tomorrow=str(today+timedelta(days=1))
    upcoming=w.schedule("e0",["A"],tomorrow,"afternoon")
    w.schedule("e1",["B"],tomorrow,"morning")
    pending=w.change(upcoming,kind="transfer",recipient="e1")
    assert pending.status_code in (200,201), pending.text
    plan=w.plan({"A":1,"B":1},quota=2,date=str(today+timedelta(days=2)))
    w.sql("UPDATE grab_plans SET name=? WHERE id=?",("周末开放排班（演示）",plan))
    w.at(int(current.timestamp()))
    for actor,txt in (("m0","今日交接请写清退款与转账，遇到问题在这里留言。"),("e0","收到，晨班材料已整理好。")):
        resp=w.call(actor,"POST","/chat/messages",{"shopId":"A","text":txt,"fileIds":[]})
        assert resp.status_code==201,resp.text
    for day in range(1,min(today.day,5)+1):
        date=str(today.replace(day=day))
        for shop,revenue in (("A",236050+day*1215),("B",187075+day*1620)):
            resp=w.call("m0","POST","/daily-ledgers",{"shopId":shop,"date":date,"revenueCents":revenue,
                "transferCents":25000,"refundCents":1250,"costCents":34000,"adSpendCents":15000,"shareCents":8000,
                "refundManual":True,"transferManual":True,"note":"虚构演示日流水","reason":"设计截图样例"})
            assert resp.status_code==201,resp.text
    for shop,kind,amount,nature in (("A","清洁用品",8650,"expense"),("B","活动补贴",50000,"income")):
        resp=w.call("m0","POST","/expenses",{"shopId":shop,"date":str(today),"nature":nature,"type":kind,
            "amountCents":amount,"note":"虚构演示收支","reason":"设计截图样例"})
        assert resp.status_code==201,resp.text
    for shop in ("A","B"):
        resp=w.call("m0","PUT",f"/month-fees/{shop}/{month}",{"amountCents":30000,"version":0,"reason":"虚构月抽成"})
        assert resp.status_code==200,resp.text
    resp=w.call("m0","POST","/manual-shifts",{"shopId":"B","employeeId":"e1","date":str(today.replace(day=1)),
        "slot":"evening","modules":{"commuteStart":[100000],"commuteEnd":[185000],"refund":[2500],"transfer":[5000],
        "commission":[],"deposit":[],"cost":[1000],"afterSales":[]},"checkedModules":{},"rateBp":7000,"adSpendCents":15000,
        "formulaExpr":DEFAULT_EXPR,"note":"仅虚构设计样例，不代表真实旧账","reason":"设计截图样例"})
    manual_result={"status":resp.status_code,"created":resp.status_code==201}
    if resp.status_code!=201: manual_result["error"]=resp.json().get("error",{}).get("message","")
    w.sql("DELETE FROM sessions")
    counts={table:w.sql(f"SELECT COUNT(*) AS n FROM {table}")[0]["n"] for table in ("users","shops","schedules","proofs","wage_statements","finance_daily","expenses")}
patch.undo()
credentials={key:{"name":names[ident],"password":password} for key,ident in (("manager","m0"),("employee","e0"),("pending","e2"))}
(run/"credentials.json").write_text(json.dumps(credentials,ensure_ascii=False,indent=2),encoding="utf-8")
summary={"synthetic":True,"source":"Existing fixture/service calls; no real JSON or database copied.","date":str(today),"month":month,
    "dataDir":str(data),"dbPath":str(data/"paydesk.sqlite3"),"credentialsFile":str(run/"credentials.json"),"counts":counts,
    "manualSource":manual_result,"activeShiftId":shift["id"],"publishedWageCents":statement["amountCents"]}
(run/"fixture-summary.json").write_text(json.dumps(summary,ensure_ascii=False,indent=2),encoding="utf-8")
(ROOT/".local/m55-handoff/demo-location.txt").write_text(str(run),encoding="utf-8")
print(json.dumps({"runDir":str(run),"counts":counts,"manualSource":manual_result},ensure_ascii=False))
