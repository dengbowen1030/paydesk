"""Compare a read-only JSON with the actual old JS program and a new import.

Run with backend/.venv/Scripts/python.exe. By default this creates a NEW isolated
target under --output's directory. --db/--import-id records a result only after
the selected batch's original byte SHA and normalized SHA match this file.
Never point --db at a running production service.
"""
import argparse
from contextlib import closing
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from uuid import uuid4

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO / "backend"))

from app.core.config import Settings
from app.core.db import connect_db
from app.core.locks import write_lock, write_tx
from app.main import create_app
from app.services import legacy_calculation as calc, legacy_import, wages
from app.services.m4_common import dumps


ORACLE = r"""
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=process.argv[1],file=process.argv[2];
const ctx=vm.createContext({input:JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'')),setPageHeader:()=>{}});
for(const name of ['utils','schema','formula','store','calc']){
  vm.runInContext(fs.readFileSync(path.join(root,'assets/js/core',name+'.js'),'utf8'),ctx,{filename:name+'.js'});
}
let report=fs.readFileSync(path.join(root,'assets/js/modules/report.js'),'utf8');
const needle="document.getElementById('page-body').innerHTML=";
if(!report.includes(needle))throw new Error('Old report capture marker changed');
report=report.replace(needle,"globalThis.capturedNet=netProfit; return; "+needle);
vm.runInContext(report,ctx,{filename:'report.js'});
vm.runInContext(`
DB=normalizeData(input);
const result={shifts:{},employeeMonths:{},shopMonths:{}};
const cents=x=>Math.round(round2(x)*100);
DB.shifts.forEach((s,i)=>{result.shifts[String(s.id||i)]=cents(calcShiftCommission(s,0,getFormula(s.formulaId)).commission);});
const months=[...new Set(['shifts','daily','adjustments','expenses'].flatMap(k=>DB[k].map(x=>x.date.slice(0,7))))].sort();
for(const month of months){
  const start=month+'-01',d=new Date(start),end=dateStr(new Date(d.getFullYear(),d.getMonth()+1,0));
  for(const emp of getWageEmployees()){
    if(DB.shifts.concat(DB.adjustments).some(x=>x.empId===emp.id&&x.date.startsWith(month)))
      result.employeeMonths[emp.id+'/'+month]=cents(calcEmployeeWage(emp.id,start,end,null).finalWage);
  }
  for(const shop of DB.shops){reportMonth=month;reportScope='shop';reportShopId=shop.id;renderReport();result.shopMonths[shop.id+'/'+month]=cents(capturedNet);}
}
globalThis.result=result;
`,ctx);
process.stdout.write(JSON.stringify(ctx.result));
"""


def old_results(reference_root, source):
    node = shutil.which("node")
    if not node: raise RuntimeError("Node.js is required to run the independent old JS oracle")
    environment = dict(os.environ, TZ="Asia/Shanghai")
    result = subprocess.run([node, "-e", ORACLE, str(reference_root), str(source)], capture_output=True, text=True, encoding="utf-8", env=environment, timeout=120)
    if result.returncode: raise RuntimeError("Old JS oracle failed: " + result.stderr[-2000:])
    return json.loads(result.stdout)


def create_isolated_import(raw, target):
    from fastapi.testclient import TestClient
    with TestClient(create_app(Settings(db_path=target))) as client:
        client.headers["X-CSRF-Token"] = client.get("/api/v1/setup/status").headers["X-CSRF-Token"]
        password = "VerifyOnly-" + uuid4().hex
        response = client.post("/api/v1/setup/manager", json={"name": "对账店长", "password": password, "passwordConfirm": password})
        if response.status_code != 201: raise RuntimeError("Isolated setup failed: " + response.text)
        client.headers["X-CSRF-Token"] = response.json()["csrfToken"]
        client.headers["X-Request-Id"] = str(uuid4())
        response = client.post("/api/v1/imports/preview", files={"file": ("source.json", raw, "application/json")})
        if response.status_code != 200: raise RuntimeError("Isolated preflight failed: " + response.text)
        view = response.json(); identifier = view["batch"]["id"]
        client.headers["X-Request-Id"] = str(uuid4())
        body = {"version": view["batch"]["version"], "shops": [{"legacyId": row["legacyId"], "targetId": None} for row in view["shops"]],
                "employees": [{"legacyId": row["legacyId"], "targetId": None} for row in view["employees"]], "reason": "独立目标库真实旧程序对账"}
        response = client.post("/api/v1/imports/" + identifier + "/commit", json=body)
        if response.status_code != 200: raise RuntimeError("Isolated import failed: " + response.text)
        downloaded = client.post("/api/v1/imports/" + identifier + "/original")
        if downloaded.status_code != 200 or downloaded.content != raw: raise RuntimeError("Original byte download mismatch")
        # Same logical import is replayed without duplicating accounts or money.
        before = response.json()["importedCount"]
        body["version"] = response.json()["batch"]["version"]
        client.headers["X-Request-Id"] = str(uuid4())
        repeated = client.post("/api/v1/imports/" + identifier + "/commit", json=body)
        if repeated.status_code != 200 or not repeated.json()["duplicate"]: raise RuntimeError("Repeat import was not idempotent")
    return identifier, before


def verify(source, reference_root, target, identifier, output):
    raw = source.read_bytes(); source_hash = hashlib.sha256(raw).hexdigest()
    expected = old_results(reference_root, source)
    normalized, _ = legacy_import.parse_upload(raw)
    normalized_hash = hashlib.sha256(dumps(normalized).encode()).hexdigest()
    difference = []
    with closing(connect_db(target)) as conn:
        batch = conn.execute("SELECT * FROM m5_imports WHERE id=?", (identifier,)).fetchone()
        if not batch or batch["raw_sha256"] != source_hash or batch["normalized_sha256"] != normalized_hash or batch["status"] != "committed": raise RuntimeError("Selected batch is not the same committed original file")
        mappings = json.loads(batch["mappings_json"])
        actual = {"shifts": {}, "employeeMonths": {}, "shopMonths": {}}
        for row in conn.execute("SELECT legacy_id,calculated_cents,version,last_import_id FROM m5_legacy_records WHERE kind='shifts' AND first_import_id=?", (identifier,)):
            actual["shifts"][row["legacy_id"]] = row["calculated_cents"]
        for key in expected["employeeMonths"]:
            employee, month = key.rsplit("/", 1)
            actual["employeeMonths"][key] = wages.source(conn, mappings["employees"][employee], month)["latestTotalCents"]
        month_cache = {}
        for key in expected["shopMonths"]:
            shop, month = key.rsplit("/", 1)
            if month not in month_cache: month_cache[month] = legacy_import.historical_profit_by_shop(conn, month)
            actual["shopMonths"][key] = month_cache[month].get(mappings["shops"][shop], {"legacyCalculatedNetCents": 0})["legacyCalculatedNetCents"]
        for group in expected:
            for key in sorted(set(expected[group]) | set(actual[group])):
                before, after = expected[group].get(key), actual[group].get(key)
                if before != after: difference.append({"group": group, "key": key, "oldCents": before, "newCents": after, "differenceCents": after - before if before is not None and after is not None else None})
        source_unchanged = hashlib.sha256(source.read_bytes()).hexdigest() == source_hash
        if not source_unchanged: raise RuntimeError("Source file changed while verifying")
        report = {"importId": identifier, "status": "failed" if difference else "passed", "comparedShifts": len(expected["shifts"]),
                  "comparedEmployeeMonths": len(expected["employeeMonths"]), "comparedShopMonths": len(expected["shopMonths"]),
                  "differenceCount": len(difference), "message": "同份原档经旧JS程序与新系统持久化结果核对；不证明缺失月份完整或历史实际发薪。", "details": difference}
        with write_lock, write_tx(conn):
            current = conn.execute("SELECT raw_sha256 FROM m5_imports WHERE id=?", (identifier,)).fetchone()
            if current[0] != source_hash: raise RuntimeError("Batch source changed")
            conn.execute("UPDATE m5_imports SET reconciliation_json=? WHERE id=?", (dumps(report), identifier))
        artifact = {**report, "sourceSha256": source_hash, "normalizedSha256": normalized_hash, "sourceUnchanged": source_unchanged,
                    "database": str(target.resolve()), "verifiedAt": datetime.now(timezone.utc).isoformat(), "oracleFiles": {name: hashlib.sha256((reference_root / name).read_bytes()).hexdigest() for name in ("assets/js/core/calc.js", "assets/js/core/formula.js", "assets/js/core/store.js", "assets/js/core/schema.js", "assets/js/core/utils.js", "assets/js/modules/report.js")}}
    output.parent.mkdir(parents=True, exist_ok=True); output.write_text(json.dumps(artifact, ensure_ascii=False, indent=2), encoding="utf-8")
    return artifact


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--file", required=True, type=Path)
    parser.add_argument("--reference-root", type=Path, default=REPO.parent / "本地工资计算器")
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--db", type=Path)
    parser.add_argument("--import-id")
    args = parser.parse_args()
    if bool(args.db) != bool(args.import_id): parser.error("--db and --import-id must be supplied together")
    if args.db:
        target = args.db.resolve(); identifier = args.import_id
        if not target.is_file(): parser.error("Existing target database does not exist")
    else:
        target = args.output.resolve().parent / ("legacy-verify-" + uuid4().hex) / "paydesk.sqlite3"
        target.parent.mkdir(parents=True)
        identifier, _ = create_isolated_import(args.file.read_bytes(), target)
    report = verify(args.file.resolve(), args.reference_root.resolve(), target, identifier, args.output.resolve())
    print(json.dumps({key: report[key] for key in ("status", "comparedShifts", "comparedEmployeeMonths", "comparedShopMonths", "differenceCount", "sourceSha256", "sourceUnchanged", "database")}, ensure_ascii=True))
    return int(report["status"] != "passed")


if __name__ == "__main__": raise SystemExit(main())
