"""Create isolated M1-M3 prerequisites; never perform an M4 acceptance action.

Run only with backend/.venv/Scripts/python.exe. Existing output directories are
always refused. The synthetic business clock is patched only inside this seed
process so real M3 APIs can record yesterday's attendance and submitted images.
No HTTP server is started, no production database is opened, and no direct SQL
writes are used. Default formula_v1 comes only from the standard migration.
"""
from __future__ import annotations

import argparse
from contextlib import closing
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
import hashlib
import json
from pathlib import Path
import re
import secrets
import sqlite3
import sys
from unittest.mock import patch

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[1]
BEIJING = timezone(timedelta(hours=8))
SLOT_NAMES = {"morning": "早班", "afternoon": "下午班", "evening": "晚班", "overnight": "凌晨班"}
ACCOUNTS = {
    "manager": ("验收店长", "manager", "执行所有后续 M4 界面操作"),
    "cross_shop": ("验收跨店甲", "employee", "两店各扣20元投流，界面算薪目标1360元"),
    "empty_employee": ("验收空白乙", "employee", "无排班、无工资；同角色切号后必须为空"),
    "monthly": ("验收月结丙", "employee", "独立月结1000元与后续补差闭环"),
    "review_only": ("验收核对丁", "employee", "待核对退款与缺图测试，不参加甲/丙月结"),
}
EMPTY_M4_TABLES = (
    "review_shops", "review_events", "review_requests", "formula_events",
    "payroll_inputs", "payroll_snapshots", "payroll_events", "payroll_requests", "payroll_booking",
    "payroll_shop_inputs", "payroll_shop_snapshots", "adjustments", "adjustment_events",
    "wage_statements", "wage_payments", "settlement_events", "settlement_requests", "wages",
)
ALLOWED_REQUESTS = {
    ("GET", "/setup/status"), ("POST", "/setup/manager"), ("POST", "/auth/login"),
    ("POST", "/users"), ("POST", "/shops"), ("GET", "/settings/payroll-defaults"),
    ("PUT", "/settings/payroll-defaults"), ("POST", "/schedules"),
    ("POST", "/handoff/check-in"), ("POST", "/handoff/check-out"), ("POST", "/proofs/upload"),
    ("POST", "/proofs/save-batch"), ("POST", "/business-entries/upload"),
}


def write_json(path: Path, value) -> None:
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def reserve_output(raw: str | None, today: date) -> tuple[Path, date]:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", default=raw, help="New direct child of .local named m4-r5-*; never overwritten")
    parser.add_argument("--date", dest="day", help="Completed Beijing date within the current month; defaults to yesterday")
    args = parser.parse_args()
    expected_python = (ROOT / "backend/.venv/Scripts/python.exe").resolve()
    if sys.version_info[:2] != (3, 12) or Path(sys.executable).resolve() != expected_python:
        parser.error("必须使用 backend/.venv/Scripts/python.exe（Python 3.12）")
    try:
        day = date.fromisoformat(args.day) if args.day else today - timedelta(days=1)
    except ValueError:
        parser.error("--date 必须为 YYYY-MM-DD")
    if not day < today or day.strftime("%Y-%m") != today.strftime("%Y-%m"):
        parser.error("前置日期必须是北京时间本月已结束日期；每月1日无法满足，请在2日以后生成")
    local = (ROOT / ".local").resolve()
    if not local.is_relative_to(ROOT):
        parser.error(".local 解析后的路径必须位于项目内")
    default_name = "m4-r5-" + datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ") + "-" + secrets.token_hex(3)
    output = Path(args.output) if args.output else local / default_name
    if not output.is_absolute():
        output = ROOT / output
    output = output.resolve()
    if output.parent != local or not output.name.startswith("m4-r5-"):
        parser.error("输出目录必须是项目 .local/m4-r5-* 的直接子目录")
    if output.exists():
        parser.error(f"拒绝覆盖已存在目录：{output}")
    output.mkdir(parents=True, exist_ok=False)
    return output, day


class Seeder:
    def __init__(self, output: Path, day: date, client):
        self.output = output
        self.day = day.isoformat()
        self.client = client
        self.auth = {}
        self.accounts = {}
        self.requests = []
        self.images = []
        self.review_entry = None
        self.clock = int(datetime.now(BEIJING).timestamp())

    def request(self, actor, method, path, expected=200, **kwargs):
        allowed_business = method == "PUT" and re.fullmatch(r"/business-entries/[a-zA-Z0-9_-]+", path)
        if (method, path) not in ALLOWED_REQUESTS and not allowed_business:
            raise RuntimeError(f"Fixture 禁止调用非 M1-M3 端点：{method} {path}")
        headers = dict(self.auth.get(actor, {}))
        headers.update(kwargs.pop("headers", {}))
        if method != "GET":
            headers["X-Request-Id"] = "m4-fixture-" + secrets.token_hex(16)
        response = self.client.request(method, "/api/v1" + path, headers=headers, **kwargs)
        self.requests.append({"actor": actor, "method": method, "path": path, "status": response.status_code})
        write_json(self.output / "m1-m3-http-transcript.json", self.requests)
        if response.status_code != expected:
            raise RuntimeError(f"{method} {path}: expected {expected}, received {response.status_code}: {response.text}")
        return response

    def authenticate(self, key, setup=False):
        account = self.accounts[key]
        self.client.cookies.clear()
        bootstrap = self.request(None, "GET", "/setup/status")
        body = {"name": account["name"], "password": account["password"]}
        if setup:
            body["passwordConfirm"] = account["password"]
        response = self.request(None, "POST", "/setup/manager" if setup else "/auth/login",
                                201 if setup else 200, json=body,
                                headers={"X-CSRF-Token": bootstrap.headers["X-CSRF-Token"]})
        token = self.client.cookies.get("paydesk_session")
        if not token:
            raise RuntimeError("登录响应未设置本地会话 Cookie")
        self.auth[key] = {"Cookie": f"paydesk_session={token}", "X-CSRF-Token": response.json()["csrfToken"]}
        account["id"] = response.json()["user"]["id"]

    def create_accounts(self):
        for key, (name, role, purpose) in ACCOUNTS.items():
            self.accounts[key] = {"name": name, "role": role, "purpose": purpose,
                                  "password": "Local-" + secrets.token_hex(10) + "!"}
        write_json(self.output / "credentials.json", self.accounts)
        self.authenticate("manager", setup=True)
        for key, account in self.accounts.items():
            if key == "manager":
                continue
            created = self.request("manager", "POST", "/users", 201,
                                   json={"name": account["name"], "role": "employee", "initialPassword": account["password"]})
            account["id"] = created.json()["user"]["id"]
            if created.json()["user"]["status"] != "approved":
                raise RuntimeError("合成员工没有处于已批准状态")
            self.authenticate(key)
        write_json(self.output / "credentials.json", self.accounts)

    def image(self, tag, employee, shop, phase, amount, slot):
        from PIL import Image, ImageDraw, ImageFont
        source = self.output / "source-images"
        source.mkdir(exist_ok=True)
        path = source / (tag + ".png")
        font_file = Path("C:/Windows/Fonts/msyh.ttc")
        if not font_file.is_file():
            raise RuntimeError("缺少微软雅黑字体，无法生成清晰的中文合成凭证")
        font = lambda size: ImageFont.truetype(str(font_file), size)
        image = Image.new("RGB", (1100, 680), "#f8fafc")
        draw = ImageDraw.Draw(image)
        draw.rectangle((0, 0, 1100, 110), fill="#0f172a")
        draw.text((46, 28), "PayDesk 本地合成验收凭证", font=font(36), fill="white")
        draw.text((48, 143), "非真实经营数据 · 仅 M1-M3 前置", font=font(25), fill="#475569")
        draw.text((48, 207), f"{employee}  /  {shop}", font=font(31), fill="#0f172a")
        draw.text((48, 266), f"{self.day}  {SLOT_NAMES[slot]}  ·  {phase}", font=font(30), fill="#334155")
        formatted = f"{Decimal(amount):,.2f}"
        draw.rounded_rectangle((45, 335, 1055, 510), radius=18, fill="#ecfdf5", outline="#a7f3d0", width=2)
        draw.text((76, 366), f"金额  ¥ {formatted}", font=font(67), fill="#065f46")
        draw.text((48, 558), "请在正式核对页面根据图上金额手工录入。", font=font(27), fill="#334155")
        draw.text((48, 608), "当前未核对、未算薪、未确认、未公布。", font=font(25), fill="#64748b")
        image.save(path, "PNG")
        with Image.open(path) as reopened:
            reopened.verify()
        self.images.append({"path": str(path), "employee": employee, "shop": shop, "phase": phase,
                            "amountYuan": f"{Decimal(amount):.2f}", "date": self.day, "slot": slot,
                            "sha256": hashlib.sha256(path.read_bytes()).hexdigest()})
        return path

    def proof(self, key, shift, shop, phase, amount, tag):
        path = self.image(tag, self.accounts[key]["name"], shop["name"], "上班凭证 START" if phase == "start" else "下班凭证 END", amount, shift["slot"])
        self.clock = int(datetime.fromisoformat(shift["startsAt"] if phase == "start" else shift["endsAt"]).timestamp()) + (600 if phase == "start" else -60)
        uploaded = self.request(key, "POST", "/proofs/upload", 201,
                                data={"shiftId": shift["id"], "shopId": shop["id"], "phase": phase},
                                files={"file": (path.name, path.read_bytes(), "image/png")}).json()
        saved = self.request(key, "POST", "/proofs/save-batch", json={
            "shiftId": shift["id"], "phase": phase, "items": [{"shopId": shop["id"], "version": 0,
            "mainFileId": uploaded["fileId"], "extraFileIds": [], "note": "本地合成前置图片；由店长在UI核对", "reason": ""}]}).json()
        if saved["proofs"][0]["checkedStatus"] != "pending":
            raise RuntimeError("M3 凭证意外被提前核对")

    def schedule(self, key, shops, slot, tag, end_amount="1000.00", missing_end=False):
        shift = self.request("manager", "POST", "/schedules", 201, json={
            "date": self.day, "slot": slot, "employeeId": self.accounts[key]["id"],
            "shopIds": [shop["id"] for shop in shops], "reason": f"M1-M3合成前置：{tag}"}).json()["schedule"]
        for index, shop in enumerate(shops, 1):
            self.proof(key, shift, shop, "start", "0.00", f"{tag}-shop{index}-start")
        attendance = {"shiftId": shift["id"], "shopIds": shift["shopIds"]}
        self.request(key, "POST", "/handoff/check-in", json=attendance)
        if tag == "review-only":
            self.review_entry = self.pending_business(shift, shops[0])
        if not missing_end:
            for index, shop in enumerate(shops, 1):
                self.proof(key, shift, shop, "end", end_amount, f"{tag}-shop{index}-end")
            self.request(key, "POST", "/handoff/check-out", json=attendance)
        return {"purpose": tag, "employeeKey": key, "employeeName": self.accounts[key]["name"],
                "shift": shift, "startYuan": "0.00", "endYuan": None if missing_end else end_amount}

    def pending_business(self, shift, shop):
        key = "review_only"
        self.clock = int(datetime.fromisoformat(shift["startsAt"]).timestamp()) + 1200
        identifier = "fixture_refund_" + secrets.token_hex(10)
        path = self.image("review-pending-refund", self.accounts[key]["name"], shop["name"], "退款凭证 · 待核对", "10.00", shift["slot"])
        file_id = self.request(key, "POST", "/business-entries/upload", 201,
                               data={"sourceShiftId": shift["id"], "shopId": shop["id"], "entryId": identifier},
                               files={"file": (path.name, path.read_bytes(), "image/png")}).json()["fileId"]
        entry = self.request(key, "PUT", "/business-entries/" + identifier, json={
            "version": 0, "sourceShiftId": shift["id"], "shopId": shop["id"], "type": "refund",
            "amountCents": 1000, "occurredAt": datetime.fromtimestamp(self.clock, BEIJING).isoformat(),
            "attributionMode": "manual", "targetShiftId": shift["id"], "targetEmployeeId": None,
            "fileIds": [file_id], "note": "独立核对用10元退款，不归属跨店甲或月结丙", "reason": ""}).json()["entry"]
        if entry["checkedStatus"] != "pending":
            raise RuntimeError("分类业务意外被提前核对")
        return entry


def verify_prerequisites(output: Path, manifest) -> dict:
    from PIL import Image
    database = output / "paydesk.sqlite3"
    with closing(sqlite3.connect(f"file:{database.as_posix()}?mode=ro", uri=True)) as connection:
        connection.row_factory = sqlite3.Row
        count = lambda table: connection.execute(f'SELECT COUNT(*) FROM "{table}"').fetchone()[0]
        m4_counts = {table: count(table) for table in EMPTY_M4_TABLES}
        if any(m4_counts.values()):
            raise RuntimeError(f"发现不应预置的 M4 状态：{m4_counts}")
        formulas = [dict(row) for row in connection.execute("SELECT id,version,is_default,created_by FROM formulas")]
        if formulas != [{"id": "formula_v1", "version": 1, "is_default": 1, "created_by": None}]:
            raise RuntimeError("只允许迁移自带的 formula_v1，不允许提前创建公式")
        counts = {table: count(table) for table in ("users", "shops", "schedules", "work_entries", "proofs", "proof_files", "business_entries")}
        if counts != {"users": 5, "shops": 2, "schedules": 4, "work_entries": 5, "proofs": 9, "proof_files": 10, "business_entries": 1}:
            raise RuntimeError(f"M1-M3 前置数据数量不符：{counts}")
        if connection.execute("SELECT COUNT(exited_at) FROM work_entries").fetchone()[0] != 4:
            raise RuntimeError("只有缺下班图的门店应保留未下班状态")
        if connection.execute("SELECT COUNT(*) FROM users WHERE status='approved'").fetchone()[0] != 5:
            raise RuntimeError("账号状态不符")
        if connection.execute("SELECT COUNT(*) FROM shops WHERE status='active'").fetchone()[0] != 2:
            raise RuntimeError("门店状态不符")
        if connection.execute("SELECT COUNT(*) FROM business_entries WHERE checked_status='pending'").fetchone()[0] != 1:
            raise RuntimeError("业务没有保持待核对状态")
        violations = connection.execute("PRAGMA foreign_key_check").fetchall()
        if violations:
            raise RuntimeError("合成库外键校验失败")
        assets = []
        for row in connection.execute("SELECT id,extension,content_hash FROM proof_files"):
            path = output / "proof-files" / (row["id"] + "." + row["extension"])
            if not path.resolve().is_relative_to(output) or path.is_symlink():
                raise RuntimeError("凭证图片越出隔离目录")
            if hashlib.sha256(path.read_bytes()).hexdigest() != row["content_hash"]:
                raise RuntimeError("凭证图片内容哈希不符")
            with Image.open(path) as image:
                if image.format != "PNG" or image.size != (1100, 680):
                    raise RuntimeError("图片不是预期的真实合成 PNG")
                image.verify()
            assets.append(str(path))
        settings = dict(connection.execute("SELECT rate_bp,ad_morning_cents,ad_afternoon_cents,ad_evening_cents,ad_overnight_cents FROM payroll_settings WHERE id=1").fetchone())
        if settings != {"rate_bp": 7000, "ad_morning_cents": 2000, "ad_afternoon_cents": 2000, "ad_evening_cents": 2000, "ad_overnight_cents": 2000}:
            raise RuntimeError("全局参数不是70%及每班20元投流")
        employee_months = [dict(row) for row in connection.execute("SELECT employee_id,substr(date,1,7) AS month,COUNT(*) AS shifts FROM schedules GROUP BY employee_id,substr(date,1,7)")]
        clean_id = manifest["accounts"]["empty_employee"]["id"]
        if any(row["employee_id"] == clean_id for row in employee_months):
            raise RuntimeError("空白员工不应预置班次")
        return {"only_m1_m3_prerequisites": True, "m4_acceptance_performed": False,
                "counts": counts, "m4_empty_table_counts": m4_counts, "migration_default_formula_only": formulas,
                "payroll_defaults": settings, "employee_months": employee_months,
                "foreign_key_violations": [], "verified_synthetic_pngs": assets,
                "migrations": [row[0] for row in connection.execute("SELECT version FROM schema_migrations ORDER BY version")],
                "empty_employee_has_no_shifts_or_published_wages": True}


def write_instructions(output: Path, manifest):
    day, month = manifest["date"], manifest["month"]
    quote = lambda value: "'" + str(value).replace("'", "''") + "'"
    (output / "backend-env.ps1").write_text(
        "$env:PAYDESK_ENV = 'dev'\n" + "$env:PAYDESK_DATA_DIR = " + quote(output) + "\n"
        + "$env:PAYDESK_DB_PATH = " + quote(output / "paydesk.sqlite3") + "\n", encoding="utf-8")
    (output / "frontend-env.ps1").write_text("$env:VITE_BASE_PATH = '/'\n", encoding="utf-8")
    lines = ["# 仅限本地合成验收的账号说明", "", "口令仅写在同目录 credentials.json；不得用于真实环境。", "",
             "| 用途键 | 登录姓名 | 角色 | 用途 |", "|---|---|---|---|"]
    for key, account in manifest["accounts"].items():
        lines.append(f"| {key} | {account['name']} | {account['role']} | {account['purpose']} |")
    (output / "accounts.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    instructions = f"""# M4 浏览器验收前置（不是 R5 验收结果）

生成时间：{manifest['createdAt']}。前置日期：**{day}**；月份：**{month}**，均按北京时间。
数据库、原始 PNG、服务图片、凭据和说明全部位于此隔离目录。当前没有服务监听端口。
目录已存在时脚本直接退出，不提供覆盖或删除选项。重复生成请用新的 `.local/m4-r5-*` 目录。

## 总控在 R4 通过后启动

后端环境：`PAYDESK_ENV=dev`、`PAYDESK_DATA_DIR={output.as_posix()}`、`PAYDESK_DB_PATH={(output / 'paydesk.sqlite3').as_posix()}`。
从项目根目录载入 `backend-env.ps1` 后执行：
`backend/.venv/Scripts/python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000 --workers 1 --no-proxy-headers`。
前端环境仅需 `VITE_BASE_PATH=/`，可载入 `frontend-env.ps1`，执行 `npm --prefix frontend run dev -- --host 127.0.0.1`。
现有 Vite 固定使用 5173，`/api` 代理到 `127.0.0.1:8000`；不需另造 API 地址环境变量。
浏览器打开 `http://127.0.0.1:5173`。账号用途见 `accounts.md`，合成口令只在 `credentials.json`。

## 1360 元：验收跨店甲

{day} 早班同时负责「验收青竹店」「验收白鹭店」。两店图片均为上班 **0.00 元**、下班 **1000.00 元**。
在 `/employer/reviews` 选择日期及跨店甲，真实打开四张图片，分别手填 0 / 1000 并确认两店。
在 `/employer/payroll` 选择该班，保留标准公式、70% 提成、每店投流20元，通过 UI 生成快照。
每店 `(1000-0)*70%-20=680`，合计 **1360.00 元（136000分）**。目前不存在任何核对或工资快照。

## 1000 元与补差：验收月结丙

{day} 下午班只负责「验收青竹店」。图片为上班 **0.00 元**、下班 **1457.14 元**。
在核对页手填 0 / 1457.14 并确认，在算薪页保留70%与20元投流后生成快照。
`ROUND(1457.14*0.7-20,2) = ROUND(999.998,2) = 1000.00元`，无需预设或通过API覆盖参数。
在 `/employer/wages` 选择 {month}、月结丙，经 UI 确认原始1000元、公布。
随后 UI 新增100元奖金，生成+100待公布补差；将奖金改200元，检查旧单stale禁止公布；刷新为唯一+200补差。
在该补差尚未公布时作废奖金，再刷新应只撤销待公布单，不能生成0元补差。该流程所有动作尚未执行。
如需负补差，在上述归零后用 UI 新增100元扣款并生成/公布-100差额，检查待回收提示及禁止向负数单发放。
分次发放/超额拦截应在已公布1000元正数单上操作；别把待公布或负单当发放对象。

## 隔离的核对和缺图场景

「验收核对丁」{day}下午班在白鹭店有完整0/1000图片及一条 **10元退款 pending**，归属本人此班，供 UI 确认/退回。
核对丁同日晚班只有上班0元图片、缺下班图，供核对不完整拦截测试。
这些班次不属于跨店甲或月结丙，不能将核对丁加入两组算薪/月结验收选择。
「验收空白乙」没有排班或任何工资。公布甲/丙后，同为employee切换到乙，{month}工资页必须为空；不能沿用上个员工缓存。
另外月份的空态只需切换月份，不必预填数据；需要新业务月份请正式通过 UI 建立独立班次与原始凭证。

## 前置数据边界

脚本只调用白名单内 M1-M3 API；历史时钟只在种子进程内模拟，实际会话时钟不修改。
未调用核对、公式创建、算薪、奖惩、确认、公布或发放端点。迁移仅自带默认formula_v1。
`verification.json` 记录M4相关18张状态表均空、1条业务待核对、10张PNG可完整解码和外键零违规。
`m1-m3-http-transcript.json` 记录全部方法、路径与状态码（不含密码或会话）；`manifest.json` 记录班次与图片内容。
这些文件只证明前置就绪，不能作为 M4 功能或浏览器验收通过证据。
"""
    (output / "README.md").write_text(instructions, encoding="utf-8")


def main() -> int:
    output, day = reserve_output(None, datetime.now(BEIJING).date())
    run = {"command": [sys.executable, *sys.argv], "python": sys.version, "startedAt": datetime.now(BEIJING).isoformat()}
    try:
        sys.path.insert(0, str(ROOT / "backend"))
        from fastapi.testclient import TestClient
        from app.core.config import Settings
        from app.main import create_app
        settings = Settings(env="dev", data_dir=output, db_path=output / "paydesk.sqlite3")
        with TestClient(create_app(settings)) as client:
            seed = Seeder(output, day, client)
            seed.create_accounts()
            shops = [seed.request("manager", "POST", "/shops", 201,
                                  json={"name": name, "note": "本地合成验收门店", "version": 0}).json()["shop"]
                     for name in ("验收青竹店", "验收白鹭店")]
            defaults = seed.request("manager", "GET", "/settings/payroll-defaults").json()
            seed.request("manager", "PUT", "/settings/payroll-defaults", json={"version": defaults["version"],
                         "rateBp": 7000, "adCents": {slot: 2000 for slot in SLOT_NAMES}})
            with patch("app.services.m3_common.now_epoch", side_effect=lambda: seed.clock):
                scenarios = [seed.schedule("cross_shop", shops, "morning", "cross-shop-1360"),
                             seed.schedule("monthly", shops[:1], "afternoon", "monthly-1000", "1457.14"),
                             seed.schedule("review_only", shops[1:], "afternoon", "review-only")]
                scenarios.append(seed.schedule("review_only", shops[:1], "evening", "missing-end", missing_end=True))
            manifest = {"createdAt": datetime.now(BEIJING).isoformat(), "date": day.isoformat(), "month": day.strftime("%Y-%m"),
                        "output": str(output), "database": str(settings.db_path),
                        "accounts": {key: {field: value for field, value in account.items() if field != "password"}
                                     for key, account in seed.accounts.items()},
                        "shops": shops, "scenarios": scenarios, "pendingBusiness": seed.review_entry, "sourceImages": seed.images,
                        "m4AcceptancePerformed": False}
            write_json(output / "manifest.json", manifest)
        verification = verify_prerequisites(output, manifest)
        write_json(output / "verification.json", verification)
        write_instructions(output, manifest)
        run.update(exitCode=0, completedAt=datetime.now(BEIJING).isoformat(), output=str(output),
                   m1M3Only=True, m4AcceptancePerformed=False)
        write_json(output / "seed-run.json", run)
        print(json.dumps({"output": str(output), "date": day.isoformat(), "month": day.strftime("%Y-%m"),
                          "credentialsFile": str(output / "credentials.json"), "instructions": str(output / "README.md"),
                          "verification": str(output / "verification.json"), "exitCode": 0,
                          "m1M3Only": True, "m4AcceptancePerformed": False}, ensure_ascii=False))
        return 0
    except Exception as error:
        run.update(exitCode=1, failedAt=datetime.now(BEIJING).isoformat(), error=str(error), output=str(output))
        write_json(output / "seed-run.json", run)
        print(json.dumps({"output": str(output), "exitCode": 1, "error": str(error)}, ensure_ascii=False), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
