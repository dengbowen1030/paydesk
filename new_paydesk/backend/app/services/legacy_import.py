"""Immutable import sources and versioned historical inputs in caller transactions."""
from collections import defaultdict
from datetime import date
from decimal import Decimal
import hashlib
import json
import re
import secrets
from uuid import uuid4

from app.core.errors import AppError
from app.core.security import hash_password
from app.schemas.common import normalize_name
from app.services import legacy_calculation as calc, m3_common
from app.services.m4_common import digest, dumps, money, person, shop_name, total
from app.services.schedules import epoch_iso

MAX_UPLOAD = 4 * 1024 * 1024


def _error(message, code="IMPORT_CONFLICT", status=409):
    raise AppError(code, status, message)


def _get(conn, table, identifier):
    row = conn.execute("SELECT * FROM " + table + " WHERE id=?", (identifier,)).fetchone()
    if not row: _error("历史来源不存在", "NOT_FOUND", 404)
    return row


def batch_item(row):
    preview = json.loads(row["preview_json"])
    return {"id": row["id"], "name": row["name"], "sourceKind": row["source_kind"], "originalAvailable": row["source_kind"] == "json",
        "rawSha256": row["raw_sha256"], "normalizedSha256": row["normalized_sha256"], "sourceVersion": row["source_version"],
        "status": row["status"], "version": row["version"], "counts": preview["counts"], "shiftRange": preview["shiftRange"],
        "dailyRange": preview["dailyRange"], "warnings": preview["warnings"], "duplicateOf": row["duplicate_of"],
        "createdAt": epoch_iso(row["created_at"]), "committedAt": epoch_iso(row["committed_at"]) if row["committed_at"] else None,
        "publicationStatus": "unknown", "paymentStatus": "unknown"}


def batches(conn):
    return {"items": [batch_item(row) for row in conn.execute("SELECT * FROM m5_imports ORDER BY created_at DESC,id")]}


def _preview_summary(data):
    def bounds(kind):
        days = [row.get("date") for row in data[kind] if row.get("date")]
        return {"firstDate": min(days) if days else None, "lastDate": max(days) if days else None}
    blank = sum(calc.input_state(row) != "recorded" for row in data["shifts"])
    future = sum(row["date"] > m3_common.today_beijing() for row in data["shifts"])
    warnings = ["历史金额为同份备份的旧程序计算结果，完成、工资公布和付款状态未知；不会自动公布或登记付款。", "没有流水的日期保持未录入，不等于零收入。"]
    if blank: warnings.append(f"{blank}条班次缺上班或下班输入，保留旧计算值但不能视为已完成。")
    if future: warnings.append(f"{future}条班次在未来日期，不能自动确认工资。")
    if data.get("cashRecords") or data.get("settlements"): warnings.append("旧结算/收款资料仅保留原件，公布和付款状态须人工核实。")
    return {"counts": {key: len(data.get(key, [])) for key in ("shops", "employees", "shifts", "daily", "adjustments", "expenses", "formulas")},
            "shiftRange": bounds("shifts"), "dailyRange": bounds("daily"), "warnings": warnings}


def _entities(data):
    for kind in ("shops", "employees", "formulas"):
        seen = set()
        for row in data[kind]:
            identifier = row.get("id")
            if not isinstance(identifier, str) or not 1 <= len(identifier) <= 128 or identifier in seen: calc.fail(kind + "编号缺失、重复或过长")
            seen.add(identifier)
            if kind != "formulas" and (not isinstance(row.get("name"), str) or not row["name"].strip()): calc.fail(kind + "姓名/名称缺失")
            if kind == "formulas": calc.compile_formula(row.get("expr", ""))


def _records(data):
    """Stable legacy identity plus source-order ordinal retained in calculations."""
    people = {item["id"] for item in data["employees"]}
    shops = {item["id"] for item in data["shops"]}
    for kind in ("shifts", "daily", "adjustments", "expenses"):
        seen = set()
        for index, original in enumerate(data[kind]):
            row = dict(original)
            try:
                if date.fromisoformat(row["date"]).isoformat() != row["date"]: raise ValueError()
            except (KeyError, TypeError, ValueError): calc.fail(kind + "存在无效日期")
            if row.get("shopId") not in shops: calc.fail(kind + "存在无效店铺引用")
            if kind in {"shifts", "adjustments"} and row.get("empId") not in people: calc.fail(kind + "存在无效员工引用")
            legacy_id = str(row.get("id") or "natural_" + digest({key: row.get(key) for key in ("date", "shopId", "empId", "shiftType", "amount", "nature", "note")}))
            if len(legacy_id) > 128 or legacy_id in seen: calc.fail(kind + "编号重复或过长")
            seen.add(legacy_id)
            row["id"] = legacy_id
            calculation = {"ordinal": index}
            amount = None
            if kind == "shifts":
                if row.get("shiftType") not in calc.SLOTS: calc.fail("旧班次类型不能映射四种标准班次")
                if row["date"] == "9999-12-31" and calc.SLOTS[row["shiftType"]] == "overnight": calc.fail("凌晨班跨日超出日期范围")
                amount, frozen = calc.shift_calculation(data, row)
                row["_formulaExprSnapshot"] = frozen["formulaExpr"]
                calculation.update(frozen)
                if calc.number(row.get("adSpend")) < 0: calc.fail("历史投流不能为负数")
            elif kind in {"expenses", "adjustments"}:
                expected = {"income", "expense"} if kind == "expenses" else {"bonus", "deduction"}
                if row.get("nature") not in expected: calc.fail(kind + "收支方向无效")
                amount = calc.cents(row.get("amount"))
                if amount <= 0: calc.fail(kind + "金额须为正数")
            else:
                for key in ("liushui", "transfer", "refund", "cost", "adSpend", "fencheng"):
                    if calc.cents(row.get(key, 0)) < 0: calc.fail("日流水各项金额不能为负数")
            yield kind, legacy_id, row, amount, calculation
    for sid, values in calc.settings_fees(data).items():
        if sid not in shops: calc.fail("月费引用无效店铺")
        for month, value in values.items():
            if not re.fullmatch(r"\d{4}-(0[1-9]|1[0-2])", month): calc.fail("月费月份无效")
            amount = calc.cents(value)
            if amount < 0: calc.fail("月费不能为负数")
            legacy_id = sid + "/" + month
            yield "monthFees", legacy_id, {"id": legacy_id, "shopId": sid, "month": month, "amount": value}, amount, {}


def parse_upload(raw):
    if not raw or len(raw) > MAX_UPLOAD: _error("旧JSON文件须在4MiB以内", "BODY_TOO_LARGE", 413)
    try:
        data = json.loads(raw.decode("utf-8-sig"), parse_constant=lambda _: calc.fail("JSON包含非有限数值"))
        normalized = calc.normalize(data)
        _entities(normalized)
        list(_records(normalized))
    except (UnicodeDecodeError, json.JSONDecodeError, RecursionError, TypeError, KeyError, AttributeError, OverflowError, ValueError) as error:
        calc.fail("旧JSON格式或字段无效：" + str(error)[:150])
    return normalized, data.get("version", 1)


def _candidates(conn, data, kind):
    table = "shops" if kind == "shops" else "users"
    result = []
    for item in data[kind]:
        linked = conn.execute("SELECT target_id FROM m5_legacy_links WHERE kind=? AND legacy_id=?", (kind, item["id"])).fetchone()
        candidates = [linked[0]] if linked else [row[0] for row in conn.execute("SELECT id FROM " + table + " WHERE name=?" + (" AND role='employee'" if kind == "employees" else ""), (item["name"],))]
        result.append({"legacyId": item["id"], "name": item["name"], "candidateIds": candidates,
                       "suggestedAction": "link" if len(candidates) == 1 else "resolve" if candidates else "create"})
    return result


def _identity(kind, legacy_id): return kind + ":" + legacy_id


def _business(kind, source, shop_id, employee_id=None):
    if kind == "shifts": return dumps([employee_id, shop_id, source["date"], calc.SLOTS[source["shiftType"]]])
    if kind == "daily": return dumps([shop_id, source["date"]])
    if kind == "monthFees": return dumps([shop_id, source["month"]])
    return dumps([shop_id, employee_id, source.get("date"), source.get("id")])


def _fingerprint(source, calculation):
    return digest({"source": source, "calculation": {key: value for key, value in calculation.items() if key != "ordinal"}})


def _conflicts(conn, data, mappings=None):
    mappings = mappings or {kind: {item["legacyId"]: item["candidateIds"][0] for item in _candidates(conn, data, kind) if len(item["candidateIds"]) == 1} for kind in ("shops", "employees")}
    conflicts = []
    for kind, legacy_id, source, amount, calculation in _records(data):
        key = _identity(kind, legacy_id)
        old = conn.execute("SELECT * FROM m5_legacy_records WHERE identity_key=?", (key,)).fetchone()
        sid = mappings.get("shops", {}).get(source.get("shopId"))
        emp = mappings.get("employees", {}).get(source.get("empId"))
        if not old and sid and (kind not in {"shifts", "adjustments"} or emp) and kind in {"shifts", "daily", "monthFees"}:
            old = conn.execute("SELECT * FROM m5_legacy_records WHERE kind=? AND business_key=?", (kind, _business(kind, source, sid, emp))).fetchone()
        conflict = None
        if old:
            unchanged = old["content_hash"] == _fingerprint(source, calculation) and not old["voided"]
            conflict = {"type": "unchanged" if unchanged else "revision", "message": "已导入同一记录，将跳过" if unchanged else "来源记录内容变化，须明确修订或跳过", "currentRecordId": old["id"], "currentVersion": old["version"]}
        elif sid:
            live = None
            if kind == "daily": live = conn.execute("SELECT id FROM finance_daily WHERE shop_id=? AND date=?", (sid, source["date"])).fetchone()
            elif kind == "monthFees": live = conn.execute("SELECT id FROM finance_month_fees WHERE shop_id=? AND month=?", (sid, source["month"])).fetchone()
            elif kind == "shifts" and emp:
                live = next((row for row in conn.execute("SELECT * FROM schedules WHERE employee_id=? AND date=? AND slot=? AND status='active'", (emp, source["date"], calc.SLOTS[source["shiftType"]])) if sid in json.loads(row["shop_ids_json"])), None)
            if live: conflict = {"type": "live_conflict", "message": "与现有新账归属重叠，只能明确跳过，不覆盖新账", "currentRecordId": None, "currentVersion": None}
        if conflict: conflicts.append({"key": key, "kind": kind, "legacyId": legacy_id, **conflict})
    return conflicts


def preview_detail(conn, identifier):
    row = _get(conn, "m5_imports", identifier)
    data = json.loads(row["normalized_json"])
    return {"batch": batch_item(row), "shops": _candidates(conn, data, "shops"), "employees": _candidates(conn, data, "employees"),
            "conflicts": _conflicts(conn, data), "canCommit": row["source_kind"] == "json"}


def prepare(conn, actor, settings, raw, filename, data, source_version):
    raw_hash = hashlib.sha256(raw).hexdigest()
    normalized = dumps(data); normalized_hash = hashlib.sha256(normalized.encode()).hexdigest()
    old = conn.execute("SELECT id FROM m5_imports WHERE raw_sha256=? ORDER BY created_at LIMIT 1", (raw_hash,)).fetchone()
    if old: return preview_detail(conn, old[0])
    settings.origin_dir.mkdir(parents=True, exist_ok=True)
    path = settings.origin_dir / (raw_hash + ".json")
    try:
        with path.open("xb") as output: output.write(raw)
    except FileExistsError:
        if path.is_symlink() or hashlib.sha256(path.read_bytes()).hexdigest() != raw_hash: _error("原档存储冲突，未覆盖现有文件")
    duplicate = conn.execute("SELECT id FROM m5_imports WHERE normalized_sha256=? AND status='committed'", (normalized_hash,)).fetchone()
    identifier = "import_" + uuid4().hex
    safe_name = str(filename or "legacy.json").replace("\\", "/").rsplit("/", 1)[-1][:200]
    conn.execute("INSERT INTO m5_imports(id,source_kind,raw_sha256,normalized_sha256,name,original_path,source_version,normalized_json,preview_json,status,duplicate_of,actor_id,created_at) VALUES(?,'json',?,?,?,?,?,?,?,'prepared',?,?,?)",
        (identifier, raw_hash, normalized_hash, safe_name, path.name, source_version, normalized, dumps(_preview_summary(data)), duplicate[0] if duplicate else None, actor["id"], m3_common.now_epoch()))
    return preview_detail(conn, identifier)


def original(conn, settings, identifier):
    row = _get(conn, "m5_imports", identifier)
    if row["source_kind"] != "json": _error("手工来源没有上传原档", "NOT_FOUND", 404)
    name = row["original_path"]
    if name != row["raw_sha256"] + ".json" or not re.fullmatch(r"[0-9a-f]{64}\.json", name): _error("原档路径无效")
    path = settings.origin_dir / name
    if not path.is_file() or path.is_symlink(): _error("原始JSON文件缺失", "NOT_FOUND", 404)
    raw = path.read_bytes()
    if hashlib.sha256(raw).hexdigest() != row["raw_sha256"]: _error("原始JSON校验失败")
    return raw, row["name"]


def _map_entities(conn, actor, data, body):
    mappings, accounts = {}, []
    now = m3_common.now_epoch()
    for kind, choices in (("shops", body.shops), ("employees", body.employees)):
        selected = {choice.legacy_id: choice for choice in choices}
        if len(selected) != len(choices) or set(selected) != {row["id"] for row in data[kind]}: _error("请为每个历史店铺和员工明确选择映射")
        mappings[kind] = {}
        for old in data[kind]:
            choice = selected[old["id"]]
            linked = conn.execute("SELECT target_id FROM m5_legacy_links WHERE kind=? AND legacy_id=?", (kind, old["id"])).fetchone()
            target = choice.target_id
            if linked:
                if target and target != linked[0]: _error("已有来源对应关系不能静默改绑")
                target = linked[0]
            if target:
                row = _get(conn, "shops" if kind == "shops" else "users", target)
                if kind == "employees" and row["role"] != "employee": _error("历史员工只能关联员工账号")
            else:
                target = ("shop_" if kind == "shops" else "user_") + uuid4().hex
                name = choice.name or old["name"]
                if kind == "shops":
                    name = name.strip()
                    if not 1 <= len(name) <= 100: calc.fail("店铺名称须为1～100字")
                    if conn.execute("SELECT 1 FROM shops WHERE name=?", (name,)).fetchone(): _error("同名店铺已存在，请明确关联")
                    conn.execute("INSERT INTO shops(id,name,status,created_at,version) VALUES(?,?,'active',?,1)", (target, name, now))
                else:
                    try: name = normalize_name(name)
                    except ValueError as error: calc.fail(str(error))
                    if not 2 <= len(name) <= 20: calc.fail("历史员工登录名须为2～20字，可在映射处修改")
                    if conn.execute("SELECT 1 FROM users WHERE username=?", (name,)).fetchone(): _error("同名账号已存在，请明确关联或修改新账号名称")
                    password = secrets.token_urlsafe(18)
                    rate = old.get("rate")
                    rate_bp = calc.cents(rate) if rate is not None and rate != "" else None
                    if rate_bp is not None and not 0 <= rate_bp <= 10000: calc.fail("历史员工比例超出0～100%")
                    status = "disabled" if old.get("status") in {"离职", "inactive", "disabled", "已离职"} else "approved"
                    conn.execute("INSERT INTO users(id,username,name,password_hash,role,status,created_at,rate_bp,version) VALUES(?,?,?,?,'employee',?,?,?,1)", (target, name, name, hash_password(password), status, now, rate_bp))
                    accounts.append({"userId": target, "name": name, "initialPassword": password})
            mappings[kind][old["id"]] = target
            conn.execute("INSERT OR IGNORE INTO m5_legacy_links VALUES(?,?,?,?)", (kind, old["id"], target, now))
        if len(set(mappings[kind].values())) != len(mappings[kind]): _error("同一备份的不同人员/店铺不能映射到同一对象")
    for formula in data["formulas"]:
        current = conn.execute("SELECT id FROM formulas WHERE expr=? ORDER BY version LIMIT 1", (formula["expr"],)).fetchone()
        identifier = current[0] if current else "formula_" + uuid4().hex
        if not current:
            version = conn.execute("SELECT coalesce(max(version),0)+1 FROM formulas").fetchone()[0]
            conn.execute("INSERT INTO formulas(id,version,name,expr,note,status,is_default,created_by,created_at) VALUES(?,?,?,?,?,'active',0,?,?)",
                         (identifier, version, str(formula.get("name", "历史公式"))[:80], formula["expr"], str(formula.get("note", ""))[:2000], actor["id"], now))
        conn.execute("INSERT OR IGNORE INTO m5_legacy_links VALUES('formulas',?,?,?)", (formula["id"], identifier, now))
    return mappings, accounts


def _version(conn, actor, row, reason, import_id=None):
    conn.execute("INSERT INTO m5_legacy_versions(record_id,version,import_id,source_json,calculated_cents,calculation_json,content_hash,actor_id,reason,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)",
        (row["id"], row["version"], import_id or row["last_import_id"], row["source_json"], row["calculated_cents"], row["calculation_json"], row["content_hash"], actor["id"], reason, m3_common.now_epoch()))


def _ensure_target_available(conn, kind, source, sid, emp, identifier):
    """Validate the final destination for every source writer, including revisions."""
    business = _business(kind, source, sid, emp)
    occupied = conn.execute("SELECT id FROM m5_legacy_records WHERE kind=? AND business_key=? AND id<>?", (kind, business, identifier)).fetchone()
    if occupied:
        _error("目标归属已有另一条历史记录，请修订该记录，不能重复记账")
    if kind == "shifts":
        for live in conn.execute("SELECT shop_ids_json FROM schedules WHERE employee_id=? AND date=? AND slot=? AND status='active'", (emp, source["date"], calc.SLOTS[source["shiftType"]])):
            if sid in json.loads(live[0]):
                _error("目标归属与新账同班冲突，不能重复计薪")
    elif kind in {"daily", "monthFees"}:
        table, field = ("finance_daily", "date") if kind == "daily" else ("finance_month_fees", "month")
        occupied = conn.execute("SELECT id FROM " + table + " WHERE shop_id=? AND " + field + "=? AND COALESCE(source_record_id,'')<>?", (sid, source[field], identifier)).fetchone()
        if occupied:
            _error("目标归属已有经营账记录，请修订原记录，不能重复记账")
    return business


def _write_record(conn, actor, batch_id, kind, legacy_id, source, amount, calculation, sid, emp, reason, old=None):
    now = m3_common.now_epoch(); identifier = old["id"] if old else "legacy_" + uuid4().hex
    business = _ensure_target_available(conn, kind, source, sid, emp, identifier)
    state = "recorded" if calculation.get("inputState") == "recorded" else "incomplete" if kind == "shifts" else "unknown"
    day = source.get("date") or source.get("month", "") + "-01"
    slot = calc.SLOTS[source["shiftType"]] if kind == "shifts" else None
    values = (business, _fingerprint(source, calculation), batch_id, day, emp, sid, slot, dumps(source), amount, dumps(calculation), state, now)
    if old:
        conn.execute("UPDATE m5_imports SET reconciliation_json=NULL WHERE id IN (?,?,?)", (old["first_import_id"], old["last_import_id"], batch_id))
        conn.execute("UPDATE m5_legacy_records SET business_key=?,content_hash=?,last_import_id=?,date=?,employee_id=?,shop_id=?,slot=?,source_json=?,calculated_cents=?,calculation_json=?,completion_state=?,updated_at=?,version=version+1,voided=0 WHERE id=?", (*values, identifier))
    else:
        conn.execute("INSERT INTO m5_legacy_records(business_key,content_hash,last_import_id,date,employee_id,shop_id,slot,source_json,calculated_cents,calculation_json,completion_state,updated_at,id,kind,legacy_id,identity_key,first_import_id,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (*values, identifier, kind, legacy_id, _identity(kind, legacy_id), batch_id, now))
    row = _get(conn, "m5_legacy_records", identifier)
    _version(conn, actor, row, reason, batch_id)
    return row


def _mirror(conn, actor, record, reason):
    """One target per stable source. Called only by the importer, in its transaction."""
    source = json.loads(record["source_json"]); kind = record["kind"]; now = m3_common.now_epoch()
    sid = record["shop_id"]; day = record["date"]; identifier = record["target_id"]
    if kind == "daily":
        amounts = {new: calc.cents(source.get(old, 0)) for old, new in (("liushui", "revenue"), ("transfer", "transfer"), ("refund", "refund"), ("cost", "cost"), ("adSpend", "adSpend"), ("fencheng", "referenceShare"))}
        if identifier:
            conn.execute("UPDATE finance_daily SET shop_id=?,date=?,amounts_json=?,note=?,version=?,voided=0,updated_at=?,refund_manual=?,transfer_manual=? WHERE id=?", (sid, day, dumps(amounts), source.get("note", ""), record["version"], now, bool(source.get("refundManual")), bool(source.get("transferManual")), identifier))
        else:
            identifier = str(conn.execute("INSERT INTO finance_daily(shop_id,date,amounts_json,note,updated_at,refund_manual,transfer_manual,is_historical,legacy_locked,source_record_id) VALUES(?,?,?,?,?,?,?,1,1,?)", (sid, day, dumps(amounts), source.get("note", ""), now, bool(source.get("refundManual")), bool(source.get("transferManual")), record["id"])).lastrowid)
    elif kind == "monthFees":
        if identifier: conn.execute("UPDATE finance_month_fees SET shop_id=?,month=?,amount_cents=?,version=?,updated_at=? WHERE id=?", (sid, day[:7], calc.cents(source["amount"]), record["version"], now, identifier))
        else: identifier = str(conn.execute("INSERT INTO finance_month_fees(shop_id,month,amount_cents,version,updated_at,is_historical,legacy_locked,source_record_id) VALUES(?,?,?,1,?,1,1,?)", (sid, day[:7], calc.cents(source["amount"]), now, record["id"])).lastrowid)
    elif kind == "expenses":
        values = (sid, day, source["nature"], str(source.get("type") or "其他"), calc.cents(source["amount"]), str(source.get("note", ""))[:2000], actor["id"], now)
        if identifier: conn.execute("UPDATE expenses SET shop_id=?,date=?,nature=?,type=?,amount_cents=?,note=?,actor_id=?,updated_at=?,version=?,voided=0 WHERE id=?", (*values, record["version"], identifier))
        else:
            identifier = "expense_" + uuid4().hex
            conn.execute("INSERT INTO expenses(shop_id,date,nature,type,amount_cents,note,actor_id,updated_at,id,created_at,is_historical,legacy_locked,source_record_id) VALUES(?,?,?,?,?,?,?,?,?,?,1,1,?)", (*values, identifier, now, record["id"]))
    elif kind == "adjustments":
        kinds = {"客诉/问题扣款", "全勤/绩效奖金", "夜班/加班补贴", "临时奖惩"}
        category = source.get("type") if source.get("type") in kinds else "临时奖惩"
        values = (sid, record["employee_id"], source.get("empNameSnapshot") or person(conn, record["employee_id"])["name"], day, day[:7], category, source["nature"], calc.cents(source["amount"]), str(source.get("note", ""))[:2000], actor["id"], now)
        if identifier: conn.execute("UPDATE adjustments SET shop_id=?,employee_id=?,emp_name_snapshot=?,date=?,month=?,type=?,nature=?,amount_cents=?,note=?,actor_id=?,updated_at=?,version=?,voided=0,voided_at=NULL WHERE id=?", (*values, record["version"], identifier))
        else:
            identifier = "adjustment_" + uuid4().hex
            conn.execute("INSERT INTO adjustments(shop_id,employee_id,emp_name_snapshot,date,month,type,nature,amount_cents,note,actor_id,updated_at,id,created_at,is_historical,legacy_locked,source_record_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,1,1,?)", (*values, identifier, now, record["id"]))
    if identifier: conn.execute("UPDATE m5_legacy_records SET target_id=? WHERE id=?", (identifier, record["id"]))


def _legacy_parent(conn, batch):
    sha = batch["normalized_sha256"]
    conn.execute("INSERT OR IGNORE INTO legacy_archives VALUES(?,?,?,?,?,?)", (sha, batch["name"], batch["normalized_json"], batch["preview_json"], batch["actor_id"], batch["created_at"]))
    conn.execute("INSERT OR IGNORE INTO history_imports VALUES(?,?,?,?)", (sha, batch["actor_id"], batch["created_at"], dumps(json.loads(batch["preview_json"])["counts"])))
    return sha


def rebuild_roster(conn):
    groups = defaultdict(list)
    for row in conn.execute("SELECT * FROM m5_legacy_records WHERE kind='shifts' AND voided=0 ORDER BY created_at,rowid"):
        groups[(row["employee_id"], row["date"], row["slot"])].append(row)
    current = set()
    for (emp, day, slot), rows in groups.items():
        identifier = "m5hist_" + digest([emp, day, slot])[:32]; current.add(identifier)
        batch = _get(conn, "m5_imports", rows[0]["first_import_id"]); sha = _legacy_parent(conn, batch)
        source = json.loads(rows[0]["source_json"]); by_shop = defaultdict(list)
        for row in rows: by_shop[row["shop_id"]].append(row["calculated_cents"])
        wages = {sid: total(values) for sid, values in by_shop.items()}
        conn.execute("INSERT INTO history_roster(id,import_digest,legacy_employee_id,user_id,employee_name,date,slot,shop_ids_json,ordinals_json,wages_json,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET import_digest=excluded.import_digest,legacy_employee_id=excluded.legacy_employee_id,employee_name=excluded.employee_name,shop_ids_json=excluded.shop_ids_json,ordinals_json=excluded.ordinals_json,wages_json=excluded.wages_json",
            (identifier, sha, source.get("empId", emp), emp, source.get("empNameSnapshot") or person(conn, emp)["name"], day, slot, dumps(list(by_shop)), dumps([row["id"] for row in rows]), dumps(wages), batch["created_at"]))
    for row in conn.execute("SELECT id FROM history_roster WHERE id LIKE 'm5hist_%'").fetchall():
        if row[0] not in current: conn.execute("DELETE FROM history_roster WHERE id=?", (row[0],))


def commit(conn, actor, identifier, body):
    batch = _get(conn, "m5_imports", identifier)
    if batch["source_kind"] != "json": _error("手工来源无需导入确认")
    if batch["version"] != body.version: _error("导入批次版本已变化", "VERSION_CONFLICT")
    duplicate = conn.execute("SELECT id FROM m5_imports WHERE normalized_sha256=? AND status='committed'", (batch["normalized_sha256"],)).fetchone()
    if duplicate or batch["status"] == "duplicate":
        if batch["status"] == "prepared": conn.execute("UPDATE m5_imports SET status='duplicate',duplicate_of=?,version=version+1,committed_at=? WHERE id=?", (duplicate[0], m3_common.now_epoch(), identifier))
        return {"batch": batch_item(_get(conn, "m5_imports", identifier)), "importedCount": 0, "revisedCount": 0, "skippedCount": 0, "duplicate": True, "accounts": [], "warnings": ["同份规范化备份已导入，本次不重复记账。"]}
    data = json.loads(batch["normalized_json"])
    mappings, accounts = _map_entities(conn, actor, data, body)
    choices = {item.key: item for item in body.conflicts}
    if len(choices) != len(body.conflicts): _error("冲突选择重复")
    conflicts = {item["key"]: item for item in _conflicts(conn, data, mappings)}
    imported = revised = skipped = 0
    seen_business = set()
    for kind, legacy_id, source, amount, calculation in _records(data):
        key = _identity(kind, legacy_id); conflict = conflicts.get(key); choice = choices.get(key)
        old = None
        if conflict:
            if conflict["type"] == "unchanged" or (choice and choice.action == "skip"): skipped += 1; continue
            if conflict["type"] == "live_conflict" or not choice or choice.action != "revise": _error("存在未明确处理的重叠记录，请刷新预览并选择修订或跳过")
            old = _get(conn, "m5_legacy_records", conflict["currentRecordId"])
            if choice.version != old["version"]: _error("历史来源版本已变化，请刷新预览", "VERSION_CONFLICT")
        sid = mappings["shops"][source["shopId"]]; emp = mappings["employees"].get(source.get("empId"))
        business = (kind, _business(kind, source, sid, emp))
        if kind in {"shifts", "daily", "monthFees"} and business in seen_business: _error("同批次业务归属重复，请先核对原档")
        seen_business.add(business)
        record = _write_record(conn, actor, identifier, kind, legacy_id, source, amount, calculation, sid, emp, body.reason, old)
        _mirror(conn, actor, record, body.reason)
        if old: revised += 1
        else: imported += 1
    conn.execute("UPDATE m5_imports SET status='committed',mappings_json=?,version=version+1,committed_at=? WHERE id=?", (dumps(mappings), m3_common.now_epoch(), identifier))
    rebuild_roster(conn)
    return {"batch": batch_item(_get(conn, "m5_imports", identifier)), "importedCount": imported, "revisedCount": revised, "skippedCount": skipped,
            "duplicate": False, "accounts": accounts, "warnings": json.loads(batch["preview_json"])["warnings"]}


def revise_finance_record(conn, actor, source_record_id, *, source, reason, voided=None, shop_id=None, employee_id=None, expected_version=None):
    """Only source+version writes; the finance caller owns its mirror in this transaction."""
    old = _get(conn, "m5_legacy_records", source_record_id)
    if old["kind"] == "shifts": _error("班次请使用七模块修订入口")
    if expected_version is not None and old["version"] != expected_version: _error("历史来源版本已变化", "VERSION_CONFLICT")
    source = dict(source)
    if voided is not None: source["_voided"] = bool(voided)
    sid = shop_id or old["shop_id"]; emp = employee_id or old["employee_id"]
    calculation = json.loads(old["calculation_json"])
    amount = calc.cents(source.get("amount", 0)) if old["kind"] != "daily" else None
    row = _write_record(conn, actor, old["last_import_id"], old["kind"], old["legacy_id"], source, amount, calculation, sid, emp, reason, old)
    if voided is not None: conn.execute("UPDATE m5_legacy_records SET voided=? WHERE id=?", (bool(voided), row["id"]))
    return _get(conn, "m5_legacy_records", row["id"])


def _shift_item(conn, row, with_history=False):
    source = json.loads(row["source_json"]); frozen = json.loads(row["calculation_json"]); modules = source["modules"]
    history = []
    if with_history:
        history = [{"version": item["version"], "actorName": item["actor_name"], "reason": item["reason"], "createdAt": epoch_iso(item["created_at"]), "source": json.loads(item["source_json"]), "calculatedCents": item["calculated_cents"]} for item in conn.execute("SELECT v.*,u.name actor_name FROM m5_legacy_versions v JOIN users u ON u.id=v.actor_id WHERE record_id=? ORDER BY version DESC", (row["id"],))]
    return {"id": row["id"], "importId": row["first_import_id"], "legacyId": row["legacy_id"], "shopId": row["shop_id"], "shopName": shop_name(conn, row["shop_id"]),
        "employeeId": row["employee_id"], "employeeName": source.get("empNameSnapshot") or person(conn, row["employee_id"])["name"], "date": row["date"], "slot": row["slot"],
        "modules": {"commuteStart": [calc.cents(value) for value in modules["commute"]["start"]], "commuteEnd": [calc.cents(value) for value in modules["commute"]["end"]],
                    **{("afterSales" if key == "afterSales" else key): [calc.cents(value) for value in modules[key]] for key in calc.SUM_KEYS}},
        "checkedModules": source.get("checkedModules", {}), "rateBp": calc.cents(frozen["rate"]), "adSpendCents": calc.cents(source.get("adSpend", 0)),
        "formulaExpr": frozen["formulaExpr"], "calculatedCents": row["calculated_cents"], "inputState": frozen["inputState"], "isFuture": row["date"] > m3_common.today_beijing(),
        "completionStatus": "unknown", "publicationStatus": "unknown", "paymentStatus": "unknown", "isHistorical": True, "legacyLocked": True, "version": row["version"], "note": source.get("note", ""), "history": history}


def shifts(conn, import_id=None, date_from=None, date_to=None, shop_id=None, employee_id=None, offset=0, limit=100):
    clauses = ["kind='shifts'", "voided=0"]; values = []
    for field, value, operator in (("first_import_id", import_id, "="), ("date", date_from, ">="), ("date", date_to, "<="), ("shop_id", shop_id, "="), ("employee_id", employee_id, "=")):
        if value is not None: clauses.append(field + operator + "?"); values.append(value)
    where = " AND ".join(clauses)
    count = conn.execute("SELECT count(*) FROM m5_legacy_records WHERE " + where, values).fetchone()[0]
    rows = conn.execute("SELECT * FROM m5_legacy_records WHERE " + where + " ORDER BY date DESC,id LIMIT ? OFFSET ?", (*values, limit, offset))
    return {"items": [_shift_item(conn, row) for row in rows], "total": count}


def shift_detail(conn, identifier):
    row = _get(conn, "m5_legacy_records", identifier)
    if row["kind"] != "shifts": _error("不是历史班次", "NOT_FOUND", 404)
    return {"shift": _shift_item(conn, row, True)}


def _manual_batch(conn, actor):
    identifier = "manual_" + uuid4().hex
    data = {"version": 6, "employees": [], "shops": [], "shifts": [], "daily": [], "adjustments": [], "expenses": [], "formulas": [], "settings": {}}
    conn.execute("INSERT INTO m5_imports(id,source_kind,normalized_sha256,name,normalized_json,preview_json,status,actor_id,created_at,committed_at) VALUES(?,'manual',?,?,?,?,'committed',?,?,?)",
        (identifier, digest([identifier]), "手工历史补录", dumps(data), dumps(_preview_summary(data)), actor["id"], m3_common.now_epoch(), m3_common.now_epoch()))
    return identifier


def save_shift(conn, actor, body, identifier=None):
    old = _get(conn, "m5_legacy_records", identifier) if identifier else None
    if old and (old["kind"] != "shifts" or old["version"] != body.version): _error("历史班次版本已变化", "VERSION_CONFLICT")
    batch_id = old["first_import_id"] if old else body.import_id or _manual_batch(conn, actor)
    batch = _get(conn, "m5_imports", batch_id)
    if batch["status"] != "committed": _error("请选择已确认导入的来源")
    employee = person(conn, body.employee_id)
    if employee["role"] != "employee": calc.fail("必须选择员工")
    shop_name(conn, body.shop_id)
    legacy_id = old["legacy_id"] if old else "manual_" + uuid4().hex
    modules = body.modules
    source = json.loads(old["source_json"]) if old else {}
    source.update({"id": legacy_id, "empId": body.employee_id, "empNameSnapshot": employee["name"], "shopId": body.shop_id, "date": body.date,
        "shiftType": calc.SLOT_NAMES[body.slot], "rateSnapshot": calc.yuan(body.rate_bp), "adSpend": calc.yuan(body.ad_spend_cents), "_formulaExprSnapshot": body.formula_expr,
        "_rateSource": "manual.explicit", "_formulaSource": "manual.explicit", "note": body.note,
        "modules": {"commute": {"start": [calc.yuan(value) for value in modules.commute_start], "end": [calc.yuan(value) for value in modules.commute_end]},
                    **{key: [calc.yuan(value) for value in getattr(modules, "after_sales" if key == "afterSales" else key)] for key in calc.SUM_KEYS}}})
    flags = {}
    for key in calc.SUM_KEYS:
        checked = body.checked_modules.get(key, [False] * len(source["modules"][key]))
        if len(checked) != len(source["modules"][key]) or any(type(value) is not bool for value in checked): calc.fail("逐格核对标记与金额格子不一致")
        flags[key] = checked
    source["checkedModules"] = flags
    if body.date == "9999-12-31" and body.slot == "overnight": calc.fail("凌晨班跨日超出日期范围")
    minimal = {"settings": {"defaultFormulaId": "manual"}, "employees": [], "formulas": [{"id": "manual", "expr": body.formula_expr}]}
    amount, calculation = calc.shift_calculation(minimal, source)
    row = _write_record(conn, actor, batch_id, "shifts", legacy_id, source, amount, calculation, body.shop_id, body.employee_id, body.reason, old)
    rebuild_roster(conn)
    return {"shift": _shift_item(conn, row, True)}


def _reconciliation_months(conn, identifier):
    # Match verify_legacy_json's first-import ownership. A later revision changes
    # the effective amounts, not the owning batch. Do not count finance mirrors.
    rows = conn.execute("""
        WITH grouped AS (
            SELECT substr(date, 1, 7) AS month, kind, COUNT(*) AS row_count,
                   COUNT(DISTINCT shop_id) AS shop_count,
                   COUNT(*) FILTER (WHERE calculated_cents < 0) AS negatives
            FROM m5_legacy_records
            WHERE first_import_id = ? AND voided = 0 AND date IS NOT NULL
            GROUP BY kind, employee_id, date, slot
        )
        SELECT month,
               SUM(CASE WHEN kind = 'daily' THEN row_count ELSE 0 END) AS daily,
               SUM(CASE WHEN kind = 'shifts' THEN row_count ELSE 0 END) AS shifts,
               COUNT(*) FILTER (WHERE kind = 'shifts') AS schedules,
               COUNT(*) FILTER (WHERE kind = 'shifts' AND shop_count > 1) AS crossShopShifts,
               SUM(CASE WHEN kind = 'adjustments' THEN row_count ELSE 0 END) AS adjustments,
               SUM(CASE WHEN kind = 'expenses' THEN row_count ELSE 0 END) AS expenses,
               SUM(CASE WHEN kind = 'monthFees' THEN row_count ELSE 0 END) AS monthFees,
               SUM(CASE WHEN kind = 'shifts' THEN negatives ELSE 0 END) AS negativeWages
        FROM grouped GROUP BY month ORDER BY month
    """, (identifier,))
    return [dict(row) for row in rows]


def reconciliation(conn, identifier):
    batch = _get(conn, "m5_imports", identifier)
    report = json.loads(batch["reconciliation_json"]) if batch["reconciliation_json"] else {
        "importId": identifier, "status": "not_run",
        "message": "尚未执行同份原档与旧程序的独立对账，不能标记通过。", "details": [],
    }
    return {**report, "months": _reconciliation_months(conn, identifier)}


def historical_wages_by_shop(conn, start_date, end_date, shop_ids=None):
    result = {}
    for row in conn.execute("SELECT * FROM m5_legacy_records WHERE kind='shifts' AND voided=0 AND date>=? AND date<=? ORDER BY created_at,rowid", (start_date, end_date)):
        sid = row["shop_id"]
        if shop_ids is not None and sid not in shop_ids: continue
        item = result.setdefault(sid, {"totalCents": 0, "days": {}, "recordCount": 0, "incompleteCount": 0, "futureCount": 0, "issues": []})
        item["totalCents"] = money(item["totalCents"] + row["calculated_cents"])
        item["days"][row["date"]] = money(item["days"].get(row["date"], 0) + row["calculated_cents"])
        item["recordCount"] += 1
        item["incompleteCount"] += row["completion_state"] != "recorded"
        item["futureCount"] += row["date"] > m3_common.today_beijing()
        overlaps = [live for live in conn.execute("SELECT shop_ids_json FROM schedules WHERE employee_id=? AND date=? AND slot=? AND status='active'", (row["employee_id"], row["date"], row["slot"])) if sid in json.loads(live[0])]
        if overlaps: item["issues"].append(row["date"] + " 历史与新排班重叠，利润尚不可确认，须解决重复来源")
    for item in result.values():
        if item["incompleteCount"]: item["issues"].append(f"历史班次{item['incompleteCount']}条输入不完整，计算值不代表已完成")
        if item["futureCount"]: item["issues"].append(f"历史班次{item['futureCount']}条日期在未来")
    return result


def historical_profit_by_shop(conn, month, shop_ids=None):
    rows = list(conn.execute("SELECT * FROM m5_legacy_records WHERE voided=0 AND substr(date,1,7)=? ORDER BY created_at,rowid", (month,)))
    result = {}
    for sid in dict.fromkeys(row["shop_id"] for row in rows):
        if shop_ids is not None and sid not in shop_ids: continue
        selected = [row for row in rows if row["shop_id"] == sid]
        sources = [(row, json.loads(row["source_json"])) for row in selected]
        daily = [source for row, source in sources if row["kind"] == "daily"]
        values = {key: calc.ordered_sum(source.get(key, 0) for source in daily) for key in ("liushui", "transfer", "refund", "cost", "adSpend")}
        op = calc.round2(values["liushui"] + values["transfer"] - values["refund"] - values["cost"] - values["adSpend"])
        wages = calc.ordered_sum((calc.yuan(row["calculated_cents"]) for row in selected if row["kind"] == "shifts"), rounded=True)
        bonus = calc.ordered_sum((source.get("amount", 0) for row, source in sources if row["kind"] == "adjustments" and source["nature"] == "bonus"), rounded=True)
        deduction = calc.ordered_sum((source.get("amount", 0) for row, source in sources if row["kind"] == "adjustments" and source["nature"] == "deduction"), rounded=True)
        out = calc.ordered_sum(source.get("amount", 0) for row, source in sources if row["kind"] == "expenses" and source["nature"] == "expense")
        income = calc.ordered_sum(source.get("amount", 0) for row, source in sources if row["kind"] == "expenses" and source["nature"] == "income")
        fee = calc.ordered_sum(source.get("amount", 0) for row, source in sources if row["kind"] == "monthFees")
        net = calc.round2(op - calc.round2(wages + bonus - deduction) - out + income - fee)
        result[sid] = {"legacyCalculatedNetCents": calc.cents(net), "recordCount": len(selected)}
    return result
