# 任务卡 M2-R4-codex：清零 M2-R3 审查发现项（P1-01 员工会话裁剪 `rateBp` + 3 项后端加固）并全量回归

你是 PayDesk 项目的**后端 & 迁移 & 压测工程师**。本轮为 **Milestone 2 · Round 4（缺陷清零回归轮）**。
请先完整阅读审查报告 `D:\Agent_project\chatgpt\PayDesk\new_paydesk\.orchestration\reviews\M2-R3.md`，定点清零后端全部 4 个待办项并复跑全套测试与并发压测。

## 1. 硬性约束
- 必须使用 skills：`superpowers:test-driven-development`、`superpowers:verification-before-completion`。
- **只允许写入**：`backend/`、`scripts/`、`.orchestration/logs/M2-bench-report.md`（需要更新 `backend/openapi/m2.json` 以反映 `SessionUserPublic`，但**严禁修改 `backend/openapi/m1.json`、`frontend/`、`docs/`、`backend/legacy_harness/`**，严禁执行 `git commit`）。
- Python 环境统一使用：`D:\Agent_project\chatgpt\PayDesk\new_paydesk\backend\.venv\Scripts\python.exe`。

## 2. 本轮 4 项定点修复清单

### 修复 1（P1-01 必改）：认证会话接口彻底剔除 `rateBp` 字段
- **要求**：PRD 2.3 节规定员工端不得暴露提成比例（`rateBp`）。
- **实现**：
  1. 在 `backend/app/schemas/users.py`（或 `schemas/auth.py`）中定义不含 `rate_bp` 字段的 `SessionUserPublic`（包含 `id, name, role, status, version, created_at`）；保留 `UserPublic`（继承或扩展包含 `rate_bp: RateBp | None`）专供店长 `/api/v1/users*` 接口使用！
  2. 在 `backend/app/schemas/auth.py` 中，将 `AuthResponse.user` 与 `RegisterResponse.user` 的类型改为 `SessionUserPublic`。
  3. 在 `backend/app/core/security.py` 新增 `session_user_public(row)`（不含 `rateBp`），在 `backend/app/api/v1/auth.py` 的 `/setup/manager`、`/auth/register`、`/auth/login`、`/auth/me`、`/auth/password` 返回响应时使用 `session_user_public(user)`（注：`record_audit` 写内部审计日志仍可用 `user_public` 或不含敏感凭据的结构）。
  4. 运行 `.\backend\.venv\Scripts\python.exe scripts/export_openapi.py` 更新 `backend/openapi/m2.json`（确认 `m1.json` 未变动！）。
  5. 更新受影响的既有测试，并新增专项回归断言：店长为某员工设置 `rateBp = 7000` 后，该员工调用 `/api/v1/auth/login`、`/api/v1/auth/me`、`/api/v1/auth/password` 返回的 `user` JSON 中**不存在 `"rateBp"` 键**，而店长调用 `GET /api/v1/users` 仍可正常读取 `rateBp == 7000`。

### 修复 2（P2-01）：补齐 `shift_changes` 审计日志客户端 IP
- 在 `backend/app/api/v1/shift_changes.py` 的 `create_shift_change` 与 `_respond` 中传入 `ip=client_ip(request)` 至 `service.create` / `service.respond` / `service.apply_moves`，确保写入 `audit_logs` 的所有 `shift_change.*` 与联动 `schedule.*` 记录均携带真实 `ip`（补充单测断言 `audit_logs.ip` 非空）。

### 修复 3（P2-02）：`/api/v1/*` JSON 请求解析前流式体积限制（`1 MiB`）
- 在 `backend/app/main.py` 中增加请求体大小保护中间件（针对非 `multipart/form-data` 请求，限制最大请求体字节数为 `1_048_576` 即 1 MiB；同时检查 `Content-Length` 头与流式 `receive` 分块累计字节数，在 FastAPI/Pydantic 解析 JSON 之前超限即中断读取并返回统一错误信封，如 `422 VALIDATION_ERROR` 或扩展规范状态码，注意若不新增未约定 HTTP 状态码可使用 `AppError("VALIDATION_ERROR", 422, "请求体超出允许大小上限")` 以保持 `ERROR_RESPONSES` 契约完全兼容！）。
- 新增单元测试验证：发送超过 1 MiB 的大体积 JSON（含无 `Content-Length` 或分块场景）在进入业务/鉴权前被安全拦截并返回统一错误结构，正常请求不受影响。

### 修复 4（P2-03）：`shift_changes.eligible_items` 过滤已被 `pending` 申请占用的排班
- 在 `backend/app/services/shift_changes.py` 的 `eligible_items(connection, employee_id, now)` 中，过滤掉已存在于 `shift_requests WHERE status='pending'`（作为 `source_id` 或 `target_id`）的排班，使 `GET /shift-changes` 的 `myEligibleShifts` 与 `GET /shift-changes/colleagues/{id}/shifts` 只返回真正可发起新申请的排班；同步核对并补充对应单测。

## 3. 完成标准（逐条实跑并贴出输出）
1. `.\backend\.venv\Scripts\python.exe scripts/export_openapi.py` 成功更新 `backend/openapi/m2.json`，且 `git diff backend/openapi/m1.json` 为空。
2. `.\backend\.venv\Scripts\python.exe -m pytest backend/tests -q` → **全量通过（`0 failed, 0 skipped`）**！
3. `.\backend\.venv\Scripts\python.exe scripts/bench_m2_grab.py` → 退出码 `0`，`PASS`，超售 `0`，`P95 < 300ms`。
4. 只读保护目录 SHA-256 校验 `Readonly violations: 0`。
