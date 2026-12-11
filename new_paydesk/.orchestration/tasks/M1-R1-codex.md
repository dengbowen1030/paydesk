# 任务卡 M1-R1-codex：仓库骨架 + 旧代码搬家 + M1 接口契约

你是 PayDesk 项目的**后端 & 迁移工程师**。总控（Opus）会逐行审查你的 Git Diff，违反下列任一红线将被打回。
工作目录：`D:\Agent_project\chatgpt\PayDesk\new_paydesk`（Windows + PowerShell）。

## 0. 必须先读（唯一事实来源）
1. `docs/01-PRD产品需求文档.md`（v1.2）——重点：第 2 章、第 4 章 M1、第 5 章
2. `docs/02-系统设计方案与实施方法.md`（v1.2）——重点：1.1、2.1、3.1~3.3、4.1、4.4
3. 旧参考代码（**只读，严禁修改/移动/删除其中任何文件**）：`D:\Agent_project\chatgpt\PayDesk\本地工资计算器\`
   - `portal/*.py`（18 个业务模块 + `server.py`）、`portal/README.md`、`tests/test_portal_*.py`（20 套）
   - 总控已对该目录做了 SHA-256 基线，任何改动都会被发现。

## 1. 技能与工具
- 必须使用 skills：`superpowers:writing-plans`（先写简短计划）、`superpowers:test-driven-development`、`superpowers:verification-before-completion`（声称完成前必须实际运行命令并贴出输出）。遇到失败用 `superpowers:systematic-debugging`。
- 可用 MCP `context7` 查询 FastAPI / Pydantic v2 / Starlette 最新官方用法。
- **严禁**使用任何 `vercel:*`、`supabase:*`、`stripe` 相关技能或依赖。

## 2. 硬性约束
- **只允许写入**：`backend/`、`scripts/`、仓库根目录的 `.gitattributes`、`README.md`。不得改 `docs/`、`.orchestration/`、`.gitignore`（如需改动写进报告建议）。
- **不要 `git commit`**（总控审查后统一提交）。可以用 `git status` / `git diff` 自查。
- Python 一律用已建好的 `backend\.venv\Scripts\python.exe`（3.12.10，已装 fastapi / uvicorn / pydantic / Pillow 13.0.0 / pytest / httpx / pytest-cov）。**不要**用系统默认 `python`（那是 3.13）。如需新增依赖，先在报告里说明理由；本轮原则上不新增。
- 代码中**禁止** `eval(` / `exec(`（旧测试里 `spec.loader.exec_module` 这种模块加载除外，但新代码不要用）。
- 金额一律整数「分」（`*_cents`），提成比例一律整数「基点」（`*_bp`，70% = 7000）。JSON 字段 camelCase，数据库字段 snake_case。

## 3. 已拍板的产品决策（必须体现在契约里）
1. 角色仅 `manager` / `employee`；旧 `boss` → `manager`；删除 `record_admins`（记录管理员）概念；**无邮箱**。
2. 姓名规则：`unicodedata.normalize('NFKC', s).strip()`；长度 2~20 个字符；**中间不得含任何空白字符**；归一化后唯一（同名需加后缀如"张三2"）。姓名即登录名 `users.username`，`users.name` 保持同值。
3. 首个店长初始化：仅当系统无任何用户时可用；当 `PAYDESK_ENV=prod` 时**必须**携带与环境变量 `PAYDESK_SETUP_TOKEN` 一致的 `setupToken`（常量时间比较），dev 模式可省略；已初始化返回 `409 SETUP_ALREADY_DONE`；初始化判断与写入须在 `write_lock + BEGIN IMMEDIATE` 内完成（防并发抢占）。
4. 新增「店长重置员工/店长密码」：生成随机初始密码（仅在响应中返回一次明文），吊销该用户全部会话，写审计。
5. 最后一名 `approved` 店长不可停用/降级（`409 LAST_MANAGER_PROTECTED`），判断必须在写事务内进行（防两名店长同时互相停用的竞态）。
6. 至少保留 1 家活跃店铺（`409 LAST_ACTIVE_SHOP`）。
7. 停用账号 / 角色变更 / 重置密码 → 立即吊销该用户全部会话；本人改密 → 吊销全部旧会话并签发新会话。
8. 非 `approved` 账号登录后只能调用 `GET /auth/me`、`POST /auth/logout`，其余业务接口一律 `403 ACCOUNT_NOT_APPROVED`。
9. 登录与改密：5 次 / 5 分钟限流（`429 RATE_LIMITED`）；客户端 IP 只在直连地址为 `127.0.0.1` 时才采信 `X-Real-IP`；登录失败提示统一为「姓名或密码错误」（不区分用户不存在/密码错，防枚举）。
10. Cookie：`HttpOnly; SameSite=Lax; Path=/api`；`PAYDESK_ENV=prod` 时**强制** `Secure`（不可被配置关闭）。全部写接口校验 `X-CSRF-Token`。

## 4. 本轮要做的事（Round 1 = 契约与骨架，不要求实现完整业务）

### 4.1 骨架
```
backend/
  app/main.py                 # FastAPI app 工厂 create_app(settings)，单 worker
  app/core/config.py          # PAYDESK_ENV(dev|prod) / PAYDESK_DB_PATH / PAYDESK_DATA_DIR / PAYDESK_SETUP_TOKEN / BACKUP_INTERNAL_TOKEN
  app/core/db.py              # 连接工厂 + 4 条 PRAGMA（WAL / synchronous=NORMAL / foreign_keys=ON / busy_timeout=15000）
  app/core/locks.py           # 进程级 write_lock = threading.RLock() + 事务上下文管理器 write_tx()（BEGIN IMMEDIATE）
  app/core/errors.py          # AppError(code, http_status, message, details) + 统一错误响应 {"error":{"code","message","details"}}
  app/core/security.py        # 本轮可先放函数签名 + docstring + TODO（密码哈希/会话/CSRF/限流/IP 解析）
  app/core/audit.py           # 签名 + TODO
  app/core/idempotency.py     # 签名 + TODO（M2 起使用）
  app/domain/                 # 18 个旧模块
  app/api/v1/*.py             # 路由（本轮返回 501 占位，但请求/响应模型必须完整）
  app/schemas/*.py            # Pydantic v2 模型 = 接口契约
  migrations/0001_legacy_baseline.sql
  migrations/0002_m1_roles_auth.sql
  app/core/migrate.py         # 按序号执行迁移 + schema_migrations 版本表
  legacy_harness/             # 见 4.2
  tests/legacy/               # 20 套旧测试
  tests/api/                  # 新接口测试骨架
  openapi/m1.json             # 由脚本导出
  requirements.txt            # pip freeze 精确版本（只列直接依赖）
scripts/export_openapi.py
```

### 4.2 旧代码搬家（关键：先证明"搬家没搬坏"）
旧 20 套测试是**对旧 `server.py`（`http.server`）发真实 HTTP 请求的集成测试**，不能直接对 FastAPI 跑。采用如下策略：
1. 18 个模块复制到 `backend/app/domain/`；`server.py` 复制到 `backend/legacy_harness/server.py`，作为**过渡期回归夹具**（后续每个 Milestone 把对应模块接到 FastAPI `/api/v1` 并迁移对应测试，M5 结束时删除整个 `legacy_harness/`）。
2. 20 套测试复制到 `backend/tests/legacy/`，只允许做**机械性改动**（导入路径、`sys.path`、模块定位）让它们指向新位置。
3. 运行 `backend\.venv\Scripts\python.exe -m pytest backend/tests/legacy -q`，必须**全绿**，并报告用例总数，与在旧目录原地运行的用例数一致（旧目录原地运行时请把临时文件放到系统临时目录，不要在旧目录产生新文件；若旧测试必然在旧目录写 `.test-tmp`，则改为只在新位置运行并说明）。
4. 建立 `backend/tests/legacy/CHANGES.md` 测试改动台账：逐文件列出每一处改动、改动类型（机械/口径）、依据（PRD 章节）。本轮应只有「机械」改动。

### 4.3 Schema 迁移（本轮只写 SQL 与迁移测试，不切换旧夹具）
- `0001_legacy_baseline.sql`：从旧 `server.py` 及各模块抽出的全部建表语句，原样等价。
- `0002_m1_roles_auth.sql`（写好但**本轮不要求旧夹具在其上运行**，R2 再切换）：
  - `users.role` 约束改为 `CHECK(role IN ('manager','employee'))`，数据中 `boss` → `manager`（SQLite 需重建表，注意外键与索引）；
  - 删除 `record_admins`；`account_profiles` 去掉邮箱登录依赖（保留表或删除列由你判断，报告说明）；
  - 新增 `users.rate_bp INTEGER NULL`（员工专属提成，NULL = 继承）、`users.version`、`shops.version`；
  - 新增 `shop_settings(shop_id PK, rate_bp NULL, ad_morning_cents NULL, ad_afternoon_cents NULL, ad_evening_cents NULL, ad_overnight_cents NULL, version, updated_by, updated_at)`（结构可调整，需说明）；
  - 新增 `audit_logs(id, actor_id, action, target_type, target_id, reason, before_json, after_json, ip, created_at)` + 索引；
  - 新增 `idempotency_keys(request_id, user_id, endpoint, request_hash, response_status, response_json, created_at, PRIMARY KEY(user_id, request_id))`；
  - 全局默认提成与 4 个班次默认投流费：沿用旧 `payroll_defaults` 或新建，报告说明。
- `tests/api/test_migrations.py`：空库依次执行 0001→0002 成功；含 `boss` 数据的库迁移后变为 `manager`；外键检查 `PRAGMA foreign_key_check` 为空；迁移可重复执行不报错（幂等）。**这一组测试本轮必须真实实现并通过。**

### 4.4 M1 接口契约（前缀 `/api/v1`，本轮路由返回 501，但 Pydantic 模型必须完整、带字段说明和示例）
| 接口 | 权限 | 说明 |
| :--- | :--- | :--- |
| `GET /health` | 公开 | `{status:"ok"}` |
| `GET /time` | 公开 | 服务端北京时间（ISO8601 + epochMs + tz） |
| `GET /setup/status` | 公开 | `{initialized: bool, setupTokenRequired: bool}` |
| `POST /setup/manager` | 公开（仅未初始化） | `{name, password, passwordConfirm, setupToken?}` |
| `POST /auth/register` | 公开 | `{name, password, passwordConfirm}` → `pending` |
| `POST /auth/login` | 公开 | `{name, password}` → Set-Cookie + `{user, csrfToken}` |
| `POST /auth/logout` | 登录 | 吊销当前会话 |
| `GET /auth/me` | 登录（任意状态） | `{user, csrfToken}` |
| `POST /auth/password` | 登录 | `{oldPassword, newPassword, newPasswordConfirm}` |
| `GET /users` | 店长 | 筛选 `status`/`role`/`q` |
| `POST /users` | 店长 | 直接创建 `{name, role, initialPassword?}`（不给则随机生成，响应中返回一次），状态直接 `approved` |
| `POST /users/{id}/approve` · `/reject` · `/disable` · `/enable` | 店长 | 请求体 `{version, reason?}` |
| `PATCH /users/{id}/role` | 店长 | `{role, version, reason?}` |
| `PATCH /users/{id}/rate` | 店长 | `{rateBp: int\|null, version}` |
| `POST /users/{id}/reset-password` | 店长 | 返回 `{temporaryPassword}` 一次 |
| `GET /shops` | 登录 | 员工只看到 `id,name,status` |
| `POST /shops` · `PATCH /shops/{id}` · `POST /shops/{id}/disable` · `/enable` | 店长 | 带 `version` |
| `GET /shift-slots` | 登录 | 4 个内置班次（key/name/start/end/crossesMidnight），只读 |
| `GET /settings/payroll-defaults` · `PUT` | 店长 | 全局默认提成 `rateBp` + 各班次默认投流 `adCents` |
| `GET /shops/{id}/settings` · `PUT` | 店长 | 分店覆盖（null = 继承），GET 同时返回 `effective`（生效值）|
| `GET /audit-logs` | 店长 | 筛选 `actorId`/`action`/`targetType`，游标分页 `cursor` + `limit≤100` |

- `user` 公共结构：`{id, name, role, status, rateBp, version, createdAt}`（**无 email**）。
- 错误码（集中定义在 `errors.py` 并在 OpenAPI 中体现）：`AUTH_REQUIRED 401`、`CSRF_INVALID 403`、`FORBIDDEN 403`、`ACCOUNT_NOT_APPROVED 403`、`SETUP_TOKEN_INVALID 403`、`NOT_FOUND 404`、`USERNAME_TAKEN 409`、`VERSION_CONFLICT 409`、`LAST_MANAGER_PROTECTED 409`、`LAST_ACTIVE_SHOP 409`、`SETUP_ALREADY_DONE 409`、`VALIDATION_ERROR 422`（覆盖 FastAPI 默认 422 格式为统一结构）、`RATE_LIMITED 429`（带 `Retry-After`）。
- 用 `scripts/export_openapi.py` 导出 `backend/openapi/m1.json`。
- `tests/api/` 为上述每个接口写测试骨架：测试函数名 + 断言意图注释，用 `pytest.mark.skip(reason="M1-R2")` 标记，R2 再去掉 skip 实现。至少覆盖第 3 节 10 条决策各 1 个用例。

## 5. 完成标准（声称完成前逐条运行并贴输出）
1. `backend\.venv\Scripts\python.exe -m pytest backend/tests -q` → legacy 全绿 + migrations 全绿 + 其余 skip，贴出汇总行。
2. `backend\.venv\Scripts\python.exe scripts/export_openapi.py` 成功，`m1.json` 中不存在 `email`，`role` 枚举仅 `manager|employee`。
3. `Select-String -Path backend -Recurse -Pattern 'eval\(|exec\('` 在 `app/` 下无结果。
4. `git status --short` 中改动只出现在允许目录。
5. 启动冒烟：`backend\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --port 8765` 能启动，`/api/v1/health` 返回 200（测完关闭进程）。

## 6. 报告格式（最后一条消息，中文）
1. 做了什么（按 4.1~4.4）
2. 关键设计取舍（例如 `account_profiles` 如何处理、默认参数表沿用还是新建、表重建方式）及理由
3. 完成标准 5 条的实际命令输出摘要
4. 测试改动台账摘要、旧测试用例数对比
5. 风险 / 未决问题 / 需要总控拍板的点
