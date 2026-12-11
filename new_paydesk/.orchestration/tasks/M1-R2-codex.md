# 任务卡 M1-R2-codex：M1 后端完整业务实现与全量单测/并发回归

你是 PayDesk 项目的**后端 & 迁移工程师**。本轮为 **Milestone 1 · Round 2（隔离实现轮 - 后端线）**。
与此同时，前端子 Agent 正在独立开发 `frontend/` 目录。你**严禁触碰 `frontend/`**。
工作目录：`D:\Agent_project\chatgpt\PayDesk\new_paydesk`（Windows + PowerShell）。

## 0. 必须先读（唯一事实来源与已锁定契约）
1. `docs/01-PRD产品需求文档.md`（v1.2）——第 2 章、第 4 章 M1 & M16、第 5 章
2. `docs/02-系统设计方案与实施方法.md`（v1.2）——第 2.1、3.1~3.3、4.1、4.4 节
3. **已锁定接口契约**：`backend/openapi/m1.json`（Git tag: `contract-m1`）以及 `backend/app/schemas/*.py`、`backend/app/api/v1/*.py`
4. 总控 R1 审查结论：`.orchestration/reviews/M1-R1-review.md`

## 1. 技能与工具要求
- 必须使用 skills：`superpowers:writing-plans`、`superpowers:test-driven-development`（先把 `test_m1_r2.py` 里的 skip 逐组放开跑红再实现跑绿）、`superpowers:verification-before-completion`，遇错用 `superpowers:systematic-debugging`。
- 可使用 MCP `context7`。
- **严禁**使用任何 `vercel:*`、`supabase:*`、`stripe` 相关技能或依赖；**严禁** `eval(` / `exec(`。

## 2. 目录与边界硬约束（越界即打回）
- **仅允许新增/修改**：`backend/`（及必要时 `scripts/export_openapi.py`）。
- **严禁触碰**：`frontend/`（前端并行开发中！）、`docs/`、`.orchestration/`、`.gitignore`、以及只读目录 `D:\Agent_project\chatgpt\PayDesk\本地工资计算器\` 和备份 JSON。
- **严禁执行 `git commit` / `git checkout` / `git reset` / `git clean`**（总控统一提交）。
- Python 统一使用 `backend\.venv\Scripts\python.exe`（Python 3.12.10），原则上不新增第三方依赖。

## 3. 契约锁定铁律（`contract-m1`）
前端正在按 `backend/openapi/m1.json` 自动生成 TypeScript 类型并开发界面，因此：
- **不得破坏** `backend/openapi/m1.json` 中已有的全部 25 个路径、HTTP 方法、请求体/响应体字段名（camelCase）、枚举值、状态码、响应头（`X-CSRF-Token`、`Set-Cookie`、`Retry-After`、`Cache-Control`）和统一错误码结构。
- 实现完成后重新运行 `backend\.venv\Scripts\python.exe scripts/export_openapi.py`，确保 `m1.json` 与代码 100% 同步且无破坏性字段变更（可更新 `info.description` / `info.version` 为 `1.0.0`）。

## 4. 本轮核心实现清单

### 4.1 应用启动与数据库连接生命周期（`app/main.py`、`app/core/db.py`、`app/core/config.py`）
1. `create_app(settings)` 在 lifespan 启动阶段自动确保 `PAYDESK_DB_PATH` 父目录存在，并执行 `migrate(conn)`（幂等应用 `0001` + `0002`）。
2. 每次请求使用的 SQLite 连接必须启用设计文档 3.3 的 4 条 PRAGMA（`journal_mode=WAL`、`synchronous=NORMAL`、`foreign_keys=ON`、`busy_timeout=15000`）；所有写操作统一走 `with write_lock, write_tx(conn):`（`BEGIN IMMEDIATE`）。

### 4.2 安全认证、匿名 CSRF 引导、会话与限流（`app/core/security.py`、`app/api/v1/dependencies.py`、`app/api/v1/auth.py`）
1. **密码哈希与旧库兼容**：
   - 新密码使用 `PBKDF2-HMAC-SHA256`（`>= 600_000` 次迭代，16 字节随机盐，`hmac.compare_digest` 常量时间比对）。
   - 同时兼容校验旧版 `portal/server.py` 的 `<32位hex盐>:<64位hex摘要>`（PBKDF2-SHA256, `600_000` 次迭代）格式，确保迁移过来的旧账号无需重置即可直接登录。
   - 防用户枚举：`POST /auth/login` 当用户名不存在时，必须对内置 dummy 哈希执行一次同等迭代次数的 PBKDF2 计算，并统一返回 `401 INVALID_CREDENTIALS`（提示固定为 `"姓名或密码错误"`）。
2. **匿名 CSRF 引导（公开写接口防护）**：
   - `GET /api/v1/setup/status`：签发短时签名匿名凭证（如 HMAC-SHA256 绑定随机 token 与过期时间，进程内密钥或持久化密钥均可，建议同一实例稳定），写入 `Set-Cookie: paydesk_preauth=...; HttpOnly; SameSite=Lax; Path=/api`（`PAYDESK_ENV=prod` 强制加 `Secure`，不设 `Domain`），并在响应头返回 `X-CSRF-Token: <token>` 与 `Cache-Control: no-store`。
   - 公开写接口（`POST /setup/manager`、`POST /auth/register`、`POST /auth/login`）：强制校验 `paydesk_preauth` Cookie 签名有效且未过期，并与请求头 `X-CSRF-Token` 做 `hmac.compare_digest` 比对；缺失、篡改、过期或不匹配一律返回 `403 CSRF_INVALID`。
   - 注意：若已登录用户再次访问登录/注册页调 `GET /setup/status` 后发起公开写请求，公开写接口统一验证 `paydesk_preauth` + `X-CSRF-Token` 即可。
3. **会话与安全 Cookie**：
   - 会话令牌 `secrets.token_urlsafe(32)`，数据库 `sessions` 表**只存 SHA-256 哈希**，同时存储 `user_id`、`csrf`（`secrets.token_urlsafe(24)`）、`expires_at`（如 12 小时）。
   - `Set-Cookie`：`paydesk_session=<raw_token>; HttpOnly; SameSite=Lax; Path=/api; Max-Age=...`；当 `PAYDESK_ENV == "prod"` 时**强制附加 `Secure`**（绝不允许通过配置关闭）。
   - 所有认证后写接口强制常量时间校验请求头 `X-CSRF-Token == session.csrf`，失败返回 `403 CSRF_INVALID`。
   - `POST /auth/logout`：仅吊销当前会话并下发清除 `paydesk_session` 的 `Set-Cookie`（`Max-Age=0; Path=/api...`），不影响同账号其他设备会话。
4. **防爆破限流与真实客户端 IP**：
   - 客户端 IP 提取规则：**仅当 TCP 直连对端地址为 `127.0.0.1`（或 `::1`）时**，才读取并采信 `X-Real-IP`（取首个合法单值，去除空白）；其他直连地址一律忽略 `X-Real-IP` 直接使用 `request.client.host`（防止客户端伪造请求头绕过限流）。
   - `POST /auth/login` 与 `POST /auth/password`：5 分钟（300 秒）滑动窗口内失败达到 5 次后，第 6 次起直接拦截返回 `429 RATE_LIMITED`（带精确 `Retry-After` 秒数与 `details: {"retryAfter": ...}`）。注意：登录按客户端 IP（及可选结合归一化用户名防分布式撞库，但必须保证单 IP 5 次后第 6 次返回 429）统计；改密按用户 ID / IP 统计。成功认证后不应让攻击者无限试探他人账号，请合理利用 `login_attempts` 表持久化记录，避免重启轻易丢失。
5. **非 `approved` 账号严格隔离**：
   - `pending` / `rejected` / `disabled` 账号允许通过 `POST /auth/login` 登录并调用 `GET /auth/me` 与 `POST /auth/logout`（用于前端展示状态提示页并退出）；
   - 调用任何其他认证接口（含 `POST /auth/password`、`GET /shops`、`GET /shift-slots`、`GET /users` 等）一律返回 `403 ACCOUNT_NOT_APPROVED`。

### 4.3 初始化、人员、店铺、薪酬默认设置与审计日志（`api/v1/*.py`、`core/audit.py`）
1. **系统初始化（`/setup/status`、`POST /setup/manager`）**：
   - 在 `write_lock + BEGIN IMMEDIATE` 内检查 `SELECT COUNT(*) FROM users`：若 `> 0` 立即返回 `409 SETUP_ALREADY_DONE`（防并发双初始化）。
   - 当 `PAYDESK_ENV == "prod"` 时：若环境变量 `PAYDESK_SETUP_TOKEN` 未配置/为空，或请求 `setupToken` 未传/不匹配（`hmac.compare_digest`），一律返回 `403 SETUP_TOKEN_INVALID`。
   - 创建首位 `role='manager', status='approved', version=1` 账号，签发会话 Cookie + `csrfToken`，同事务写入 `audit_logs`（如 `action="setup.manager"`）。
2. **人员管理（`/users*`）**：
   - `POST /auth/register`：姓名 NFKC+strip 校验唯一（冲突 `409 USERNAME_TAKEN`），固定创建 `employee` + `pending`，写审计。
   - `GET /users`：仅 `approved manager`，支持 `status`、`role`、`q`（NFKC+strip 后子串匹配）交集筛选，按 `created_at ASC, id ASC`（或稳定顺序）返回。
   - `POST /users`：店长直接创建 `approved` 的员工或店长；未传 `initialPassword` 时使用 `secrets.choice` 生成高强度随机初始密码（长度 ≥ 12，符合 `Password` 规则），哈希入库，响应仅返回一次 `temporaryPassword`（若请求已传 `initialPassword`，`temporaryPassword` 返回 `null`），响应头 `Cache-Control: no-store`，写审计（**绝不记录明文密码**）。
   - `approve` / `reject` / `disable` / `enable` / `PATCH role` / `PATCH rate` / `POST reset-password`：
     - 全部在 `write_lock + BEGIN IMMEDIATE` 内校验目标存在（否则 `404 NOT_FOUND`）、校验 `version`（`reset-password` 无请求体除外，但也应递增或保持一致并吊销会话；其余带 `version` 的操作不匹配返回 `409 VERSION_CONFLICT`，成功则 `version + 1`）。
     - 状态流转合法性校验（例如仅 `approved` 员工可提升为 `manager`；对 `manager` 调用 `PATCH /users/{id}/rate` 设置非 null 专属提成应返回 `422 VALIDATION_ERROR`，降级为 `employee` 时正常保持 `rate_bp` 为 `NULL`；`reject` 仅允许 `pending -> rejected` 等，非法状态转换返回 `409` 或 `422`，与契约保持一致）。
     - **最后一名在职店长保护（核心红线 1）**：对当前为 `role='manager' AND status='approved'` 的用户执行 `disable`、`reject` 或降级为 `employee` 时，必须在同一 `write_tx` 内统计其余 `role='manager' AND status='approved'` 人数；若为 `0`，立即抛出 `409 LAST_MANAGER_PROTECTED` 回滚。
     - **即时吊销会话**：`disable`、`PATCH role`（角色实际变化或统一吊销）、`reset-password` 必须在同一 `write_tx` 内 `DELETE FROM sessions WHERE user_id = ?`。
     - `POST /auth/password`：校验旧密码后更新哈希、`version + 1`、删除该用户全部旧 `sessions`、新建当前新会话并返回新 Cookie + 新 `csrfToken`、写审计。
3. **店铺与班次参数（`/shops*`、`/shift-slots`、`/settings/payroll-defaults`）**：
   - `GET /shift-slots`：对任意 `approved` 用户返回 4 个内置标准班次（早班 `06:00-13:00`、下午班 `13:00-18:00`、晚班 `18:00-23:00`、凌晨班 `23:00-06:00` `crossesMidnight=True`）。
   - `GET /shops`：`employee` 严格只返回 `EmployeeShopsResponse`（每项仅 `id, name, status` 三个字段，**后端硬裁剪**，不得泄漏 `note/version/createdAt`）；`manager` 返回 `ManagerShopsResponse`。
   - `POST /shops`（校验 `version == 0`，创建后 `version = 1, status = 'active'`）、`PATCH /shops/{id}`、`POST /shops/{id}/disable`、`POST /shops/{id}/enable`：
     - **最后一家在营店铺保护**：停用当前 `active` 店铺时，在同一 `write_tx` 内检查其余 `active` 店铺数量，若为 `0` 立即返回 `409 LAST_ACTIVE_SHOP`。
   - `GET / PUT /settings/payroll-defaults` 与 `GET / PUT /shops/{id}/settings`：
     - 严格校验 `SettingsVersion`（未配置初始版本 `0`，每次 `PUT` 校验当前 `version` 并递增 `+1`；分店首次 `PUT` 要求 `version == 0`，写入 `version = 1`）。
     - `GET /shops/{id}/settings` 先校验店铺存在（不存在 `404 NOT_FOUND`），逐字段计算 `effective`（分店覆盖值非 `None` 取分店值，否则取全局值，全局未配置仍为 `None`）。
4. **操作审计日志（`core/audit.py`、`GET /audit-logs`）**：
   - 上述**全部写操作**均须在同一写事务内写入 `audit_logs`，记录 `actor_id`、`action`、`target_type`、`target_id`、`reason`、脱敏 `before_json`、脱敏 `after_json`、真实客户端 `ip`、`created_at`。
   - **安全铁律**：`before_json` / `after_json` 严禁出现 `password`、`password_hash`、`temporary_password`、`setup_token`、`csrf`、`token` 等任何敏感凭据。
   - `GET /audit-logs`：仅 `approved manager`，支持 `actorId`、`action`、`targetType` 交集筛选，按 `created_at DESC, id DESC` 稳定排序与不透明 `cursor` 翻页（非法 `cursor` 返回 `422 VALIDATION_ERROR`）。
5. **通用幂等基础设施实现（`app/core/idempotency.py`）**：
   - 把 `idempotency.py` 的骨架补齐为可复用的进程写事务幂等辅助函数（基于 `idempotency_keys` 表：按 `(user_id, request_id)` + `endpoint` + `request_hash` 存取结果，同一 `request_id` 但 `endpoint` 或 `request_hash` 不同返回冲突错误），并配单元测试，供 M2 抢班直接调用。

### 4.4 修复跨进程 Pytest 临时目录兼容问题（`backend/tests/conftest.py`）
- 修改 `backend/tests/conftest.py`：当未显式指定 `--basetemp` 时，先尝试在 `backend/.pytest_cache` 下创建测试探测目录；若捕获 `PermissionError` / `OSError`（例如总控在沙箱外直接运行 pytest），自动回退到 `Path(tempfile.gettempdir()) / f"paydesk-pytest-{uuid4().hex}"`。同时修复 `pytest.ini` 中 `Unknown config option: cache_dir` 告警（或在不可写时安全处理）。

### 4.5 测试要求（TDD 全绿）
1. 去掉 `backend/tests/api/test_m1_r2.py` 中全部 49 条 `skip`，补齐真实断言并全部跑通！
2. 必须包含并发竞态实测（使用 `ThreadPoolExecutor` 并发请求）：
   - 两个并发请求同时初始化首位店长 → 仅 1 个 `201`，另 1 个 `409 SETUP_ALREADY_DONE`；
   - 两名在职店长同时互相停用（或同时降级） → 仅 1 个成功，另 1 个 `409 LAST_MANAGER_PROTECTED`，库中始终至少保留 1 名 `approved manager`；
   - 两个并发请求同时停用最后两家在营店铺 → 仅 1 个成功，另 1 个 `409 LAST_ACTIVE_SHOP`。
3. 旧版回归套件 `backend/tests/legacy/` 保持 **175 passed** 全绿（`legacy_harness` 为过渡夹具，无需改动旧测试；若有任何必要机械调整必须登记到 `CHANGES.md`）。

## 5. 完成标准（交付前逐条实际运行并贴出摘要）
1. `backend\.venv\Scripts\python.exe -m pytest backend/tests -q` → **0 failed, 0 skipped, 0 errors**（legacy + migrations + core + contracts + openapi + m1_r2 + idempotency 全部通过），并运行 `--cov=app` 输出核心覆盖率摘要。
2. `backend\.venv\Scripts\python.exe scripts/export_openapi.py` 执行成功，`backend/openapi/m1.json` 无 `email`，角色枚举仅 `manager|employee`，且未破坏 `contract-m1` 的接口结构。
3. `Get-ChildItem -LiteralPath backend/app -Recurse -File -Filter '*.py' | Select-String -Pattern '\b(eval|exec)\s*\('` 命中数为 `0`。
4. `git status --short` 确认未触碰 `frontend/`、`docs/`、`.orchestration/` 或原只读目录。
5. 真实 Uvicorn 启动冒烟：用临时 SQLite 库启动 `uvicorn app.main:app --app-dir backend --port 8766`，实测走通 `GET /api/v1/setup/status` → `POST /api/v1/setup/manager` → `GET /api/v1/auth/me` 返回 `200`（测完清理临时库并关闭进程）。

## 6. 交付报告格式（中文）
1. 实现概要（按 4.1 ~ 4.5）
2. 关键安全与并发细节说明（密码哈希兼容、匿名 CSRF、IP 提取与限流、并发锁保护）
3. 5 条完成标准的真实命令输出摘要与覆盖率结果
4. 风险或后续 M2 衔接说明
