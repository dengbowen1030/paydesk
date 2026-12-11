# 任务卡 M4-R1-codex：M4 数据库迁移 + 店长核对/自定义公式/逐店算薪/奖惩/月度结算与脱敏查薪 REST 契约与测试骨架

你是 PayDesk（租号店管家在线版）项目的**后端 & 迁移 & 压测工程师**。总控将逐行审查你的 Git Diff，违反任一红线将直接打回。
工作目录：`D:\Agent_project\chatgpt\PayDesk\new_paydesk`（Windows + PowerShell）。

## 0. 必须先读（唯一事实来源）
1. `docs/01-PRD产品需求文档.md`（v1.3 定稿版）——重点：第 2 章权限矩阵、第 3.2/3.3 节端侧路由、第 4 章 M9（店长核对工作台）/ M10（自定义计算公式引擎）/ M11（工资核算草稿与奖惩管理：逐店计薪）/ M12（月度工资确认、公布、补差与发放 + 员工隐私隔离）、第 5 章核心业务铁律。
2. `docs/02-系统设计方案与实施方法.md`（v1.3 定稿版）——重点：3.2 关键新增与改造表、4.4 幂等 `requestId` 生命周期、4.5 单一后端安全公式引擎。
3. `docs/03-项目交接与续跑总控手册.md`——重点：1.4 七条不可违背红线、4.1 后端已就绪基础设施、7.1~7.2 M4 五轮执行蓝图。
4. 仓库内已有代码：
   - `backend/app/main.py`、`backend/app/core/errors.py`、`backend/app/core/idempotency.py`、`backend/app/api/v1/dependencies.py`、`backend/app/api/v1/__init__.py`
   - `backend/app/schemas/{common,schedules,settings,proofs,business}.py`、`backend/app/services/{schedules,proofs,business}.py`
   - `backend/migrations/0001..0005*.sql`
   - 原 `portal/` 承接模块（只读参考，严禁破坏其既有 175 项测试！）：`backend/app/domain/{review,payroll,settlement,diagnostics,history}.py` 及 `backend/tests/legacy/test_portal_{review,payroll,settlement,diagnostics}.py`
   - 既有契约与迁移测试：`backend/tests/api/{test_migrations,test_openapi,test_openapi_export,test_m2_schedules,test_m3_contracts}.py`。
5. **只读红线目录（严禁任何修改/写入临时文件）**：
   - `D:\Agent_project\chatgpt\PayDesk\本地工资计算器`
   - `d:\xwechat_files\wxid_jarzw1rf98f322_12b3\msg\file\2026-11\租号店管家_备份_2026-11-30.json`

## 1. 技能与硬性约束
- 必须使用 skills：`superpowers:writing-plans`、`superpowers:test-driven-development`、`superpowers:verification-before-completion`（遇到问题用 `superpowers:systematic-debugging`）。可用 MCP `context7`。
- **严禁**使用任何 `vercel:*`、`supabase:*`、`stripe` 相关技能或依赖。
- **只允许写入**：`backend/`、`scripts/`。严禁修改 `frontend/`、`docs/`、`.orchestration/`、`backend/legacy_harness/`、`backend/openapi/m1.json`、`backend/openapi/m2.json`、`backend/openapi/m3.json`（**保留 M1、M2、M3 历史契约快照原字节零改动，新增默认导出 `backend/openapi/m4.json`**）。
- **严禁执行 `git commit` 或 `git tag`**（总控审查通过后统一提交并打 `contract-m4` 标签）。
- **Python 环境铁律**：必须统一使用 `D:\Agent_project\chatgpt\PayDesk\new_paydesk\backend\.venv\Scripts\python.exe`（Python 3.12.10），严禁用系统默认 `python`（3.13）。
- 严禁在 `backend/app/` 中出现 `eval(` 或 `exec(`。
- **金额与字段铁律**：公开 API 金额一律整数「分」（`*_cents` / `*Cents`，严禁在任何公开 Schema 中返回浮点元 `amount` / `startAmount` / `endAmount` / `ratePercent`！比例统一用 `rateBp` 整数基点 `0..10000`），JSON 字段统一 `camelCase`（继承 `ContractModel`），数据库字段统一 `snake_case`。
- **既有 M1 + M2 + M3 全量 929 个测试必须继续 100% 通过，零回退！**（尤其注意保留 `ShiftWageDisplay` 原有精确字段 `{bookingShopId, amountCents, stale}` 与 `test_m2_schedules.py` 的旧快照兼容断言，以及 `backend/tests/legacy/` 全部旧测试不变！）

## 2. 本轮交付内容（Round 1 = SQL 迁移 `0006` + M4 错误码 + Pydantic v2 契约 + 501 占位路由 + OpenAPI `m4.json` 导出 + R2 测试骨架）

### 2.1 数据库迁移：`backend/migrations/0006_m4_reviews_formulas_payroll_adjustments_wages.sql`
在不破坏 `0001..0005` 既有全部表结构（保留 `payroll_rates`、`payroll_defaults`、`payroll_inputs`、`payroll_snapshots`、`payroll_booking`、`wage_statements`、`wage_payments`、`wages` 等旧表原样不动以 100% 兼容 `domain/*.py` 与 `diagnostics.py`）的前提下，新增 M4 专用表、约束、索引与默认公式种子（每条 SQL 以分号结尾，兼容 `app/core/migrate.py` 幂等执行）：

1. **不可变版本化自定义公式表 `formulas` & `formula_events`**：
   - `formulas`：
     - `id TEXT PRIMARY KEY`
     - `version INTEGER NOT NULL UNIQUE CHECK(typeof(version)='integer' AND version >= 1)`
     - `name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 80)`
     - `expr TEXT NOT NULL CHECK(length(expr) BETWEEN 1 AND 1000)`
     - `note TEXT NOT NULL DEFAULT '' CHECK(length(note) <= 2000)`
     - `status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','archived'))`
     - `is_default INTEGER NOT NULL DEFAULT 0 CHECK(is_default IN (0,1))`
     - `parent_formula_id TEXT NULL REFERENCES formulas(id)`
     - `created_by TEXT NULL REFERENCES users(id)`（系统迁移初始化 `v1` 时允许为 `NULL`）
     - `created_at INTEGER NOT NULL`
     - `archived_at INTEGER NULL`
     - `CHECK(NOT (is_default = 1 AND status = 'archived'))`
   - 部分唯一索引：`CREATE UNIQUE INDEX IF NOT EXISTS formulas_single_default ON formulas(is_default) WHERE is_default = 1;`（数据库级保证全局最多 1 条默认公式）。
   - 初始化默认公式 `v1`（幂等 `INSERT OR IGNORE`）：
     - `id = 'formula_v1'`
     - `version = 1`
     - `name = '标准提成公式 v1'`
     - `expr = 'ROUND((上下班 - 退款 + 转账 + 佣金 - 存款 - 成本 - 售后) * 提成比例 - 投流费, 2)'`
     - `note = '系统内置默认公式（按班次与门店逐店核算、逐店扣减投流费）'`
     - `status = 'active'`
     - `is_default = 1`
     - `parent_formula_id = NULL`, `created_by = NULL`, `created_at = unixepoch()`, `archived_at = NULL`
   - `formula_events`：
     - `id INTEGER PRIMARY KEY AUTOINCREMENT`
     - `formula_id TEXT NOT NULL REFERENCES formulas(id)`
     - `action TEXT NOT NULL CHECK(action IN ('create','clone','set_default','archive'))`
     - `actor_id TEXT NOT NULL REFERENCES users(id)`
     - `reason TEXT NOT NULL`
     - `before_json TEXT NULL`
     - `after_json TEXT NOT NULL`
     - `created_at INTEGER NOT NULL`
     - 索引：`CREATE INDEX IF NOT EXISTS formula_events_formula_id ON formula_events(formula_id, id DESC);`

2. **逐店计薪参数覆盖表 `payroll_shop_inputs` & 逐店只追加冻结快照表 `payroll_shop_snapshots`**：
   - `payroll_shop_inputs`（按 `(shift_id, shop_id)` 独立存储覆盖参数，与旧表 `payroll_inputs` 物理隔离互不干扰）：
     - `shift_id TEXT NOT NULL REFERENCES schedules(id)`
     - `shop_id TEXT NOT NULL REFERENCES shops(id)`
     - `rate_bp INTEGER NOT NULL CHECK(typeof(rate_bp)='integer' AND rate_bp BETWEEN 0 AND 10000)`
     - `ad_cents INTEGER NOT NULL CHECK(typeof(ad_cents)='integer' AND ad_cents >= 0)`
     - `formula_id TEXT NOT NULL REFERENCES formulas(id)`
     - `version INTEGER NOT NULL DEFAULT 1 CHECK(typeof(version)='integer' AND version >= 1)`
     - `actor_id TEXT NOT NULL REFERENCES users(id)`
     - `updated_at INTEGER NOT NULL`
     - `PRIMARY KEY(shift_id, shop_id)`
   - `payroll_shop_snapshots`（只追加不可变快照，记录每班每次 `revision` 下各负责门店的独立算薪明细与冻结公式）：
     - `id INTEGER PRIMARY KEY AUTOINCREMENT`
     - `shift_id TEXT NOT NULL REFERENCES schedules(id)`
     - `shop_id TEXT NOT NULL REFERENCES shops(id)`
     - `employee_id TEXT NOT NULL REFERENCES users(id)`
     - `date TEXT NOT NULL`
     - `slot TEXT NOT NULL CHECK(slot IN ('morning','afternoon','evening','overnight'))`
     - `revision INTEGER NOT NULL CHECK(typeof(revision)='integer' AND revision >= 1)`
     - `is_latest INTEGER NOT NULL DEFAULT 1 CHECK(is_latest IN (0,1))`（生成新 revision 时同事务将同 `shift_id` 旧行置 `0`，加速周排班表与月结批量查询）
     - `source_hash TEXT NOT NULL`
     - `shop_source_hash TEXT NOT NULL`
     - `input_version INTEGER NOT NULL CHECK(typeof(input_version)='integer' AND input_version >= 0)`
     - `rate_bp INTEGER NOT NULL CHECK(typeof(rate_bp)='integer' AND rate_bp BETWEEN 0 AND 10000)`
     - `ad_cents INTEGER NOT NULL CHECK(typeof(ad_cents)='integer' AND ad_cents >= 0)`
     - `formula_id TEXT NOT NULL REFERENCES formulas(id)`
     - `formula_version INTEGER NOT NULL CHECK(typeof(formula_version)='integer' AND formula_version >= 1)`
     - `formula_expr_snapshot TEXT NOT NULL`
     - `commute_cents INTEGER NOT NULL`
     - `refund_cents INTEGER NOT NULL CHECK(refund_cents >= 0)`
     - `transfer_cents INTEGER NOT NULL CHECK(transfer_cents >= 0)`
     - `commission_cents INTEGER NOT NULL CHECK(commission_cents >= 0)`
     - `deposit_cents INTEGER NOT NULL CHECK(deposit_cents >= 0)`
     - `cost_cents INTEGER NOT NULL CHECK(cost_cents >= 0)`
     - `after_sales_cents INTEGER NOT NULL CHECK(after_sales_cents >= 0)`
     - `unrounded_yuan TEXT NOT NULL`
     - `amount_cents INTEGER NOT NULL`
     - `snapshot_json TEXT NOT NULL`
     - `actor_id TEXT NOT NULL REFERENCES users(id)`
     - `reason TEXT NOT NULL`
     - `created_at INTEGER NOT NULL`
     - `UNIQUE(shift_id, shop_id, revision)`
   - 索引：
     - `CREATE INDEX IF NOT EXISTS payroll_shop_snapshots_shift_latest ON payroll_shop_snapshots(shift_id, is_latest, revision DESC);`
     - `CREATE INDEX IF NOT EXISTS payroll_shop_snapshots_emp_date_latest ON payroll_shop_snapshots(employee_id, date, is_latest);`
     - `CREATE INDEX IF NOT EXISTS payroll_shop_snapshots_shop_date_latest ON payroll_shop_snapshots(shop_id, date, is_latest);`

3. **日常奖惩记录表 `adjustments` & `adjustment_events`**：
   - `adjustments`（预留 `is_historical` 与 `legacy_locked` 供 M5 旧 JSON 无缝导入直接复用！）：
     - `id TEXT PRIMARY KEY`
     - `shop_id TEXT NOT NULL REFERENCES shops(id)`
     - `employee_id TEXT NOT NULL REFERENCES users(id)`
     - `emp_name_snapshot TEXT NOT NULL`
     - `date TEXT NOT NULL`
     - `month TEXT NOT NULL CHECK(month = substr(date, 1, 7))`
     - `type TEXT NOT NULL CHECK(type IN ('客诉/问题扣款','全勤/绩效奖金','夜班/加班补贴','临时奖惩'))`
     - `nature TEXT NOT NULL CHECK(nature IN ('bonus','deduction'))`
     - `amount_cents INTEGER NOT NULL CHECK(typeof(amount_cents)='integer' AND amount_cents > 0)`
     - `note TEXT NOT NULL DEFAULT '' CHECK(length(note) <= 2000)`
     - `is_historical INTEGER NOT NULL DEFAULT 0 CHECK(is_historical IN (0,1))`
     - `legacy_locked INTEGER NOT NULL DEFAULT 0 CHECK(legacy_locked IN (0,1))`
     - `version INTEGER NOT NULL DEFAULT 1 CHECK(typeof(version)='integer' AND version >= 1)`
     - `voided INTEGER NOT NULL DEFAULT 0 CHECK(voided IN (0,1))`
     - `voided_at INTEGER NULL`
     - `actor_id TEXT NOT NULL REFERENCES users(id)`
     - `created_at INTEGER NOT NULL`
     - `updated_at INTEGER NOT NULL`
   - `adjustment_events`：
     - `id INTEGER PRIMARY KEY AUTOINCREMENT`
     - `adjustment_id TEXT NOT NULL REFERENCES adjustments(id)`
     - `action TEXT NOT NULL CHECK(action IN ('create','update','void'))`
     - `actor_id TEXT NOT NULL REFERENCES users(id)`
     - `reason TEXT NOT NULL`
     - `before_json TEXT NULL`
     - `after_json TEXT NOT NULL`
     - `created_at INTEGER NOT NULL`
   - 索引：
     - `CREATE INDEX IF NOT EXISTS adjustments_emp_month ON adjustments(employee_id, month, voided, date DESC, id);`
     - `CREATE INDEX IF NOT EXISTS adjustments_shop_month ON adjustments(shop_id, month, voided, date DESC, id);`
     - `CREATE INDEX IF NOT EXISTS adjustments_month_date ON adjustments(month, date DESC, id);`
     - `CREATE INDEX IF NOT EXISTS adjustment_events_adj_id ON adjustment_events(adjustment_id, id DESC);`

4. **核对、算薪与结算查询加速索引（在既有表上增量建索引，不改既有表列）**：
   - `CREATE INDEX IF NOT EXISTS review_events_entity_id ON review_events(entity_type, entity_id, id DESC);`
   - `CREATE INDEX IF NOT EXISTS payroll_events_kind_target ON payroll_events(kind, target_id, id DESC);`
   - `CREATE INDEX IF NOT EXISTS wage_statements_emp_month_rev ON wage_statements(employee_id, month, revision DESC);`
   - `CREATE INDEX IF NOT EXISTS wage_statements_month_emp ON wage_statements(month, employee_id, revision DESC);`
   - `CREATE INDEX IF NOT EXISTS wage_payments_statement_id ON wage_payments(statement_id, id DESC);`
   - `CREATE INDEX IF NOT EXISTS settlement_events_statement_id ON settlement_events(statement_id, id DESC);`
   - `CREATE INDEX IF NOT EXISTS wages_emp_month ON wages(employee_id, month);`

5. 在 `backend/tests/api/test_migrations.py` 中扩展迁移测试：验证 `0001..0006` 空库与含数据升级成功、默认公式 `formula_v1` 已初始化且 `formulas_single_default` 生效、重跑 `migrate()` 幂等返回 `[]`、`PRAGMA foreign_key_check` 零违规、新增核心表与索引均已就位。

### 2.2 M4 错误码与 OpenAPI 元信息更新（`errors.py` + `main.py`）
1. 在 `backend/app/core/errors.py` 的 `ErrorCode` 与 `ERROR_STATUS` 中新增以下稳定错误码：
   - `REVIEW_CONFLICT = "REVIEW_CONFLICT"` → `409`（班次已取消、业务已处于目标核对状态或归属关系异常）
   - `REVIEW_PROOF_STALE = "REVIEW_PROOF_STALE"` → `409`（提交核对时客户端 `proofVersions` 与数据库当前上下班凭证版本不一致，防止看旧图误核）
   - `REVIEW_INCOMPLETE = "REVIEW_INCOMPLETE"` → `409`（执行 `confirm` 确认核对时缺少上班或下班凭证截图，或起止金额缺失）
   - `FORMULA_INVALID = "FORMULA_INVALID"` → `422`（公式语法错误、未知变量/函数、括号不匹配、超出长度/AST 深度上限或数值溢出）
   - `FORMULA_CONFLICT = "FORMULA_CONFLICT"` → `409`（已归档公式不可设为默认或重复归档等状态冲突）
   - `FORMULA_DEFAULT_PROTECTED = "FORMULA_DEFAULT_PROTECTED"` → `409`（默认公式禁止归档）
   - `PAYROLL_NOT_READY = "PAYROLL_NOT_READY"` → `409`（班次尚未完成全部门店凭证核对、存在未确认归属业务或缺少有效提成/投流参数，禁止生成快照）
   - `PAYROLL_CONFLICT = "PAYROLL_CONFLICT"` → `409`（已有相同依据的最新算薪快照无需重复生成，或排班已取消）
   - `ADJUSTMENT_LOCKED = "ADJUSTMENT_LOCKED"` → `409`（奖惩记录已作废或受历史铁锁 `legacy_locked` 保护，禁止修改或重复作废）
   - `WAGE_NOT_READY = "WAGE_NOT_READY"` → `409`（当月存在未核算/已过期班次草稿、无任何可结算记录或存在未关联旧工资记录）
   - `WAGE_CONFLICT = "WAGE_CONFLICT"` → `409`（待公布单状态不匹配、无需重复刷新或工资单已撤销）
   - `WAGE_STATEMENT_STALE = "WAGE_STATEMENT_STALE"` → `409`（待公布工资单因上游快照或奖惩变更已标为 `stale` 过期，硬拦截直接公布，须先刷新待公布单）
   - `WAGE_NO_DIFFERENCE = "WAGE_NO_DIFFERENCE"` → `409`（当前最新应发总额与上次已公布目标总额差额为 0 且无待撤销脏单，无需生成 0 元补差单）
   - `WAGE_ALREADY_PUBLISHED = "WAGE_ALREADY_PUBLISHED"` → `409`（已公布工资单永久冻结，禁止重复公布或撤销）
   - `WAGE_PAYMENT_INVALID = "WAGE_PAYMENT_INVALID"` → `409`（工资单尚未公布、负补差单属于待回收不可登记正向发放、发放日期晚于北京时间今日或发放记录已作废）
   - `WAGE_PAYMENT_EXCEEDED = "WAGE_PAYMENT_EXCEEDED"` → `409`（累计实发金额超过本张工资单应发金额）
2. 更新 `backend/app/main.py` 中 `create_app` 的 `title="PayDesk M4 API"`, `version="4.0.0"` 与描述说明（保持 `RequestBodyLimitMiddleware` 对 3 条 M3 上传路径 `10 MiB`、其余全部 `/api/v1/*` 严格 `1 MiB` 不变）。

### 2.3 M4 五大模块 REST API 契约与 501 占位路由（共新增 23 条路径 / 25 个操作）
在 `backend/app/schemas/` 与 `backend/app/api/v1/` 下新增 5 个模块：`reviews`、`formulas`、`payroll`、`adjustments`、`wages`，挂载进 `app/api/v1/__init__.py`（使全站总计达到 **78 条路径 / 88 个操作**）。
**R1 占位规范**：本轮路由先完整执行会话鉴权（`session_contract`）、角色边界（除 `GET /api/v1/wages` 允许 `approved` 的 `employee` 与 `manager` 按角色判别返回外，其余 24 个操作一律挂载 `manager_contract`，员工访问直接返回 `403 FORBIDDEN`！）、CSRF 校验（`csrf_contract`）、幂等头校验（`request_id_contract`）及 Path/Query/Body 参数校验，通过后统一抛出 `AppError("NOT_IMPLEMENTED", 501, "M4-R2 实现")`。

共用月份类型建议定义在 `schemas/common.py` 或 `schemas/m4_common.py`：
- `YearMonth = Annotated[str, Field(pattern=r"^\d{4}-(0[1-9]|1[0-2])$", description="归属月份 YYYY-MM。", examples=["2026-12"])]`

#### 模块 A：店长核对工作台（`schemas/reviews.py` + `api/v1/reviews.py`，全部仅 `manager`）
1. **核心契约模型**：
   - `ShopReviewStatus(StrEnum)`：`PENDING = "pending"`, `CHECKED = "checked"`
   - `ShopReviewAction(StrEnum)`：`DRAFT = "draft"`, `CONFIRM = "confirm"`
   - `BusinessReviewAction(StrEnum)`：`CONFIRM = "confirm"`, `RESET = "reset"`
   - `ReviewHistorySnapshot`：允许结构化历史对象，但**公开响应中严禁暴露浮点元字段**（R2 序列化旧 `review_events` 中历史 `startAmount`/`endAmount`/`amount` 时统一转换为整数分 `startCents`/`endCents`/`amountCents` 或做脱敏投影）。
   - `ReviewEventItem`：`{id: int, actorName: str, reason: str, createdAt: IsoTimestamp, before: dict[str, Any] | None, after: dict[str, Any]}`
   - `ReviewShopItem`：`{shopId: Identifier, shopName: str, proofs: list[ProofItem], currentProofVersions: dict[ProofPhase, int], recordedProofVersions: dict[ProofPhase, int], proofChangedSinceReview: bool, startCents: Cents | None, endCents: Cents | None, commuteDiffCents: SignedCents | None, status: ShopReviewStatus, version: int (ge=0), updatedAt: IsoTimestamp | None, history: list[ReviewEventItem]}`
   - `ReviewBusinessItem`（继承或组合 `BusinessEntryItem`）：额外包含 `isAttributedToShift: bool`、`reviewHistory: list[ReviewEventItem]`。
   - `ReviewShiftSummaryItem`：`{shift: ManagerScheduleItem, ready: bool, checkedShopCount: int (ge=0), totalShopCount: int (ge=0), pendingBusinessCount: int (ge=0), confirmedBusinessCount: int (ge=0)}`
   - `ReviewOverviewResponse`：`{date: IsoDate, todayBeijing: IsoDate, items: list[ReviewShiftSummaryItem]}`
   - `ShiftReviewDetailResponse`：`{shift: ManagerScheduleItem, ready: bool, shops: list[ReviewShopItem], businessEntries: list[ReviewBusinessItem]}`
   - `SaveShopReviewRequest`：
     - `action: ShopReviewAction`
     - `version: int`（`strict=True, ge=0`）
     - `startCents: Cents | None = None`
     - `endCents: Cents | None = None`
     - `proofVersions: dict[ProofPhase, Annotated[int, Field(strict=True, ge=1)]]`
     - `reason: M2Reason`
     - `model_validator`：当 `action == "confirm"` 时，强制要求 `startCents is not None and endCents is not None`（否则 `422 VALIDATION_ERROR`）。
   - `ReviewBusinessEntryRequest`：`{action: BusinessReviewAction, version: Version, reason: M2Reason}`
   - `ReviewBusinessEntryResponse`：`{entry: ReviewBusinessItem}`
2. **端点清单（4 条路径 / 4 个操作）**：
   - `GET /api/v1/reviews/overview`（查询参数：`date: IsoDate | None = None`, `shopId: Identifier | None = None`）→ `ReviewOverviewResponse`
   - `GET /api/v1/shifts/{shiftId}/review` → `ShiftReviewDetailResponse`
   - `PUT /api/v1/shifts/{shiftId}/reviews/shops/{shopId}`（需 `X-CSRF-Token` + **必填 `X-Request-Id`**）→ `ShiftReviewDetailResponse`
   - `POST /api/v1/business-entries/{entryId}/review`（需 `X-CSRF-Token` + **必填 `X-Request-Id`**）→ `ReviewBusinessEntryResponse`

#### 模块 B：单一后端自定义计算公式引擎（`schemas/formulas.py` + `api/v1/formulas.py`，全部仅 `manager`）
1. **核心契约模型**：
   - `FormulaStatus(StrEnum)`：`ACTIVE = "active"`, `ARCHIVED = "archived"`
   - `FormulaRoundingMode(StrEnum)`：`ROUND_HALF_UP = "ROUND_HALF_UP"`, `LEGACY_JS_ROUND = "LEGACY_JS_ROUND"`
   - `FormulaVariableDoc`：`{key: str, aliases: list[str], label: str, unitDescription: str}`
   - `FormulaFunctionDoc`：`{name: str, signature: str, description: str}`
   - `FormulaEventItem`：`{id: int, action: Literal["create", "clone", "set_default", "archive"], actorName: str, reason: str, createdAt: IsoTimestamp, before: dict[str, Any] | None, after: dict[str, Any]}`
   - `FormulaItem`：`{id: Identifier, version: int (ge=1), name: str, expr: str, note: str, status: FormulaStatus, isDefault: bool, parentFormulaId: Identifier | None, createdBy: Identifier | None, createdByName: str | None, createdAt: IsoTimestamp, archivedAt: IsoTimestamp | None}`
   - `FormulasListResponse`：`{defaultFormulaId: Identifier, items: list[FormulaItem], events: list[FormulaEventItem], supportedVariables: list[FormulaVariableDoc], supportedFunctions: list[FormulaFunctionDoc]}`
   - `CreateFormulaRequest`：
     - `name: Annotated[str, Field(min_length=1, max_length=80)]`（去除首尾空白后非空）
     - `expr: Annotated[str, Field(min_length=1, max_length=1000)]`（去除首尾空白后非空）
     - `note: Annotated[str, Field(max_length=2000)] = ""`
     - `parentFormulaId: Identifier | None = None`
     - `setAsDefault: bool = False`
     - `reason: M2Reason`
   - `FormulaActionRequest`：`{reason: M2Reason}`
   - `FormulaMutationResponse`：`{formula: FormulaItem, defaultFormulaId: Identifier}`
   - `FormulaPreviewVariables`：
     - `commuteCents: SignedCents = 0`（下班减上班差额，整数分；如 1000 元 = `100000`）
     - `refundCents: Cents = 0`
     - `transferCents: Cents = 0`
     - `commissionCents: Cents = 0`
     - `depositCents: Cents = 0`
     - `costCents: Cents = 0`
     - `afterSalesCents: Cents = 0`
     - `rateBp: RateBp = 7000`
     - `adSpendCents: Cents = 0`
   - `EvaluateFormulaRequest`：
     - `expr: Annotated[str, Field(min_length=1, max_length=1000)]`
     - `roundingMode: FormulaRoundingMode = FormulaRoundingMode.ROUND_HALF_UP`
     - `variables: FormulaPreviewVariables = Field(default_factory=FormulaPreviewVariables)`
   - `EvaluateFormulaResponse`：
     - `valid: Literal[True] = True`
     - `roundingMode: FormulaRoundingMode`
     - `normalizedVariables: dict[str, str]`（精确 Decimal 字符串，如 `{"commute": "1000.00", "rate": "0.7", "adSpend": "20.00", ...}`）
     - `unroundedYuan: str`（舍入前精确 Decimal 元字符串）
     - `amountCents: SignedCents`（按指定 `roundingMode` 精确舍入到分后的整数分，可为负数）
2. **端点清单（4 条路径 / 5 个操作）**：
   - `GET /api/v1/formulas`（查询参数：`includeArchived: bool = True`）→ `FormulasListResponse`
   - `POST /api/v1/formulas`（`201`，需 `X-CSRF-Token` + **必填 `X-Request-Id`**）→ `FormulaMutationResponse`
   - `POST /api/v1/formulas/{id}/set-default`（需 `X-CSRF-Token` + **必填 `X-Request-Id`**）→ `FormulaMutationResponse`
   - `POST /api/v1/formulas/{id}/archive`（需 `X-CSRF-Token` + **必填 `X-Request-Id`**）→ `FormulaMutationResponse`
   - `POST /api/v1/formulas/evaluate`（无状态实时试算，需 `X-CSRF-Token`，**不需要 `X-Request-Id`**）→ `EvaluateFormulaResponse`

#### 模块 C：跨店逐店工资核算草稿（`schemas/payroll.py` + `api/v1/payroll.py`，全部仅 `manager`）
1. **核心契约模型**：
   - `ParameterSource(StrEnum)`：`SHIFT_OVERRIDE = "shift_override"`, `FROZEN_SNAPSHOT = "frozen_snapshot"`, `EMPLOYEE = "employee"`, `SHOP = "shop"`, `GLOBAL = "global"`, `DEFAULT_FORMULA = "default_formula"`, `UNSET = "unset"`
   - `PayrollShopCalculation`：
     - `commuteCents: SignedCents`
     - `refundCents: Cents`
     - `transferCents: Cents`
     - `commissionCents: Cents`
     - `depositCents: Cents`
     - `costCents: Cents`
     - `afterSalesCents: Cents`
     - `rateBp: RateBp`
     - `adCents: Cents`
     - `formulaId: Identifier`
     - `formulaVersion: int`
     - `formulaName: str`
     - `formulaExpr: str`
     - `unroundedYuan: str`
     - `amountCents: SignedCents`
     - `roundingMode: Literal["ROUND_HALF_UP"] = "ROUND_HALF_UP"`
   - `PayrollShopSnapshotItem`：
     - `id: int`, `shiftId: Identifier`, `shopId: Identifier`, `shopName: str`, `revision: int`, `sourceHash: str`, `shopSourceHash: str`, `inputVersion: int`, `calculation: PayrollShopCalculation`, `actorName: str`, `reason: str`, `createdAt: IsoTimestamp`
   - `PayrollShopUnitDetail`：
     - `shopId: Identifier`, `shopName: str`
     - `reviewChecked: bool`, `startCents: Cents | None`, `endCents: Cents | None`, `commuteCents: SignedCents | None`, `reviewVersion: int`
     - `attributedEntries: list[BusinessEntryItem]`
     - `pendingBusinessCount: int`
     - `rateBp: RateBp | None`, `rateSource: ParameterSource`
     - `adCents: Cents | None`, `adSource: ParameterSource`
     - `formulaId: Identifier`, `formulaVersion: int`, `formulaName: str`, `formulaExpr: str`, `formulaSource: ParameterSource`
     - `inputVersion: int`（`payroll_shop_inputs.version`，未单独保存覆盖时为 `0`）
     - `shopSourceHash: str`
     - `issues: list[str]`
     - `previewCalculation: PayrollShopCalculation | None`
     - `latestSnapshot: PayrollShopSnapshotItem | None`
     - `stale: bool`
   - `PayrollShiftRevisionItem`：`{revision: int, totalAmountCents: SignedCents, sourceHash: str, actorName: str, reason: str, createdAt: IsoTimestamp, shopSnapshots: list[PayrollShopSnapshotItem]}`
   - `PayrollEventItem`：`{id: int, kind: str, targetId: str, actorName: str, reason: str, createdAt: IsoTimestamp, before: dict[str, Any] | None, after: dict[str, Any]}`
   - `ShiftPayrollDetailResponse`：
     - `shift: ManagerScheduleItem`
     - `sourceHash: str`
     - `readyForSnapshot: bool`
     - `hasSnapshot: bool`
     - `stale: bool`
     - `latestRevision: int`
     - `issues: list[str]`
     - `totalPreviewCents: SignedCents | None`
     - `totalSnapshotCents: SignedCents | None`
     - `shops: list[PayrollShopUnitDetail]`
     - `history: list[PayrollShiftRevisionItem]`
     - `inputHistory: list[PayrollEventItem]`
   - `PayrollOverviewShiftItem`：
     - `shift: ManagerScheduleItem`
     - `readyForSnapshot: bool`
     - `hasSnapshot: bool`
     - `stale: bool`
     - `latestRevision: int`
     - `issues: list[str]`
     - `totalPreviewCents: SignedCents | None`
     - `totalSnapshotCents: SignedCents | None`
     - `shopAmounts: dict[Identifier, SignedCents | None]`
   - `PayrollOverviewResponse`：`{date: IsoDate, todayBeijing: IsoDate, draftTotalCents: SignedCents, readyCount: int, missingCount: int, staleCount: int, items: list[PayrollOverviewShiftItem]}`
   - `PayrollMonthlyEmployeeItem`：
     - `employeeId: Identifier`, `employeeName: str`, `employeeStatus: UserStatus`
     - `shiftCount: int`, `snapshotCount: int`, `missingCount: int`, `staleCount: int`
     - `shiftCommissionCents: SignedCents`
     - `bonusCents: Cents`, `deductionCents: Cents`, `netAdjustmentCents: SignedCents`
     - `totalWageCents: SignedCents`
   - `PayrollMonthlyResponse`：`{month: YearMonth, shopId: Identifier | None, totalShiftCommissionCents: SignedCents, totalBonusCents: Cents, totalDeductionCents: Cents, totalWageCents: SignedCents, missingCount: int, staleCount: int, items: list[PayrollMonthlyEmployeeItem]}`
   - `PayrollShopInputUpdateItem`：`{shopId: Identifier, version: Annotated[int, Field(strict=True, ge=0)], rateBp: RateBp, adCents: Cents, formulaId: Identifier}`
   - `SavePayrollShopInputsRequest`：
     - `items: Annotated[list[PayrollShopInputUpdateItem], Field(min_length=1, max_length=50)]`（校验 `shopId` 互不重复）
     - `reason: M2Reason`
   - `GeneratePayrollSnapshotRequest`：
     - `sourceHash: Annotated[str, Field(min_length=16, max_length=128)]`
     - `latestRevision: Annotated[int, Field(strict=True, ge=0)]`
     - `shopInputVersions: dict[Identifier, Annotated[int, Field(strict=True, ge=0)]]`
     - `reason: M2Reason`
2. **端点清单（5 条路径 / 5 个操作）**：
   - `GET /api/v1/payroll/overview`（查询参数：`date: IsoDate | None = None`, `shopId: Identifier | None = None`）→ `PayrollOverviewResponse`
   - `GET /api/v1/payroll/monthly`（查询参数：`month: YearMonth | None = None`, `shopId: Identifier | None = None`）→ `PayrollMonthlyResponse`
   - `GET /api/v1/shifts/{shiftId}/payroll` → `ShiftPayrollDetailResponse`
   - `PUT /api/v1/shifts/{shiftId}/payroll/inputs`（需 `X-CSRF-Token` + **必填 `X-Request-Id`**）→ `ShiftPayrollDetailResponse`
   - `POST /api/v1/shifts/{shiftId}/payroll/snapshots`（`201`，需 `X-CSRF-Token` + **必填 `X-Request-Id`**）→ `ShiftPayrollDetailResponse`

#### 模块 D：奖惩记录管理（`schemas/adjustments.py` + `api/v1/adjustments.py`，全部仅 `manager`）
1. **核心契约模型**：
   - `AdjustmentType(StrEnum)`：
     - `COMPLAINT_DEDUCTION = "客诉/问题扣款"`
     - `ATTENDANCE_BONUS = "全勤/绩效奖金"`
     - `NIGHT_SUBSIDY = "夜班/加班补贴"`
     - `TEMPORARY = "临时奖惩"`
   - `AdjustmentNature(StrEnum)`：`BONUS = "bonus"`, `DEDUCTION = "deduction"`
   - `AdjustmentEventItem`：`{id: int, action: Literal["create", "update", "void"], actorName: str, reason: str, createdAt: IsoTimestamp, before: dict[str, Any] | None, after: dict[str, Any]}`
   - `AdjustmentItem`：
     - `id: Identifier`, `shopId: Identifier`, `shopName: str`, `employeeId: Identifier`, `employeeName: str`, `empNameSnapshot: str`, `date: IsoDate`, `month: YearMonth`, `type: AdjustmentType`, `nature: AdjustmentNature`, `amountCents: PositiveCents`, `signedAmountCents: SignedCents`（`bonus` 为 `+amountCents`，`deduction` 为 `-amountCents`）, `note: str`, `isHistorical: bool`, `legacyLocked: bool`, `version: Version`, `voided: bool`, `voidedAt: IsoTimestamp | None`, `actorName: str`, `createdAt: IsoTimestamp`, `updatedAt: IsoTimestamp`, `history: list[AdjustmentEventItem]`
   - `AdjustmentsSummary`：`{activeBonusCents: Cents, activeDeductionCents: Cents, netAdjustmentCents: SignedCents, activeCount: int, voidedCount: int}`
   - `AdjustmentsListResponse`：`{items: list[AdjustmentItem], summary: AdjustmentsSummary}`
   - `CreateAdjustmentRequest`：
     - `shopId: Identifier`
     - `employeeId: Identifier`
     - `date: IsoDate`
     - `type: AdjustmentType`
     - `nature: AdjustmentNature`
     - `amountCents: PositiveCents`
     - `note: Annotated[str, Field(max_length=2000)] = ""`
     - `reason: M2Reason`
   - `UpdateAdjustmentRequest`：
     - `shopId: Identifier`
     - `employeeId: Identifier`
     - `date: IsoDate`
     - `type: AdjustmentType`
     - `nature: AdjustmentNature`
     - `amountCents: PositiveCents`
     - `note: Annotated[str, Field(max_length=2000)] = ""`
     - `version: Version`
     - `reason: M2Reason`
   - `VoidAdjustmentRequest`：`{version: Version, reason: M2Reason}`
   - `AdjustmentMutationResponse`：`{adjustment: AdjustmentItem}`
2. **端点清单（3 条路径 / 4 个操作）**：
   - `GET /api/v1/adjustments`（查询参数：`month: YearMonth | None = None`, `shopId: Identifier | None = None`, `employeeId: Identifier | None = None`, `nature: AdjustmentNature | None = None`, `includeVoided: bool = False`）→ `AdjustmentsListResponse`
   - `POST /api/v1/adjustments`（`201`，需 `X-CSRF-Token` + **必填 `X-Request-Id`**）→ `AdjustmentMutationResponse`
   - `PATCH /api/v1/adjustments/{id}`（需 `X-CSRF-Token` + **必填 `X-Request-Id`**）→ `AdjustmentMutationResponse`
   - `POST /api/v1/adjustments/{id}/void`（需 `X-CSRF-Token` + **必填 `X-Request-Id`**）→ `AdjustmentMutationResponse`

#### 模块 E：月度工资确认、公布、唯一补差状态机、线下发放与员工脱敏查薪（`schemas/wages.py` + `api/v1/wages.py`）
1. **核心契约模型**：
   - `StatementKind(StrEnum)`：`ORIGINAL = "original"`, `DIFFERENCE = "difference"`
   - `StatementStatus(StrEnum)`：`PENDING = "pending"`, `STALE = "stale"`, `PUBLISHED = "published"`, `CANCELLED = "cancelled"`
   - `PaymentMethod(StrEnum)`：`BANK = "bank"`, `WECHAT = "wechat"`, `ALIPAY = "alipay"`, `CASH = "cash"`, `OTHER = "other"`
   - `ConfirmWageOutcome(StrEnum)`：
     - `CREATED_ORIGINAL = "created_original"`
     - `CREATED_DIFFERENCE = "created_difference"`
     - `REFRESHED_ORIGINAL = "refreshed_original"`
     - `REFRESHED_DIFFERENCE = "refreshed_difference"`
     - `CANCELLED_ZERO_DIFFERENCE = "cancelled_zero_difference"`
   - **员工严格脱敏模型（红线 1 & PRD 4.M12：严禁含任何公式、班次明细、奖惩明细、提成比例、发放记录！）**：
     - `EmployeeMonthlyWageItem`：`{month: YearMonth, totalAmountCents: SignedCents, lastPublishedAt: IsoTimestamp | None}`
     - `EmployeeWagesResponse`：`{role: Literal["employee"] = "employee", items: list[EmployeeMonthlyWageItem]}`
   - **店长完整结算模型**：
     - `WageStatementBrief`：`{id: int, revision: int, kind: StatementKind, status: StatementStatus, isStale: bool, amountCents: SignedCents, targetTotalCents: SignedCents, version: Version, createdAt: IsoTimestamp}`
     - `WagePaymentItem`：`{id: int, statementId: int, amountCents: PositiveCents, paidOn: IsoDate, method: PaymentMethod, note: str, actorName: str, createdAt: IsoTimestamp, voided: bool, voidedAt: IsoTimestamp | None}`
     - `SettlementEventItem`：`{id: int, action: str, actorName: str, reason: str, createdAt: IsoTimestamp, before: dict[str, Any] | None, after: dict[str, Any]}`
     - `WageStatementItem`：`{id: int, employeeId: Identifier, month: YearMonth, revision: int, kind: StatementKind, status: StatementStatus, isStale: bool, baseStatementId: int | None, amountCents: SignedCents, targetTotalCents: SignedCents, sourceHash: str, paidCents: Cents, remainingCents: SignedCents, recoveryRequired: bool, version: Version, actorName: str, reason: str, createdAt: IsoTimestamp, publishedAt: IsoTimestamp | None, cancelledAt: IsoTimestamp | None, snapshot: dict[str, Any], payments: list[WagePaymentItem], history: list[SettlementEventItem]}`
     - `WageShiftUnitItem`：`{shiftId: Identifier, date: IsoDate, slot: ShiftKey, shopIds: list[Identifier], shopNames: list[str], revision: int | None, amountCents: SignedCents | None, shopAmounts: dict[Identifier, SignedCents | None], stale: bool, issues: list[str]}`
     - `ManagerEmployeeWageRow`：
       - `employeeId: Identifier`, `employeeName: str`, `employeeStatus: UserStatus`
       - `shiftCount: int`, `readyShiftCount: int`, `missingShiftCount: int`, `staleShiftCount: int`
       - `shiftCommissionCents: SignedCents`
       - `bonusCents: Cents`, `deductionCents: Cents`, `netAdjustmentCents: SignedCents`, `adjustmentCount: int`
       - `latestTotalCents: SignedCents`
       - `sourceHash: str`, `issues: list[str]`, `canConfirmOrRefresh: bool`
       - `hasPublished: bool`, `publishedTotalCents: SignedCents`, `lastPublishedTargetCents: SignedCents | None`
       - `proposedDiffCents: SignedCents`, `hasUnconfirmedDiff: bool`
       - `latestRevision: int`
       - `pendingStatement: WageStatementBrief | None`
       - `paidCents: Cents`, `positiveRemainingCents: Cents`, `negativeRecoveryCents: SignedCents`
     - `ManagerWagesMonthSummary`：`{latestTotalCents: SignedCents, publishedTotalCents: SignedCents, paidTotalCents: Cents, positiveRemainingCents: Cents, negativeRecoveryCents: SignedCents, pendingCount: int, stalePendingCount: int, unconfirmedDiffCount: int}`
     - `ManagerWagesOverviewResponse`：`{role: Literal["manager"] = "manager", month: YearMonth, summary: ManagerWagesMonthSummary, items: list[ManagerEmployeeWageRow]}`
     - `WagesOverviewResponse = Annotated[EmployeeWagesResponse | ManagerWagesOverviewResponse, Field(discriminator="role")]`
     - `ManagerEmployeeWageDetailResponse`：
       - `employeeId: Identifier`, `employeeName: str`, `employeeStatus: UserStatus`, `month: YearMonth`
       - `shifts: list[WageShiftUnitItem]`
       - `adjustments: list[AdjustmentItem]`
       - `shiftCommissionCents: SignedCents`, `bonusCents: Cents`, `deductionCents: Cents`, `netAdjustmentCents: SignedCents`, `latestTotalCents: SignedCents`
       - `sourceHash: str`, `issues: list[str]`, `canConfirmOrRefresh: bool`
       - `latestRevision: int`, `baseStatementId: int | None`, `lastPublishedTargetCents: SignedCents | None`
       - `proposedDiffCents: SignedCents`, `hasUnconfirmedDiff: bool`
       - `pendingStatementId: int | None`, `pendingIsStale: bool`
       - `publishedTotalCents: SignedCents`, `paidCents: Cents`, `positiveRemainingCents: Cents`, `negativeRecoveryCents: SignedCents`
       - `statements: list[WageStatementItem]`
     - `ConfirmWageStatementRequest`：
       - `employeeId: Identifier`
       - `month: YearMonth`
       - `sourceHash: Annotated[str, Field(min_length=16, max_length=128)]`
       - `latestRevision: Annotated[int, Field(strict=True, ge=0)]`
       - `expectedPendingId: Annotated[int, Field(strict=True, ge=1)] | None = None`
       - `expectedPendingVersion: Version | None = None`
       - `reason: M2Reason`
       - `model_validator`：`expectedPendingId` 与 `expectedPendingVersion` 必须同时为 `None` 或同时非 `None`（否则 `422 VALIDATION_ERROR`）。
     - `ConfirmWageStatementResponse`：`{outcome: ConfirmWageOutcome, cancelledStatementId: int | None, statement: WageStatementItem | None, detail: ManagerEmployeeWageDetailResponse}`
     - `WageStatementActionRequest`：`{version: Version, reason: M2Reason}`
     - `CreateWagePaymentRequest`：`{version: Version, amountCents: PositiveCents, paidOn: IsoDate, method: PaymentMethod, note: Annotated[str, Field(max_length=500)] = "", reason: M2Reason}`
     - `VoidWagePaymentRequest`：`{version: Version, reason: M2Reason}`
     - `WageStatementMutationResponse`：`{statement: WageStatementItem, detail: ManagerEmployeeWageDetailResponse}`
2. **端点清单（7 条路径 / 7 个操作）**：
   - `GET /api/v1/wages`（登录 `approved` 可调；查询参数：`month: YearMonth | None = None`；响应 `WagesOverviewResponse` 按 `role` 判别联合）
   - `GET /api/v1/wages/{month}/employees/{employeeId}`（仅 `manager`；Path 校验 `month: YearMonth`）→ `ManagerEmployeeWageDetailResponse`
   - `POST /api/v1/wages/confirm`（仅 `manager`，需 `X-CSRF-Token` + **必填 `X-Request-Id`**）→ `ConfirmWageStatementResponse`
   - `POST /api/v1/wages/statements/{id}/publish`（仅 `manager`，Path `id: int >= 1`，需 `X-CSRF-Token` + **必填 `X-Request-Id`**）→ `WageStatementMutationResponse`
   - `POST /api/v1/wages/statements/{id}/cancel`（仅 `manager`，Path `id: int >= 1`，需 `X-CSRF-Token` + **必填 `X-Request-Id`**）→ `WageStatementMutationResponse`
   - `POST /api/v1/wages/statements/{id}/payments`（`201`，仅 `manager`，Path `id: int >= 1`，需 `X-CSRF-Token` + **必填 `X-Request-Id`**）→ `WageStatementMutationResponse`
   - `POST /api/v1/wages/statements/{id}/payments/{paymentId}/void`（仅 `manager`，Path `id: int >= 1, paymentId: int >= 1`，需 `X-CSRF-Token` + **必填 `X-Request-Id`**）→ `WageStatementMutationResponse`

### 2.4 OpenAPI 导出与契约测试套件更新
1. 更新 `scripts/export_openapi.py`：默认导出 `backend/openapi/m4.json`（**严禁修改或覆盖 `backend/openapi/m1.json`、`backend/openapi/m2.json`、`backend/openapi/m3.json`**！）。更新 `backend/tests/api/test_openapi_export.py` 断言默认导出 `m4.json` 且保留 `m1.json`、`m2.json`、`m3.json` 原字节完全不变。
2. 更新 `backend/tests/api/test_openapi.py` 并新增 `backend/tests/api/test_m4_contracts.py`：
   - 验证 M1 + M2 + M3 + M4 全部路径齐全（共 **78 条路径 / 88 个操作**），`info.title == "PayDesk M4 API"`, `info.version == "4.0.0"`；
   - 验证所有写接口均要求 `X-CSRF-Token`；
   - 验证 M4 全部 15 个状态变更写接口（`PUT /shifts/{shiftId}/reviews/shops/{shopId}`、`POST /business-entries/{entryId}/review`、`POST /formulas`、`POST /formulas/{id}/set-default`、`POST /formulas/{id}/archive`、`PUT /shifts/{shiftId}/payroll/inputs`、`POST /shifts/{shiftId}/payroll/snapshots`、`POST /adjustments`、`PATCH /adjustments/{id}`、`POST /adjustments/{id}/void`、`POST /wages/confirm`、`POST /wages/statements/{id}/publish`、`POST /wages/statements/{id}/cancel`、`POST /wages/statements/{id}/payments`、`POST /wages/statements/{id}/payments/{paymentId}/void`）均要求 Header `X-Request-Id`，而无状态试算 `POST /formulas/evaluate` 仅要求 `X-CSRF-Token` 不要求 `X-Request-Id`，且所有 JSON Schema 不含 `requestId`；
   - 验证 `GET /api/v1/wages` 发布带 `role` `discriminator` 的联合契约，且 `EmployeeMonthlyWageItem` 仅含 `{month, totalAmountCents, lastPublishedAt}`，绝不含任何明细/公式/提成/发放字段；
   - 验证 M4 全部 16 个新增错误码及 HTTP 状态码映射准确；
   - 验证全量 Schema 不含 `email`、`Role` 仅 `manager|employee`、无浮点金额属性名（如 `startAmount`、`endAmount`、`ratePercent`、`adAmount`）；
   - 验证 M4 全部新端点：未登录返回 `401 AUTH_REQUIRED`、缺 CSRF 返回 `403 CSRF_INVALID`、普通员工访问全部 24 个店长专属操作均返回 `403 FORBIDDEN`、员工与店长访问 `GET /api/v1/wages` 及店长访问其余端点在参数合法时返回 `501 NOT_IMPLEMENTED`。
3. 新增 `backend/tests/api/test_m4_r2_skeleton.py`：使用 `@pytest.mark.skip(reason="M4-R2")` 编写覆盖 M4 全部核心验收场景的测试骨架（至少 26 个测试函数，必须覆盖：
   - 店长核对：按日概览就绪进度、保存核对草稿与确认核对、缺少上下班任一凭证截图禁 `confirm`（`409 REVIEW_INCOMPLETE`）、凭证修订后携带旧 `proofVersions` 提交核对拦截（`409 REVIEW_PROOF_STALE`）、逐笔确认/退回分类业务、M3 修改已核对凭证/业务后核对工作台自动显示失效回退 `pending`；
   - 自定义公式 AST 引擎：标准变量与全部中英文别名求值、`ROUND/MIN/MAX/ABS/IF`（大小写不敏感）与比较运算、除 0 安全返回 0、`ROUND_HALF_UP`（`ROUND(-1.125, 2) -> -113` 分）与 `LEGACY_JS_ROUND`（`ROUND(-1.125, 2) -> -112` 分）精度核对、未知变量/括号缺失/超长/超深 AST/超大 `ROUND` 精度参数防 DoS 拦截 `422 FORMULA_INVALID`、新建/克隆版本递增、切换默认公式、默认公式禁归档 `409 FORMULA_DEFAULT_PROTECTED`、在线试算与正式落库算薪 100% 零分差；
   - 跨店逐店算薪与冻结：**两店各 1000 元业绩、70% 提成、各扣 20 元投流 = `136000` 分（1360.00 元）标准算例**、同班不同门店不同提成比例/投流费/自定义公式独立核算汇总、保留负工资、未核对完成拦截 `409 PAYROLL_NOT_READY`、员工改提成/门店改默认/切换默认公式绝不篡改已生成快照且不误标 `stale`、上游改凭证/业务后排班周表 `wageDisplay.stale` 自动变 `True`；
   - 奖惩 CRUD：4 种类型与奖金/扣款增改软作废、自动冻结 `empNameSnapshot`（员工后续改名不影响既有快照）、已作废或 `legacy_locked=1` 禁止修改 `409 ADJUSTMENT_LOCKED`、按月自动汇入月度应发总额；
   - 月度工资唯一补差状态机与员工隐私：**完整跑通 PRD 闭环「确认并公布 1000 元 → 加 100 元奖金生成 `+100` `pending` 补差单 → 公布前把奖金改为 200 元触发原补差单标 `stale` 且直接 `publish` 被 `409 WAGE_STATEMENT_STALE` 拦截 → 刷新待公布单单事务撤销旧单并生成唯一 `+200` `pending` 补差单 → 作废该 200 元奖金恢复 1000 元后再次刷新仅撤销旧单且不生成 0 元补差单」**、正数工资单分次线下发放与作废、超额发放拦截 `409 WAGE_PAYMENT_EXCEEDED`、负补差单标待回收禁正向发放 `409 WAGE_PAYMENT_INVALID`、已公布工资单同步写入 `wages` 并通过 `diagnostics.inspect()` 校验、员工查询 `GET /api/v1/wages` 仅见已公布月度总额且未公布单据与一切明细/公式/比例/发放流水零泄露）。

## 3. 完成标准（声称完成前必须逐条实跑并在报告中贴出真实输出）
1. `.\backend\.venv\Scripts\python.exe -m pytest backend/tests -q` → 既有 929 用例 + 新增迁移/M4契约测试全部 `passed`，仅 `test_m4_r2_skeleton.py`（及历史遗留若有的 R2 skeleton，检查当前实际状态）符合预期，`0 failed`！
2. `.\backend\.venv\Scripts\python.exe scripts/export_openapi.py` 成功生成 `backend/openapi/m4.json`，且 `git diff backend/openapi/m1.json backend/openapi/m2.json backend/openapi/m3.json` 完全为空。
3. 在 `backend/app` 下扫描 `eval\(|exec\(` 结果为 0。
4. 只读保护目录 SHA-256 基线校验通过（`Readonly violations: 0`）。
5. `git status --short` 确认仅修改/新增了 `backend/` 与 `scripts/` 下的文件。

## 4. 最终报告格式（中文）
1. 迁移 `0006` 设计说明与新增表/索引清单
2. M4 新增 16 个错误码汇总
3. M4 五大模块共 23 条路径 / 25 个操作 REST 契约汇总表
4. 5 条完成标准的实跑输出摘要
5. 给 Round 2 前后端并行实现的衔接注意事项
