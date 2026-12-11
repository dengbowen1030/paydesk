"""Real single-worker M2 race benchmark; writes only its designated report.

Run with backend/.venv/Scripts/python.exe scripts/bench_m2_grab.py.
Each run seeds an isolated temporary WAL database before starting Uvicorn.
Credentials and sessions are local fixtures; all measured operations use HTTP.
"""
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack, closing
from datetime import datetime, timedelta, timezone
import json
import math
import os
from pathlib import Path
import platform
import signal
import socket
import sqlite3
import subprocess
import sys
import tempfile
from threading import Barrier
import time
from uuid import uuid4

import httpx

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
from app.core.db import connect_db
from app.core.locks import write_lock, write_tx
from app.core.migrate import migrate
from app.core.security import hash_password

BEIJING = timezone(timedelta(hours=8))
REPORT = ROOT / ".orchestration" / "logs" / "M2-bench-report.md"
PASSWORD = "M2BenchFixturePassword123"


def percentile(values, percent):
    ordered = sorted(values)
    return ordered[max(0, math.ceil(percent / 100 * len(ordered)) - 1)]


def metrics(values):
    return {"min": min(values), "P50": percentile(values, 50), "P95": percentile(values, 95),
            "P99": percentile(values, 99), "max": max(values)} if values else {}


def process_memory_mb(pid):
    """Return current and peak process RSS/working set without extra dependencies."""
    if sys.platform == "win32":
        import ctypes
        from ctypes import wintypes
        class Counters(ctypes.Structure):
            _fields_ = [("cb", wintypes.DWORD), ("PageFaultCount", wintypes.DWORD)] + [
                (field, ctypes.c_size_t) for field in (
                    "PeakWorkingSetSize", "WorkingSetSize", "QuotaPeakPagedPoolUsage", "QuotaPagedPoolUsage",
                    "QuotaPeakNonPagedPoolUsage", "QuotaNonPagedPoolUsage", "PagefileUsage", "PeakPagefileUsage")]
        kernel = ctypes.WinDLL("kernel32", use_last_error=True)
        psapi = ctypes.WinDLL("psapi", use_last_error=True)
        kernel.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
        kernel.OpenProcess.restype = wintypes.HANDLE
        kernel.CloseHandle.argtypes = [wintypes.HANDLE]
        psapi.GetProcessMemoryInfo.argtypes = [wintypes.HANDLE, ctypes.POINTER(Counters), wintypes.DWORD]
        psapi.GetProcessMemoryInfo.restype = wintypes.BOOL
        handle = kernel.OpenProcess(0x410, False, pid)
        if not handle:
            raise ctypes.WinError(ctypes.get_last_error())
        try:
            counters = Counters()
            counters.cb = ctypes.sizeof(counters)
            if not psapi.GetProcessMemoryInfo(handle, ctypes.byref(counters), counters.cb):
                raise ctypes.WinError(ctypes.get_last_error())
            return counters.WorkingSetSize / 1024**2, counters.PeakWorkingSetSize / 1024**2
        finally:
            kernel.CloseHandle(handle)
    status = Path(f"/proc/{pid}/status").read_text()
    fields = {line.split(":", 1)[0]: line.split(":", 1)[1].strip() for line in status.splitlines() if ":" in line}
    return float(fields["VmRSS"].split()[0]) / 1024, float(fields["VmHWM"].split()[0]) / 1024


def seed(path):
    now = datetime.now(BEIJING).replace(second=0, microsecond=0)
    encoded = hash_password(PASSWORD)
    plans = []
    with closing(connect_db(path)) as connection:
        migrate(connection)
        with write_lock, write_tx(connection):
            for index in range(18):
                actor, role = (f"employee{index:02}", "employee") if index < 15 else (f"manager{index-15}", "manager")
                connection.execute("INSERT INTO users(id,username,name,password_hash,role,status,created_at) VALUES(?,?,?,?,?,'approved',?)",
                                   (actor, actor, actor, encoded, role, int(time.time())))
            for shop in ("A", "B"):
                connection.execute("INSERT INTO shops(id,name,created_at) VALUES(?,?,?)", (shop, f"Bench {shop}", int(time.time())))
            rounds = []
            for start, end in ((-1, 2), (2, 3), (3, 4)):
                opens, closes = now + timedelta(hours=start), now + timedelta(hours=end)
                rounds.append({"opens": opens.strftime("%Y-%m-%dT%H:%M"), "closes": closes.strftime("%Y-%m-%dT%H:%M"),
                               "opensAt": int(opens.timestamp()), "closesAt": int(closes.timestamp()), "quota": 1})
            for index in range(11):
                day = (now.date() + timedelta(days=30+index)).isoformat()
                capacities = {"A": 1} if index < 10 else {"A": 5, "B": 1}
                cells = [{"date": day, "slot": "morning", "shopId": shop, "capacity": capacity} for shop, capacity in capacities.items()]
                plan_id = f"bench-plan-{index:02}"
                connection.execute("INSERT INTO grab_plans(id,name,start_date,end_date,rounds_json,cells_json,version,created_at) VALUES(?,?,?,?,?,?,1,?)",
                                   (plan_id, plan_id, day, day, json.dumps(rounds), json.dumps(cells), int(time.time())))
                plans.append({"id": plan_id, "date": day, "shops": list(capacities)})
        assert connection.execute("PRAGMA journal_mode").fetchone()[0] == "wal"
    return plans


def db_state(path, plan):
    """Independent verification of actual live rows, including transferred-seat rules."""
    with closing(connect_db(path)) as connection:
        rows = connection.execute("""SELECT s.*,u.employee_id AS owner,u.date,u.slot,u.round_number,sch.shop_ids_json
            FROM grab_seats s JOIN grab_units u ON u.id=s.unit_id JOIN schedules sch ON sch.id=s.schedule_id
            WHERE u.plan_id=? AND s.retired=0 AND sch.status='active'
            AND sch.employee_id=s.employee_id AND sch.date=u.date AND sch.slot=u.slot""", (plan["id"],)).fetchall()
        valid = [row for row in rows if row["shop_id"] in json.loads(row["shop_ids_json"])]
        counts = {shop: sum(row["shop_id"] == shop for row in valid) for shop in plan["shops"]}
        charged_units = {(row["employee_id"], row["unit_id"]) for row in valid if row["charge_quota"] and row["employee_id"] == row["owner"]}
        return counts, charged_units


def check(response, status, code=None):
    assert response.status_code == status, f"Expected {status}, got {response.status_code}: {response.text}"
    if code is not None:
        assert response.json()["error"]["code"] == code, response.text


def run():
    samples = {"last_seat": [], "cross_shop": [], "retry": [], "manager_read": []}
    oversell = extra_quota = completed_rounds = 0
    memories, rows = [], []
    failure = None
    started = datetime.now(BEIJING).isoformat(timespec="seconds")
    try:
        with tempfile.TemporaryDirectory(prefix="paydesk-m2-bench-") as directory:
            work = Path(directory)
            db_path = work / "bench.sqlite3"
            plans = seed(db_path)
            with socket.socket() as listener:
                listener.bind(("127.0.0.1", 0))
                port = listener.getsockname()[1]
            base = f"http://127.0.0.1:{port}"
            pid_file = work / "server.pid"
            environment = {**os.environ, "PAYDESK_ENV": "dev", "PAYDESK_DB_PATH": str(db_path),
                           "PAYDESK_DATA_DIR": str(work), "PYTHONUNBUFFERED": "1", "M2_BENCH_PID_FILE": str(pid_file)}
            # Windows venv python.exe can be a small redirector process. The child
            # reports its own PID so memory belongs to Uvicorn, not the redirector.
            command = [sys.executable, str(Path(__file__).resolve()), "--serve", "app.main:app", "--app-dir", str(ROOT / "backend"),
                       "--host", "127.0.0.1", "--port", str(port), "--workers", "1", "--no-proxy-headers",
                       "--no-access-log", "--log-level", "warning"]
            with (work / "uvicorn.log").open("w", encoding="utf-8") as output:
                process = subprocess.Popen(command, cwd=ROOT, env=environment, stdout=output, stderr=subprocess.STDOUT,
                                           creationflags=subprocess.CREATE_NO_WINDOW if sys.platform == "win32" else 0)
                server_pid = None
                try:
                    with ExitStack() as stack:
                        clients = [stack.enter_context(httpx.Client(base_url=base, timeout=20, trust_env=False)) for _ in range(18)]
                        deadline = time.monotonic() + 20
                        while True:
                            if process.poll() is not None:
                                raise RuntimeError("Uvicorn exited: " + (work / "uvicorn.log").read_text(encoding="utf-8"))
                            try:
                                if clients[0].get("/api/v1/health").status_code == 200:
                                    break
                            except httpx.TransportError:
                                pass
                            if time.monotonic() >= deadline:
                                raise RuntimeError("Uvicorn startup exceeded 20 seconds")
                            time.sleep(0.05)
                        server_pid = int(pid_file.read_text(encoding="utf-8"))
                        for index, client in enumerate(clients):
                            actor = f"employee{index:02}" if index < 15 else f"manager{index-15}"
                            bootstrap = client.get("/api/v1/setup/status")
                            check(bootstrap, 200)
                            login = client.post("/api/v1/auth/login", json={"name": actor, "password": PASSWORD},
                                                headers={"X-CSRF-Token": bootstrap.headers["X-CSRF-Token"]})
                            check(login, 200)
                            client.headers["X-CSRF-Token"] = login.json()["csrfToken"]
                        memories.append(process_memory_mb(server_pid))
                        pool = stack.enter_context(ThreadPoolExecutor(max_workers=18))

                        def race(plan, readers):
                            barrier = Barrier(18 if readers else 15)
                            def worker(index):
                                client = clients[index]
                                key = uuid4().hex
                                body = {"version": 1, "date": plan["date"], "slot": "morning", "shopIds": plan["shops"]}
                                barrier.wait(timeout=10)
                                if index < 15:
                                    start = time.perf_counter_ns()
                                    response = client.post(f"/api/v1/grab-plans/{plan['id']}/claims", json=body, headers={"X-Request-Id": key})
                                    return index, response, (time.perf_counter_ns()-start)/1_000_000, key, body
                                reads = []
                                for path in (f"/api/v1/schedules?date={plan['date']}", "/api/v1/grab-plans"):
                                    start = time.perf_counter_ns()
                                    response = client.get(path)
                                    elapsed = (time.perf_counter_ns()-start)/1_000_000
                                    check(response, 200)
                                    reads.append(elapsed)
                                return reads
                            responses = list(pool.map(worker, range(18 if readers else 15)))
                            if readers:
                                for reader in responses[15:]:
                                    samples["manager_read"].extend(reader)
                            return responses[:15]

                        for index, plan in enumerate(plans[:10], 1):
                            results = race(plan, readers=True)
                            samples["last_seat"].extend(result[2] for result in results)
                            winners = [result for result in results if result[1].status_code == 200]
                            counts, units = db_state(db_path, plan)
                            oversell += int(counts["A"] > 1)
                            assert len(winners) == 1 and counts == {"A": 1}, f"Round {index}: winners={len(winners)}, seats={counts}"
                            assert len(units) == 1, f"Round {index}: charged units={units}"
                            for result in results:
                                if result not in winners:
                                    check(result[1], 409, "GRAB_CAPACITY_FULL")
                            completed_rounds += 1
                            rows.append(f"| 最后一席 {index} | 1 | 14 | A=1 |")
                            memories.append(process_memory_mb(server_pid))
                            print(f"Round {index:02}: success=1 capacity_conflicts=14 live_seats=1", flush=True)

                        plan = plans[10]
                        results = race(plan, readers=False)
                        samples["cross_shop"].extend(result[2] for result in results)
                        winners = [result for result in results if result[1].status_code == 200]
                        counts, units = db_state(db_path, plan)
                        oversell += int(counts["A"] > 5 or counts["B"] > 1)
                        assert len(winners) == 1 and counts == {"A": 1, "B": 1}, f"Cross-shop partial allocation: winners={len(winners)}, seats={counts}"
                        winner, response, _, key, body = winners[0]
                        assert response.json()["schedule"]["shopIds"] == ["A", "B"]
                        for result in results:
                            if result not in winners:
                                check(result[1], 409, "GRAB_CAPACITY_FULL")
                        assert len(units) == 1
                        rows.append("| 跨店原子抢班 | 1 | 14 | A=1, B=1 |")
                        print("Cross-shop: success=1 capacity_conflicts=14 A=1 B=1", flush=True)
                        for _ in range(5):
                            start = time.perf_counter_ns()
                            repeated = clients[winner].post(f"/api/v1/grab-plans/{plan['id']}/claims", json=body, headers={"X-Request-Id": key})
                            samples["retry"].append((time.perf_counter_ns()-start)/1_000_000)
                            check(repeated, 200)
                            assert repeated.json() == response.json(), "Replay changed original response"
                        start = time.perf_counter_ns()
                        changed = clients[winner].post(f"/api/v1/grab-plans/{plan['id']}/claims", json={**body, "shopIds": ["A"]}, headers={"X-Request-Id": key})
                        samples["retry"].append((time.perf_counter_ns()-start)/1_000_000)
                        check(changed, 409, "VERSION_CONFLICT")
                        overview = clients[winner].get("/api/v1/grab-plans")
                        check(overview, 200)
                        usage = next(item for item in overview.json()["items"] if item["id"] == plan["id"])["myUsedByRound"]
                        counts, units = db_state(db_path, plan)
                        extra_quota += max(0, sum(usage) - 1, len(units) - 1)
                        assert usage == [1, 0, 0] and len(units) == 1 and counts == {"A": 1, "B": 1}, (usage, counts, units)
                        with closing(connect_db(db_path)) as connection:
                            assert connection.execute("SELECT COUNT(*) FROM grab_events WHERE plan_id=? AND action='claim'", (plan["id"],)).fetchone()[0] == 1
                            assert connection.execute("SELECT COUNT(*) FROM idempotency_keys WHERE user_id=? AND request_id=?", (f"employee{winner:02}", key)).fetchone()[0] == 1
                        memories.append(process_memory_mb(server_pid))
                        print("Replay: 5 identical 200 responses; changed body=409 VERSION_CONFLICT; quota=1", flush=True)
                finally:
                    # A worker can publish its PID and then fail readiness; clean
                    # it up on the timeout path as well as after a successful run.
                    if server_pid is None and pid_file.exists():
                        server_pid = int(pid_file.read_text(encoding="utf-8"))
                    if server_pid is not None and server_pid != process.pid:
                        try:
                            os.kill(server_pid, signal.SIGTERM)
                        except ProcessLookupError:
                            pass
                    process.terminate()
                    try:
                        process.wait(timeout=10)
                    except subprocess.TimeoutExpired:
                        process.kill()
                        process.wait(timeout=10)
    except Exception as exc:
        failure = f"{type(exc).__name__}: {exc}"
    claims = samples["last_seat"] + samples["cross_shop"] + samples["retry"]
    combined = metrics(claims)
    passed = failure is None and oversell == 0 and extra_quota == 0 and combined.get("P95", math.inf) < 300
    memory_current = max((item[0] for item in memories), default=0)
    memory_peak = max((item[1] for item in memories), default=0)
    lines = ["# M2 真实 HTTP 并发压测报告", "", f"- 时间：{started}",
             f"- 环境：{platform.platform()}；Python {platform.python_version()}；SQLite {sqlite3.sqlite_version}",
             "- 服务：临时目录 SQLite WAL、单进程 Uvicorn --workers 1 --no-proxy-headers，127.0.0.1 随机空闲端口。",
             "- 数据：3 位店长、15 位 approved 员工、2 家在营门店；通过真实登录取得 Cookie/CSRF。",
             "- 计划作为压测夹具预先写入独立数据库，第一轮已开放；每轮使用不同日期及计划。",
             "- 耗时：客户端 Barrier 放行后至完整 HTTP 响应读取；计入网络、鉴权、排队、数据库事务和响应序列化；登录及预热不计入。",
             "- 百分位：nearest-rank；没有丢弃慢请求或重跑筛选样本。", "",
             f"- 完成最后一席轮数：{completed_rounds}/10（每轮 Barrier(18)：15 位员工 + 3 位店长各查询两个接口）。",
             "- 跨店场景：Barrier(15)，A 容量 5、B 容量 1；仅 1 人同时拿到 A/B，A 最终占位 1。",
             "- 幂等场景：同号同体重放 5 次完全相同的 200；同号改 shopIds 返回 409 VERSION_CONFLICT。",
             f"- 超售次数：{oversell}；多扣额度次数：{extra_quota}。",
             f"- Uvicorn 进程采样最大 Working Set/RSS：{memory_current:.2f} MB；系统记录峰值：{memory_peak:.2f} MB。", "",
             "| 请求组 | 样本数 | min ms | P50 ms | P95 ms | P99 ms | max ms |", "| --- | ---: | ---: | ---: | ---: | ---: | ---: |"]
    for label, values in [("最后一席", samples["last_seat"]), ("跨店抢班", samples["cross_shop"]), ("幂等重试/篡改", samples["retry"]), ("全部抢班请求", claims), ("店长并发查询", samples["manager_read"])]:
        stats = metrics(values)
        lines.append(f"| {label} | {len(values)} | " + " | ".join(f"{stats[key]:.2f}" if stats else "—" for key in ("min", "P50", "P95", "P99", "max")) + " |")
    lines.extend(["", "| 场景 | 成功人数 | GRAB_CAPACITY_FULL 人数 | 数据库有效占位 |", "| --- | ---: | ---: | --- |", *rows, "",
                  f"结果：{'PASS' if passed else 'FAIL'}；退出码 {'0' if passed else '1'}。",
                  "门槛：超售=0、多扣额度=0、所有业务断言通过、全部抢班请求 P95 < 300ms。",
                  "本报告为当前 Windows 开发机实测，不替代未来生产 ECS 的性能验收。"])
    if failure:
        lines.extend(["", "失败详情：", "```text", failure, "```"])
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(json.dumps({"result": "PASS" if passed else "FAIL", "claims": len(claims), "latency_ms": combined,
                      "oversell": oversell, "extra_quota": extra_quota, "rss_mb": memory_current,
                      "peak_rss_mb": memory_peak, "failure": failure, "report": str(REPORT)}, ensure_ascii=False), flush=True)
    return 0 if passed else 1


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--serve":
        Path(os.environ["M2_BENCH_PID_FILE"]).write_text(str(os.getpid()), encoding="utf-8")
        from uvicorn.main import main
        sys.argv.pop(1)
        main()
    else:
        raise SystemExit(run())
