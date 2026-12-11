# 任务卡 M2-R1-codex：M2 数据库迁移 + 排班/三轮抢班/退转换班 REST 契约与测试骨架

你是 PayDesk（租号店管家在线版）项目的**后端 & 迁移 & 压测工程师**。总控将逐行审查你的 Git Diff，违反任一红线将直接打回。
工作目录：`D:\Agent_project\chatgpt\PayDesk\new_paydesk`（Windows + PowerShell）。

## 0. 必须先读（唯一事实来源）
1. `docs/01-PRD产品需求文档.md`（v1.3 定稿版）——重点：第 2 章权限矩阵、第 3 章三段式路由与老板手机实时查班、第 4 章 M2 / M3 / M4、第 5 章核心铁律。
2. `docs/02-系统设计方案与实施方法.md`（v1.3 定稿版）——重点：2.1 单进程写锁与压测指标、3.3 SQLite 参数、4.3 真实上班状态与排班锁定解耦、4.4 幂等 `requestId` 生命周期。
3. `docs/03-项目交接与续跑总控手册.md`（v1.3 定稿版）——重点：1.4 七条不可违背红线、4.1 后端已就绪基础设施、6.1~6.2 新 M2 五轮执行蓝图。
4. 仓库内已有代码：
   - `backend/app/main.py`、`backend/app/core/errors.py`、`backend/app/core/idempotency.py`、`backend/M2-idempotency.md`
   - `backend/app/api/v1/`、`backend/app/schemas/`、`backend/migrations/0001_legacy_baseline.sql`、`backend/migrations/0002_m1_roles_auth.sql`
   - 原 `portal/` 承接模块：`backend/app/domain/scheduling.py`、`grabbing.py`、`exchanges.py`、`history_roster.py` 及 `backend/tests/legacy/test_portal_{scheduling,grabbing,exchanges,history_roster}.py`。
5. **只读红线目录（严禁任何修改/写入临时文件）**：
   - `D:\Agent_project\chatgpt\PayDesk\本地工资计算器`
   - `d:\xwechat_files\wxid_jarzw1rf98f322_12b3\msg\file\2026-11\租号店管家_备份_2026-11-30.json`

## 1. 技能与硬性约束
- 必须使用 skills：`superpowers:writing-plans`、`superpowers:test-driven-development`、`superpowers:verification-before-completion`（遇到问题用 `superpowers:systematic-debugging`）。可用 MCP `context7`。
- **严禁**使用任何 `vercel:*`、`supabase:*`、`stripe` 相关技能或依赖。
- **只允许写入**：`backend/`、`scripts/`。严禁修改 `frontend/`、`docs/`、`.orchestration/`、`backend/legacy_harness/`、`backend/openapi/m1.json`（保留 M1 历史契约快照不动，新增导出 `backend/openapi/m2.json`）。
- **严禁执行 `git commit` 或 `git tag`**（总控审查通过后统一提交并打 `contract-m2` 标签）。
- **Python 环境铁律**：必须统一使用 `D:\Agent_project\chatgpt\PayDesk\new_paydesk\backend\.venv\Scripts\python.exe`（Python 3.12.10），严禁用系统默认 `python`（3.13）。
- 严禁在 `backend/app/` 中出现 `eval(` 或 `exec(`。
- 金额一律整数「分」（`*_cents`），比例一律整数「基点」（`*_bp`），JSON 字段统一 `camelCase`（继承 `ContractModel`），数据库字段统一 `snake_case`。
- **既有 M1 全量 427 个测试必须继续 100% 通过，零回退！**

## 2. 本轮交付内容（Round 1 = SQL 迁移 + Pydantic v2 契约 + 501 占位路由 + OpenAPI 导出 + R2 测试骨架）

### 2.1 数据库迁移：`backend/migrations/0003_m2_scheduling_grab_exchange.sql`
在不破坏 `0001` + `0002` 既有表结构与外键完整性的前提下，补齐 M2 高频查询、周排班融合、老板手机多维查班、15 人并发抢班防超售所需的索引与数据一致性保障（每条语句必须以分号结尾，兼容 `app/core/migrate.py`）：
1. `schedules`：补充按日期/班次/状态的复合索引（如 `schedules_date_slot_status ON schedules(date, slot, status)`）及按员工/日期索引，加速周视图与按日实时筛选。
2. `schedule_history`：补充 `(schedule_id, id DESC)` 与 `(created_at DESC, id DESC)` 索引。
3. `work_entries`：补充 `(shop_id, id DESC)` 索引（配合已有 `UNIQUE(shift_id, shop_id)` 支撑按班次联表读取真实打卡状态，以及后续 M3 最近 4 人窗口查询）。
4. `grab_plans`：补充 `(start_date DESC, end_date DESC)` 索引。
5. `grab_units`：补充 `(plan_id, round_number, employee_id)` 与 `(schedule_id)` 索引。
6. `grab_seats`：补充 `(unit_id, retired)` 与 `(schedule_id, shop_id, retired)` 索引（消除 15 人并发抢班时 `live_seats` 逐行无索引扫描瓶颈）。
7. `grab_events`：补充 `(plan_id, id DESC)` 索引。
8. `shift_requests`：补充 `(status, source_id)`、`(status, target_id)`、`(applicant_id, created_at DESC)`、`(recipient_id, created_at DESC)`、`(created_at DESC, id DESC)` 索引。
9. `shift_request_events`：补充 `(request_id, id ASC)` 索引。
10. 在 `backend/tests/api/test_migrations.py` 中新增真实通过的迁移测试：验证 `0001 -> 0002 -> 0003` 空库与含数据升级成功、幂等重跑返回 `[]`、`PRAGMA foreign_key_check` 零违规、核心索引均已就位。

### 2.2 错误码扩展（`backend/app/core/errors.py`）
注意前端 `src/api/client.ts` 的约定：当收到 `VERSION_CONFLICT` 时前端会强制覆盖提示语为“数据已被其他人更新，已为您刷新最新数据”并触发全局缓存失效。因此：
- **乐观锁版本不匹配 / 同一 `X-Request-Id` 请求内容不一致**：继续使用 `VERSION_CONFLICT`（409）；
- **M2 明确的业务冲突（409）**：在 `ErrorCode` 与 `ERROR_STATUS` 中新增清晰稳定的业务错误码（全部映射 HTTP 409），以便前端直接展示后端精确的中文原因：
  - `SCHEDULE_CONFLICT`（409：同人同日同班已有排班、已负责所选店铺等排班冲突）
  - `SCHEDULE_LOCKED`（409：`work_started=1` 已产生打卡/凭证/业务锁定，禁止直接改派、取消、抢班改店或退换班）
  - `GRAB_PLAN_OVERLAP`（409：该日期范围已存在抢班计划）
  - `GRAB_PLAN_LOCKED`（409：抢班计划已开抢或已关闭，禁止编辑）
  - `GRAB_NOT_OPEN`（409：计划已关闭或当前不在任一轮开放时段内）
  - `GRAB_QUOTA_EXCEEDED`（409：本人本轮抢班额度已用完）
  - `GRAB_CAPACITY_FULL`（409：所选店铺班次未开放、店铺已停用或剩余名额已满）
  - `SHIFT_CHANGE_CONFLICT`（409：本班或对方班次已有待确认 `pending` 申请，或申请已被处理）
  - `SHIFT_CHANGE_NOT_ELIGIBLE`（409：班次已取消、已到开班时间、相关员工/店铺不可用等不满足退换班条件）

### 2.3 幂等请求头契约依赖（`backend/app/api/v1/dependencies.py`）
前端 `src/api/client.ts` 与 `useSubmitIntent.ts` 已固定通过 HTTP 请求头 **`X-Request-Id`** 传递逻辑提交幂等键（UUID 或 `req-...`，长度 16~128）。
请在 `dependencies.py` 中新增公共 Header 契约依赖 `request_id_contract`：
- `Header(alias="X-Request-Id", min_length=16, max_length=128, pattern=r"^[\x21-\x7E]+$", ...)`
- 所有接入 `app.core.idempotency`（`replay` / `remember`）的 M2 写接口统一通过该 Header 接收 `request_id`（不再把 `requestId` 冗余塞进 JSON Body，保持与前端 `apiRequest(..., { requestId })` 100% 对齐！）。

### 2.4 M2 三大模块 REST API 契约与 501 占位路由
更新 `app/main.py` 标题/描述至 M2（保持 `/api/v1/openapi.json` 不变），在 `app/schemas/` 与 `app/api/v1/` 下新增以下模块并挂载进 `app/api/v1/__init__.py`（本轮路由函数先校验会话/角色/CSRF/`X-Request-Id`/路径与查询参数后统一抛 `AppError("NOT_IMPLEMENTED", 501, "M2-R2 实现")`）：

#### 模块 A：基础排班、周排班表与老板实时查班（`schemas/schedules.py` + `api/v1/schedules.py`）
1. **核心红线 4（真实打卡状态解耦）**：
   - 每条排班对象必须同时包含：
     - `workStarted: bool`（明确字段描述：排班防改派/防取消锁定标志，可由打卡、上传凭证或代录业务触发，**严禁前端将其当作“已打卡上班”展示**）；
     - `shopCheckins: list[ShopCheckinItem]`（直接来自 `work_entries` 表，按 `shopIds` 顺序逐店返回 `{shopId, shopName, checkedIn: bool, enteredAt: str | None}`，其中 `enteredAt` 为 ISO8601 时间戳；历史排班固定 `checkedIn=False, enteredAt=None`）。
2. **核心红线 1 & 隐私硬裁剪（按角色返回不同 Schema 联合类型，与 `/shops` 一致）**：
   - `EmployeeScheduleItem`：`id, date, slot, employeeId, employeeName, shopIds, shopNames, status ('active'|'cancelled'|'historical'), isHistorical: bool, version: int | None, workStarted: bool, shopCheckins: list[ShopCheckinItem], startsAt: str, endsAt: str`（**严禁包含任何工资或历史内部摘要字段**）。
   - `ManagerScheduleItem`（继承扩展员工字段）：额外包含可选 `wageDisplay: ShiftWageDisplay | None`（`{bookingShopId, amountCents, stale}`）、`historyDigest: str | None`、`legacyEmployeeId: str | None`、`historyWages: dict[str, int | None] | None`、`sourceRowCount: int | None`。
3. **接口清单**：
   - `GET /api/v1/schedules`（登录 `approved` 可调）：
     - 查询参数：`date: str | None = None`、`startDate: str | None = None`、`endDate: str | None = None`（跨度 ≤ 62 天；未传时默认北京时间当日）、`shopId: str | None = None`、`employeeId: str | None = None`（仅 `manager` 生效，`employee` 后端强制只查本人）、`slot: ShiftKey | None = None`、`includeHistorical: bool = True`。
     - 响应：`EmployeeSchedulesResponse | ManagerSchedulesResponse`（含 `role: Literal["employee"] | Literal["manager"]` 判别字段以便前端 TS 窄化类型 + `startDate` + `endDate` + `items`）。
   - `GET /api/v1/schedules/week`（登录 `approved` 可调）：
     - 查询参数：`date: str | None = None`（自动对齐所在周的周一 `startDate` 至周日 `endDate`，默认北京时间今日）、`shopId: str | None = None`、`employeeId: str | None = None`（仅 `manager` 生效）。
     - 响应：`EmployeeWeekScheduleResponse | ManagerWeekScheduleResponse`（含 `role` 判别字段、`startDate`、`endDate`、`items`，融合日常 `active` 排班与 `history_roster` 历史投影排班）。
   - `GET /api/v1/schedules/history`（登录 `approved` 可调）：
     - 查询参数：`date: str`（必填 `YYYY-MM-DD`，匹配 `before` 或 `after` 日期；`employee` 仅返回涉及本人的变更记录且裁剪敏感字段）。
     - 响应：`ScheduleHistoryResponse`（`items: list[ScheduleHistoryItem]`）。
   - `POST /api/v1/schedules`（仅 `manager`，`201`，需 `X-CSRF-Token` + `X-Request-Id`）：
     - 请求：`CreateScheduleRequest {date, slot, employeeId, shopIds (1..100 不重复), reason (1..500 字，默认或必填清晰约定)}`
     - 响应：`ManagerScheduleResponse {schedule: ManagerScheduleItem}`
   - `PATCH /api/v1/schedules/{id}`（仅 `manager`，需 `X-CSRF-Token`）：
     - 请求：`UpdateScheduleRequest {date, slot, employeeId, shopIds, version, reason (1..500 字)}`
     - 响应：`ManagerScheduleResponse {schedule: ManagerScheduleItem}`
   - `POST /api/v1/schedules/{id}/cancel`（仅 `manager`，需 `X-CSRF-Token`）：
     - 请求：`CancelScheduleRequest {version, reason (1..500 字)}`
     - 响应：`ManagerScheduleResponse {schedule: ManagerScheduleItem}`

#### 模块 B：三轮自动抢班（`schemas/grab_plans.py` + `api/v1/grab_plans.py`）
1. **隐私硬裁剪**：
   - `employee` 访问抢班总览时，每个 `cell` 仅返回 `{date, slot, shopId, shopName, capacity, used, remaining, mine, shopActive}`，计划仅返回本人各轮已用额度 `myUsedByRound: list[int]`（长度 3），**绝不返回他人抢班名单与 `events` 历史**！
   - `manager` 访问时，可额外看到每个 `cell` 的 `assignees: list[GrabCellAssignee]`（`{employeeId, employeeName, roundNumber}`）及计划 `events: list[GrabEventItem]`。
2. **接口清单**：
   - `GET /api/v1/grab-plans`（登录 `approved` 可调）：
     - 响应：`EmployeeGrabPlansResponse | ManagerGrabPlansResponse`（含 `role` 判别字段、`serverNowEpochMs: int`、`serverNowIso: str`、`items: list[...]`）。
   - `POST /api/v1/grab-plans`（仅 `manager`，`201`，需 `X-CSRF-Token` + `X-Request-Id`）：
     - 请求：`SaveGrabPlanRequest {name (1..80 字), startDate, endDate, rounds (严格 3 轮：{opens: 'YYYY-MM-DDTHH:MM', closes: 'YYYY-MM-DDTHH:MM', quota: 0..1000}), cells (1..2000 项：{date, slot, shopId, capacity: 0..1000}), reason (1..500 字)}`
     - 响应：`ManagerGrabPlanResponse {plan: ManagerGrabPlanItem}`
   - `PUT /api/v1/grab-plans/{id}`（仅 `manager`，开抢前且未关闭可改，需 `X-CSRF-Token`）：
     - 请求：`UpdateGrabPlanRequest`（同上 + `version: Version`）
     - 响应：`ManagerGrabPlanResponse {plan: ManagerGrabPlanItem}`
   - `POST /api/v1/grab-plans/{id}/close`（仅 `manager`，提前关闭，需 `X-CSRF-Token`）：
     - 请求：`CloseGrabPlanRequest {version: Version, reason (1..500 字)}`
     - 响应：`ManagerGrabPlanResponse {plan: ManagerGrabPlanItem}`
   - `POST /api/v1/grab-plans/{id}/claims`（**仅 `employee`**，手机端抢班核心，需 `X-CSRF-Token` + **必填 `X-Request-Id`** 接入 `idempotency`）：
     - 请求：`ClaimGrabShiftRequest {version: Version, date: str, slot: ShiftKey, shopIds: list[Identifier] (1..100 不重复)}`
     - 响应：`ClaimGrabShiftResponse {schedule: EmployeeScheduleItem, roundNumber: Literal[1, 2, 3]}`

#### 模块 C：员工自助退班 / 转班 / 换班（`schemas/shift_changes.py` + `api/v1/shift_changes.py`）
1. **角色边界（PRD M4）**：
   - 退/转/换班的发起、撤回、同意、拒绝**仅允许 `employee`** 执行（`manager` 调用写接口一律 `403 FORBIDDEN`）；
   - `manager` 调用 `GET /api/v1/shift-changes` 只读查看全店全部申请与流转事件。
2. **接口清单**：
   - `GET /api/v1/shift-changes`（登录 `approved` 可调）：
     - 查询参数：可选 `status: ShiftChangeStatus | None = None`（`pending|completed|rejected|cancelled|invalid`）、`kind: ShiftChangeKind | None = None`（`withdraw|transfer|swap`）。
     - 响应：`EmployeeShiftChangesResponse | ManagerShiftChangesResponse`（含 `role` 判别字段、`serverNowEpochMs: int`、`items: list[ShiftChangeItem]`；其中 `EmployeeShiftChangesResponse` 额外返回 `myEligibleShifts: list[EmployeeScheduleItem]` 与 `colleagues: list[ColleagueSummary]` `{id, name}`，`ManagerShiftChangesResponse` 不需要这两个操作辅助列表）。
     - 每个 `ShiftChangeItem` 包含：`id, kind, applicantId, applicantName, recipientId, recipientName, source, target, shopIds, targetShopIds, status, reason, responseReason, staleReason: str | None, version, createdAt, resolvedAt, events: list[ShiftChangeEventItem]`。
   - `GET /api/v1/shift-changes/colleagues/{id}/shifts`（**仅 `employee`**，换班时查询指定同事当前可换的有效班次）：
     - 响应：`ColleagueEligibleShiftsResponse {items: list[EmployeeScheduleItem]}`
   - `POST /api/v1/shift-changes`（**仅 `employee`**，`201`，需 `X-CSRF-Token` + **必填 `X-Request-Id`**）：
     - 请求：`CreateShiftChangeRequest {kind: 'withdraw'|'transfer'|'swap', sourceId, sourceVersion, shopIds, recipientId?, targetId?, targetVersion?, targetShopIds?, reason (1..500 字)}`
     - 响应：`ShiftChangeMutationResponse {request: ShiftChangeItem}`
   - `POST /api/v1/shift-changes/{id}/cancel`（**仅 `employee`**，发起人撤回 `pending` 申请，需 `X-CSRF-Token` + **必填 `X-Request-Id`**）：
     - 请求：`RespondShiftChangeRequest {version: Version, reason (1..500 字)}`
     - 响应：`ShiftChangeMutationResponse {request: ShiftChangeItem}`
   - `POST /api/v1/shift-changes/{id}/accept`（**仅 `employee`**，接收方同意转/换班，需 `X-CSRF-Token` + **必填 `X-Request-Id`**）：
     - 请求：`RespondShiftChangeRequest {version: Version, reason (1..500 字)}`
     - 响应：`ShiftChangeMutationResponse {request: ShiftChangeItem}`（注意契约文档写明：若确认时复核发现原/目标班次版本已变、已开班或不可用，不抛 409 回滚，而是在事务内将申请置为 `status='invalid'` 并持久化后返回 200 及最新 `request`！）
   - `POST /api/v1/shift-changes/{id}/reject`（**仅 `employee`**，接收方拒绝转/换班，需 `X-CSRF-Token` + **必填 `X-Request-Id`**）：
     - 请求：`RespondShiftChangeRequest {version: Version, reason (1..500 字)}`
     - 响应：`ShiftChangeMutationResponse {request: ShiftChangeItem}`

### 2.5 OpenAPI 导出与测试骨架
1. 更新 `scripts/export_openapi.py`：支持默认导出 `backend/openapi/m2.json`（保留 `backend/openapi/m1.json` 原文件不改动！可通过命令行参数如 `--milestone m2` 或默认导出 `m2.json`）。
2. 更新 `backend/tests/api/test_openapi.py`（或拆分为 M1+M2 契约断言）：验证 M1 + M2 全部路径齐全、所有写接口要求 `X-CSRF-Token`、所有 M2 幂等写接口要求 `X-Request-Id`、全量 Schema 不含 `email`、`Role` 枚举仅 `manager|employee`、M2 新端点当前鉴权通过后返回 501 `NOT_IMPLEMENTED`（且未鉴权返回 401、缺 CSRF 返回 403、角色越权如店长调抢班/员工调建抢班计划返回 403 `FORBIDDEN`）。
3. 新增 `backend/tests/api/test_m2_r2_skeleton.py`：使用 `@pytest.mark.skip(reason="M2-R2")` 编写覆盖 M2 全部核心场景的测试骨架（至少 20 个测试函数，含：排班增改取消与 `grab_seats.retired` 联动、`work_entries` 真实打卡状态 `shopCheckins` 与 `workStarted` 解耦、周表融合历史排班及员工端工资硬裁剪、三轮抢班额度/跨店单次扣额/任一店满整笔回滚/他人记录隐藏、`X-Request-Id` 同号重放与异体 `409 VERSION_CONFLICT`、退班返还名额与额度、转/换班原子确认与过期自动置 `invalid`、店长对退转换班写接口 `403 FORBIDDEN`、15 人并发抢最后 1 席 0 超售）。

## 3. 完成标准（声称完成前必须逐条实跑并在报告中贴出真实输出）
1. `.\backend\.venv\Scripts\python.exe -m pytest backend/tests -q` → 既有 427 用例 + 新增迁移/M2契约测试全部 `passed`，仅 `test_m2_r2_skeleton.py` 为 `skipped`，`0 failed`！
2. `.\backend\.venv\Scripts\python.exe scripts/export_openapi.py` 成功生成 `backend/openapi/m2.json`，且 `backend/openapi/m1.json` 未被改动（`git diff backend/openapi/m1.json` 为空）。
3. 在 `backend/app` 下扫描 `eval\(|exec\(` 结果为 0。
4. 只读保护目录 SHA-256 基线校验通过（`Readonly violations: 0`）。
5. `git status --short` 确认仅修改/新增了 `backend/` 与 `scripts/` 下的文件。

## 4. 最终报告格式（中文）
1. 迁移 `0003` 设计说明与索引清单
2. 新增 Schema / 错误码 / 路由端点汇总表
3. 5 条完成标准的实跑输出摘要
4. 给 Round 2 前后端并行实现的衔接注意事项
