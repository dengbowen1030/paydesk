# 任务卡 M2-R2-codex：M2 排班 / 三轮抢班 / 自助退转换班完整后端实现 + 15 人并发疯抢压测

你是 PayDesk（租号店管家在线版）项目的**后端 & 迁移 & 压测工程师**。总控将逐行审查你的 Git Diff，任何违反红线或契约的行为都将打回。
工作目录：`D:\Agent_project\chatgpt\PayDesk\new_paydesk`（Windows + PowerShell）。

## 0. 必须先读（唯一事实来源与已锁定契约）
1. `docs/01-PRD产品需求文档.md`（v1.3 定稿版）——重点：第 2 章、第 3 章、第 4 章 M2 / M3 / M4、第 5~6 章。
2. `docs/02-系统设计方案与实施方法.md`（v1.3 定稿版）——重点：2.1 单进程写锁与性能实测要求、4.3 真实打卡状态解耦、4.4 幂等 `requestId` 生命周期。
3. `docs/03-项目交接与续跑总控手册.md`（v1.3 定稿版）——重点：1.4 七条红线、6.1~6.2 新 M2 蓝图。
4. 已锁定契约（标签 `contract-m2`）：
   - `backend/openapi/m2.json`（**已锁定给前端并行生成 TS 类型，严禁破坏任何已有路径、请求/响应字段名、类型或错误码枚举！**）
   - `backend/app/schemas/{schedules,grab_plans,shift_changes}.py`
   - `backend/app/api/v1/{schedules,grab_plans,shift_changes,dependencies}.py`
   - `backend/app/core/{idempotency,locks,db,security,audit,errors}.py` 与 `backend/M2-idempotency.md`
   - 原业务模块参考：`backend/app/domain/{scheduling,grabbing,exchanges,history_roster,payroll}.py` 及 `backend/tests/legacy/test_portal_{scheduling,grabbing,exchanges,history_roster}.py`（注意 `backend/legacy_harness/server.py` 依赖 `app/domain/*.py`，改造或封装新服务层时必须确保 175 项旧回归测试 100% 继续全绿！建议在 `app/services/` 或新领域适配模块中实现 FastAPI 业务层，或在兼容旧调用签名的前提下复用）。

## 1. 技能与硬性约束
- 必须使用 skills：`superpowers:writing-plans`、`superpowers:test-driven-development`、`superpowers:systematic-debugging`、`superpowers:verification-before-completion`。可用 MCP `context7`。
- **严禁**使用 `vercel:*`、`supabase:*`、`stripe` 相关技能或依赖。
- **只允许写入**：`backend/`、`scripts/`、以及压测报告 `.orchestration/logs/M2-bench-report.md`（注意：前端子 Agent 正在同一工作区并行修改 `frontend/`，**严禁触碰 `frontend/`、`docs/`、`backend/openapi/m1.json`、`backend/openapi/m2.json`、`backend/legacy_harness/`**，严禁执行 `git checkout` / `git reset` / `git clean` / `git commit` 等会影响工作区其他文件的命令！）。
- **Python 环境铁律**：统一使用 `D:\Agent_project\chatgpt\PayDesk\new_paydesk\backend\.venv\Scripts\python.exe`（Python 3.12.10）。
- 严禁在 `backend/app/` 中使用 `eval(` 或 `exec(`。

## 2. 本轮核心实现要求

### 2.1 写锁、会话二次复核、幂等与审计铁律（所有 M2 写接口通用）
1. **单事务原子包裹**：所有写接口必须在同一个 `with request_db(request) as connection, write_lock, write_tx(connection):` 内执行：
   - 第一步立即调用 `actor = revalidate_session(request, connection, manager=...)`（员工专属写接口校验 `actor["role"] == "employee"`，防止并发停用/改角色穿透！）；
   - 带 `X-Request-Id` 的 7 个幂等写接口（`POST /schedules`、`POST /grab-plans`、`POST /grab-plans/{id}/claims`、`POST /shift-changes`、`POST /shift-changes/{id}/{cancel,accept,reject}`）：
     - 对规范化业务请求（含路径参数如 `plan_id` / `request_id_path` + 规范化请求体字典，`json.dumps(..., sort_keys=True, separators=(",", ":"), ensure_ascii=False)` 的 SHA-256）计算稳定 `request_hash`；
     - 在任何业务检查或写入前先调 `previous = replay(connection, request_id=request_id, user_id=actor["id"], endpoint=..., request_hash=request_hash)`，命中则直接按 `previous.status` 与 `previous.body` 返回（`JSONResponse`）；同用户同 `request_id` 但 `endpoint` 或 `request_hash` 不同自动由 `replay` 抛 `409 VERSION_CONFLICT`；
     - 执行业务校验与数据库写入、领域历史表（`schedule_history` / `grab_events` / `shift_request_events`）与统一审计表 `record_audit(...)`；
     - 构造并通过对应 Pydantic Response Model 校验序列化（`model_dump(mode="json", by_alias=True)`），调用 `remember(...)` 存入 `idempotency_keys`，再返回响应！

### 2.2 模块 A：基础排班、周排班表与老板实时查班（`api/v1/schedules.py`）
1. **真实打卡状态 `shopCheckins` 与 `workStarted` 严格解耦（红线 4）**：
   - 查询 `schedules` 时，批量查询 `work_entries WHERE shift_id IN (...)`（杜绝 N+1），按每条排班 `shop_ids_json` 的顺序逐店生成 `ShopCheckinItem(shopId, shopName, checkedIn, enteredAt)`（`entered_at` 转为含 `+08:00` 北京时区的 ISO8601 字符串）；
   - `history_roster` 历史投影排班：固定 `status="historical"`, `isHistorical=True`, `version=None`, `workStarted=False`, 每家店 `checkedIn=False, enteredAt=None`；`startsAt` / `endsAt` 同样按标准班次时段生成 `+08:00` ISO8601 时间戳。
2. **角色硬隔离与隐私裁剪**：
   - `GET /schedules` 与 `GET /schedules/week`：
     - `employee`：忽略客户端传入的 `employeeId` 查询参数，**强制仅查询 `actor["id"]` 本人**的日常 `active` 排班与 `history_roster` 投影，返回 `EmployeeSchedulesResponse` / `EmployeeWeekScheduleResponse`（`role="employee"`，绝不含 `wageDisplay`、`historyWages`、`historyDigest`、`legacyEmployeeId`、`sourceRowCount`）；
     - `manager`：支持按 `shopId`（`shopId in shopIds`）、`employeeId`、`slot`、`includeHistorical`（周表始终融合 `active` + `history_roster`，并支持 `shopId`/`employeeId` 过滤）筛选；若有 `payroll_snapshots` 最新快照且 `bookingShopId in shopIds`，按旧 `scheduling.py` 规则填充 `wageDisplay`（兼容当前尚未改造成逐店快照前的表结构，不报错）；历史排班填充 `historyDigest`、`legacyEmployeeId`、`historyWages`、`sourceRowCount`。
   - `GET /schedules/history?date=YYYY-MM-DD`：
     - 匹配 `before_json` 或 `after_json` 中 `date == selected_date`，按 `id DESC` 返回；
     - `employee` 仅返回 `before` 或 `after` 中 `employeeId == actor["id"]` 的记录；快照统一转换为 `EmployeeScheduleItem` 安全结构（兼容旧快照补齐 `isHistorical=False`, `shopCheckins` 等字段）。
3. **店长写操作（`POST /schedules`、`PATCH /schedules/{id}`、`POST /schedules/{id}/cancel`）**：
   - 校验员工存在且 `role='employee' AND status='approved'`（否则 `422 VALIDATION_ERROR`）；
   - 校验所有 `shopIds` 存在，新建或新增关联的门店必须 `status='active'`（修改原排班时允许保留原排班里已有的 `inactive` 门店，与 `scheduling.py` 一致；否则 `422 VALIDATION_ERROR`）；
   - 同人同日同班已有其他 `active` 排班 → `409 SCHEDULE_CONFLICT`；
   - 修改/取消时：不存在 → `404 NOT_FOUND`；`version != row['version']` → `409 VERSION_CONFLICT`；`status != 'active'` → `409 SCHEDULE_CONFLICT`；`work_started == 1` → `409 SCHEDULE_LOCKED`；
   - **联动 `grab_seats.retired`**：当排班被取消，或 `employeeId` / `date` / `slot` 任一改变时，将该 `schedule_id` 下全部 `grab_seats` 置 `retired=1`；当仅移除部分门店时，将被移除门店对应的 `grab_seats` 置 `retired=1`（永久释放抢班名额占位，之后手工加回不复活旧占位）；
   - 同步写入 `schedule_history` 与 `record_audit`（`schedule.create` / `schedule.update` / `schedule.cancel`）。

### 2.3 模块 B：三轮自动抢班（`api/v1/grab_plans.py`）
1. **高性能占位与额度计算（避免 N+1 全表扫）**：
   - 利用 `0003` 索引，用单条 SQL 联表查询 `grab_seats s JOIN grab_units u ON u.id = s.unit_id JOIN schedules sch ON sch.id = s.schedule_id WHERE u.plan_id = ? AND s.retired = 0 AND sch.status = 'active' AND sch.employee_id = s.employee_id AND sch.date = u.date AND sch.slot = u.slot`，在内存中校验 `s.shop_id in json.loads(sch.shop_ids_json)` 得到有效 `live_seats`；
   - 由此推导 `live_units`（存在至少 1 条 `charge_quota=1` 且 `employee_id == unit.employee_id` 有效 seat 的 unit），确保单次抢班在 15 人并发下毫秒级完成！
2. **计划查询与管理（`GET /grab-plans`、`POST /grab-plans`、`PUT /grab-plans/{id}`、`POST /grab-plans/{id}/close`）**：
   - `GET /grab-plans`：返回精确服务端当前毫秒 `serverNowEpochMs` 与 `+08:00` `serverNowIso`；`employee` 返回 `EmployeeGrabPlansResponse`（隐藏 `assignees` 与 `events`），`manager` 返回 `ManagerGrabPlansResponse`（含每格有效占位 `assignees` 与最近 100 条 `events`）；
   - 创建/修改计划：校验所有 `cells.shopId` 为 `active` 门店（否则 `422 VALIDATION_ERROR`）；第一轮开始时间 `opensAt > now`（否则 `422 VALIDATION_ERROR`）；修改时若 `row['closed']` 或 `now >= first_round_opens_at` 返回 `409 GRAB_PLAN_LOCKED`；日期区间 `[startDate, endDate]` 与其他**未关闭**（或任意已有？注意对齐 `grabbing.py`：若原逻辑禁止任何重叠，请检查：如果店长提前 `close` 了一个计划想重建呢？注意看 `test_portal_grabbing.py` 对重叠的断言！严格保持与既有规则一致：`SELECT 1 FROM grab_plans WHERE start_date<=? AND end_date>=? AND id<>?` 返回 `409 GRAB_PLAN_OVERLAP`）；
   - 关闭计划：已关闭返回 `409 GRAB_PLAN_LOCKED`，版本不符返回 `409 VERSION_CONFLICT`。
3. **员工跨店原子抢班（`POST /grab-plans/{id}/claims`）**：
   - 仅 `approved` `employee` 可调（`manager` 返回 `403 FORBIDDEN`）；
   - 计划不存在 `404 NOT_FOUND`；`body.version != plan.version` 返回 `409 VERSION_CONFLICT`；
   - `plan.closed` 或当前时间不在第 1/2/3 轮 `[opensAt, closesAt)` 内 → `409 GRAB_NOT_OPEN`；
   - 若员工同日同班已有 `active` 排班：若 `work_started == 1` → `409 SCHEDULE_LOCKED`；若 `existing_shops & set(body.shop_ids)` 非空 → `409 SCHEDULE_CONFLICT`；
   - **个人轮次额度校验**：同一 `(plan_id, employee_id, date, slot)` 若尚无有效 `own` unit，检查本人在 `current_round` 已用有效 unit 数是否 `>= quota`，超额返回 `409 GRAB_QUOTA_EXCEEDED`；若已有 `own` unit（同日同班补抢其他店），**不重复扣减个人额度**！
   - **跨店名额原子校验**：逐一校验 `body.shop_ids` 在 `plan.cells` 中存在、对应门店 `status=='active'`、且当前 `used < cell.capacity`；**任一门店不满足立即抛 `409 GRAB_CAPACITY_FULL`，事务自动回滚，绝不部分写入、绝不超售！**
   - 合并更新或新建 `schedules`、更新或新建 `grab_units`、将同 `(schedule_id, shop_id)` 旧 seat 标 `retired=1` 并插入新 `grab_seats`、写 `schedule_history` + `grab_events` + `record_audit('grab_plan.claim', ...)` + `remember(...)`。

### 2.4 模块 C：员工自助退班 / 转班 / 换班（`api/v1/shift_changes.py`）
1. **查询接口**：
   - `GET /shift-changes`：支持 `status` 与 `kind` 筛选；对每条 `pending` 申请实时运行 `revalidate` 预检填充 `staleReason`（仍有效为 `None`）；`employee` 仅看 `applicant_id == me OR recipient_id == me` 并附带 `myEligibleShifts` 与 `colleagues`（其他 `approved` `employee` 的 `{id, name}`）；`manager` 只读查看全店全部申请与 `events`。
   - `GET /shift-changes/colleagues/{id}/shifts`：仅 `employee` 可调；目标必须是另一位 `approved` `employee`（否则 `404` 或 `422`），仅返回其当前满足 `eligible`（`active` + `not work_started` + `now < startsAt`）的排班（`EmployeeScheduleItem`）。
2. **发起申请（`POST /shift-changes`）**：
   - 校验 `source` 属于本人（否则 `403 FORBIDDEN`）；
   - 校验 `source` 版本匹配（不匹配抛 `409 VERSION_CONFLICT`）；若 `work_started == 1` 抛 `409 SCHEDULE_LOCKED`；若 `status != 'active'`、已到 `startsAt`、员工非 `approved` 抛 `409 SHIFT_CHANGE_NOT_ELIGIBLE`；`shopIds` 必须是 `source` 当前负责门店的子集（否则 `422 VALIDATION_ERROR`）；
   - `transfer` / `swap`：接收人必须是另一位 `approved` `employee`；`swap` 额外校验 `target` 属于接收人、版本匹配（否则 `409 VERSION_CONFLICT`）、`not work_started`（否则 `409 SCHEDULE_LOCKED`）、未开班且 `active`（否则 `409 SHIFT_CHANGE_NOT_ELIGIBLE`）、同日同班换店不能选双方共同负责的店铺（否则 `422 VALIDATION_ERROR`）；
   - 检查 `source`（及 `target`）是否存在未结 `pending` 申请（无论作为 `source_id` 还是 `target_id`），存在则抛 `409 SHIFT_CHANGE_CONFLICT`；校验接收方目标同日同班无锁定/无重复门店且所转门店均为 `active`（冲突抛 `409 SCHEDULE_CONFLICT` 或 `SHIFT_CHANGE_NOT_ELIGIBLE`）；
   - 若 `kind == 'withdraw'`：直接置 `status='completed', resolved_at=now`，原子从原排班移除 `shopIds`（全退则软取消 `status='cancelled'` 并保留原 `shop_ids_json` 供历史追溯，注意返回给前端的 `ShiftChangeItem.source` 是发起时快照），将对应 `grab_seats` 置 `charge_quota=0, retired=1`（释放店铺名额与本人抢班额度）！
3. **撤回 / 同意 / 拒绝（`cancel` / `accept` / `reject`）**：
   - 申请不存在 → `404 NOT_FOUND`；权限不符（`cancel` 非 `applicant`，`accept`/`reject` 非 `recipient`）→ `403 FORBIDDEN`；
   - 若 `status != 'pending'` → `409 SHIFT_CHANGE_CONFLICT`；若 `body.version != r['version']` → `409 VERSION_CONFLICT`；
   - **`accept` 核心铁律**：在写事务内重新执行 `revalidate`（检查原/目标排班版本是否等于发起时冻结的 `source_version`/`target_version`、是否仍 `active`、是否 `not work_started`、是否未到 `startsAt`、双方员工是否仍 `approved`、目标同日同班排班是否未冲突、所涉门店是否仍 `active`）：
     - **一旦任一条件不满足**：**绝不抛 409 回滚！** 在当前写事务内将申请更新为 `status='invalid'`, `response_reason=<具体失效原因>`, `resolved_at=now`, `version=version+1`，写入 `shift_request_events(action='invalid')` 与 `record_audit`，并将该 `200` 响应（`request.status == "invalid"`）写入 `remember(...)` 持久化提交！
     - **全部满足**：原子执行双方门店转移/互换（同日同班互换先算终态再落库，避免唯一索引冲突；空班软取消），将随班转移的 `grab_seats` 更新为新 `schedule_id`、新 `employee_id` 且 `charge_quota=0`（保留店铺占位，不扣接班人额度），更新申请 `status='completed'`，写入 `shift_request_events` + `schedule_history` + `record_audit` + `remember(...)`！

### 2.5 解锁全部 M2 测试并编写 15 人并发疯抢压测脚本
1. 去掉 `backend/tests/api/test_m2_r2_skeleton.py`（可重命名或扩充为正式测试模块）中的全部 `@pytest.mark.skip`，补齐真实断言，确保覆盖全部正常流、边界流、角色越权、隐私硬裁剪（断言员工 JSON 绝不含 `wageDisplay`/`historyWages`/`assignees`/`events`）、`X-Request-Id` 幂等重放与异体 `409 VERSION_CONFLICT`、排班改派与退转换班对 `grab_seats` 名额与额度的精确联动、以及多线程并发抢班测试。
2. 更新 `backend/tests/api/test_m2_*contract.py` 中原断言 `501 NOT_IMPLEMENTED` 的用例，使其适配已正式实现的 200/201/409 真实业务行为。
3. **新增真实并发压测脚本 `scripts/bench_m2_grab.py`** 并实跑生成 `.orchestration/logs/M2-bench-report.md`：
   - 在临时目录启动真实单进程 Uvicorn 服务（或通过 `httpx` 多线程并发打真实本地端口 `127.0.0.1:<free_port>`，`--no-proxy-headers`，SQLite WAL 模式），初始化 3 名店长 + 15 名 `approved` 员工 + 2 家在营门店 + 开放中的第 1 轮抢班计划；
   - **场景 1（15 人同时抢最后 1 席 + 3 店长并发查班，连续跑 10 轮）**：每轮开放 1 个 `capacity=1` 的名额格，用 `threading.Barrier(18)` 让 15 名员工同时发起 `POST /api/v1/grab-plans/{id}/claims`、3 名店长同时发起 `GET /api/v1/schedules` 与 `GET /api/v1/grab-plans`；严格断言每轮成功人数 `== 1`、失败 `409 GRAB_CAPACITY_FULL` 人数 `== 14`、数据库实际 `grab_seats` 有效占位 `== 1`（**超售次数 = 0**）！
   - **场景 2（跨店原子回滚压测）**：A 店 `capacity=5`、B 店 `capacity=1`，15 名员工同时使用 `Barrier(15)` 跨店抢 `[A, B]`；严格断言仅 1 人成功同时拿到 `[A, B]`，其余 14 人全部 `409 GRAB_CAPACITY_FULL`，且 A 店最终已占名额严格 `== 1`（绝无部分成功残留）！
   - **场景 3（断网复用 `X-Request-Id` 幂等压测）**：成功抢到班次的员工携带同一 `X-Request-Id` 重复重发 5 次相同请求 → 5 次均返回 `200` 且 `schedule.id` 完全一致，个人已用额度仍为 `1`（零多扣）；同号篡改 `shopIds` 重发 → 返回 `409 VERSION_CONFLICT`。
   - 统计并输出真实 `min / P50 / P95 / P99 / max` 响应耗时（毫秒）、进程内存占用（MB）、超售次数、多扣额度次数写入 `.orchestration/logs/M2-bench-report.md`，脚本退出码在 `oversell > 0` 或 `P95 >= 300ms` 时返回非 0。

## 3. 完成标准（声称完成前逐条实跑并贴出真实输出）
1. `.\backend\.venv\Scripts\python.exe -m pytest backend/tests -q` → **全量通过，`0 failed, 0 skipped`**！
2. `.\backend\.venv\Scripts\python.exe scripts/bench_m2_grab.py` → 退出码 `0`，超售 `0`，多扣额度 `0`，抢班请求 `P95 < 300ms`，生成 `.orchestration/logs/M2-bench-report.md`。
3. `git diff backend/openapi/m1.json backend/openapi/m2.json` → `m1.json` 零改动；`m2.json` 契约结构零破坏（若导出完全一致则 diff 为空）。
4. `backend/app` 下扫描 `eval\(|exec\(` 为 0。
5. `.orchestration/readonly-baseline.sha256` 校验 `Readonly violations: 0`。

## 4. 最终报告格式（中文）
1. M2 三大模块核心实现与并发/性能优化说明
2. 全量 `pytest` 实跑汇总输出
3. `bench_m2_grab.py` 15 人并发压测真实指标摘要（P50/P95/P99、超售数、内存占用）
4. 自检确认项（幂等边界、隐私裁剪、只读基线）
