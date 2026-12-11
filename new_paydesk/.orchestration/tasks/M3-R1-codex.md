# 任务卡 M3-R1-codex：M3 数据库迁移 + 当班打卡/两层权限/防伪凭证/分类业务/分店群聊 REST 契约与测试骨架

你是 PayDesk（租号店管家在线版）项目的**后端 & 迁移 & 压测工程师**。总控将逐行审查你的 Git Diff，违反任一红线将直接打回。
工作目录：`D:\Agent_project\chatgpt\PayDesk\new_paydesk`（Windows + PowerShell）。

## 0. 必须先读（唯一事实来源）
1. `docs/01-PRD产品需求文档.md`（v1.3 定稿版）——重点：第 2 章权限矩阵、第 3.2/3.3 节端侧路由、第 4 章 M5（上班入口与两层权限分层）/ M6（上下班凭证上传）/ M7（分类业务录入与双归属）/ M8（分店业务群聊）、第 5 章核心铁律。
2. `docs/02-系统设计方案与实施方法.md`（v1.3 定稿版）——重点：4.1 请求体限制、4.2 权限分层实现（`can_access_shop_window` vs `can_access_own_artifact`）、4.3 真实上班状态与排班锁定解耦、4.4 幂等 `requestId` 生命周期、5.2 `proof-files/` 存储与备份一致性。
3. `docs/03-项目交接与续跑总控手册.md`——重点：1.4 七条不可违背红线、4.1 后端已就绪基础设施、7.1~7.2 M3 五轮执行蓝图。
4. 仓库内已有代码：
   - `backend/app/main.py`、`backend/app/core/config.py`、`backend/app/core/errors.py`、`backend/app/core/idempotency.py`、`backend/M2-idempotency.md`
   - `backend/app/api/v1/`、`backend/app/schemas/`、`backend/migrations/0001..0004*.sql`
   - 原 `portal/` 承接模块：`backend/app/domain/{handoff,proofs,business,chat,review,diagnostics,backup}.py` 及 `backend/tests/legacy/test_portal_{handoff,proofs,business,chat}.py`。
5. **只读红线目录（严禁任何修改/写入临时文件）**：
   - `D:\Agent_project\chatgpt\PayDesk\本地工资计算器`
   - `d:\xwechat_files\wxid_jarzw1rf98f322_12b3\msg\file\2026-11\租号店管家_备份_2026-11-30.json`

## 1. 技能与硬性约束
- 必须使用 skills：`superpowers:writing-plans`、`superpowers:test-driven-development`、`superpowers:verification-before-completion`（遇到问题用 `superpowers:systematic-debugging`）。可用 MCP `context7`。
- **严禁**使用任何 `vercel:*`、`supabase:*`、`stripe` 相关技能或依赖。
- **只允许写入**：`backend/`、`scripts/`。严禁修改 `frontend/`、`docs/`、`.orchestration/`、`backend/legacy_harness/`、`backend/openapi/m1.json`、`backend/openapi/m2.json`（保留 M1、M2 历史契约快照零改动，新增导出 `backend/openapi/m3.json`）。
- **严禁执行 `git commit` 或 `git tag`**（总控审查通过后统一提交并打 `contract-m3` 标签）。
- **Python 环境铁律**：必须统一使用 `D:\Agent_project\chatgpt\PayDesk\new_paydesk\backend\.venv\Scripts\python.exe`（Python 3.12.10），严禁用系统默认 `python`（3.13）。
- 严禁在 `backend/app/` 中出现 `eval(` 或 `exec(`。
- **金额与字段铁律**：金额一律整数「分」（`*_cents` / `amountCents`，严禁像旧版 `business.py` 那样返回浮点元 `amount`！），JSON 字段统一 `camelCase`（继承 `ContractModel`），数据库字段统一 `snake_case`。
- **既有 M1 + M2 全量 668 个测试必须继续 100% 通过，零回退！**

## 2. 本轮交付内容（Round 1 = SQL 迁移 + 配置与请求体防护加固 + Pydantic v2 契约 + 501 占位路由 + OpenAPI 导出 + R2 测试骨架）

### 2.1 数据库迁移：`backend/migrations/0005_m3_handoff_proofs_business_chat.sql`
在不破坏 `0001..0004` 既有表结构、外键完整性与 `diagnostics.py`/`backup.py` 约定的前提下，补齐 M3 两层权限查询、内容哈希去重、双归属业务与分店群聊游标所需的索引（每条 SQL 以分号结尾，兼容 `app/core/migrate.py`）：
1. `work_entries`：
   - 新增 `work_entries_shop_employee_id ON work_entries(shop_id, employee_id, id DESC)`（加速每店最近 4 位不同员工 `GROUP BY employee_id ORDER BY MAX(id) DESC LIMIT 4` 查询）；
   - 新增 `work_entries_entered_at ON work_entries(entered_at DESC, id DESC)`（加速 `business` 的 `window_targets` 窗口归属查询）。
2. `proof_files`：
   - 新增 `proof_files_context_hash ON proof_files(shift_id, shop_id, phase, uploader_id, content_hash)`（支撑按上下文 + SHA-256 去重）；
   - 新增 `proof_files_content_hash ON proof_files(content_hash)`。
3. `proofs` & `proof_versions`：
   - 新增 `proofs_submitter_submitted ON proofs(submitter_id, first_submitted_at DESC, id)`（支撑第 2 层本人关联凭证查询）；
   - 新增 `proofs_shop_submitted ON proofs(shop_id, first_submitted_at DESC, id)`；
   - 新增 `proof_versions_proof_id ON proof_versions(proof_id, id DESC)`。
4. `business_entries` & `business_versions`：
   - 新增 `business_entries_source_shift ON business_entries(source_shift_id, first_submitted_at DESC, id)`；
   - 新增 `business_entries_target_shift ON business_entries(target_shift_id, first_submitted_at DESC, id)`；
   - 新增 `business_entries_submitter ON business_entries(submitter_id, first_submitted_at DESC, id)`；
   - 新增 `business_entries_shop_submitted ON business_entries(shop_id, first_submitted_at DESC, id)`；
   - 新增 `business_versions_entry_id ON business_versions(entry_id, id DESC)`。
5. `chat_files` & `chat_messages`：
   - 新增 `chat_files_shop_uploader_hash ON chat_files(shop_id, uploader_id, content_hash)`（支撑聊天图片 SHA-256 去重）；
   - 新增 `chat_messages_date_id ON chat_messages(date, id DESC)`（加速跨店 `"all"` 视图按日期游标分页）。
6. 在 `backend/tests/api/test_migrations.py` 中扩展迁移测试：验证 `0001..0005` 空库与含数据升级成功、重跑幂等返回 `[]`、`PRAGMA foreign_key_check` 零违规、新增核心索引均已就位。

### 2.2 配置路径与 `RequestBodyLimitMiddleware` 精准收口（`config.py` + `main.py` + `errors.py`）
1. **`Settings.proof_dir`（`backend/app/core/config.py`）**：
   - 新增只读属性 `@property def proof_dir(self) -> Path: return self.db_path.parent / "proof-files"`（与 `domain/backup.py` 和 `domain/diagnostics.py` 的 `db_path.parent / 'proof-files'` 保持 100% 同构！）。
2. **`ErrorCode` 与 `ERROR_STATUS` 扩展（`backend/app/core/errors.py`）**：
   - 新增以下稳定错误码：
     - `SHOP_WINDOW_FORBIDDEN = "SHOP_WINDOW_FORBIDDEN"` → `403`（员工不在该店 `work_entries` 最近 4 位不同员工窗口内，拒绝访问同店他人当班记录、他人凭证/业务图片或分店群聊；前端群聊据此自动清空已退出窗口门店的本地消息缓存）
     - `ARTIFACT_EDIT_EXPIRED = "ARTIFACT_EDIT_EXPIRED"` → `403`（首次提交已满 24 小时，员工不可再修改，需店长修改）
     - `WORK_ENTRY_OUT_OF_WINDOW = "WORK_ENTRY_OUT_OF_WINDOW"` → `409`（当前不在本班开始至结束时段内、排班已取消或所选店铺已停用，禁止点击上班）
     - `PROOF_CONFLICT = "PROOF_CONFLICT"` → `409`（排班已取消或凭证状态冲突）
     - `BUSINESS_CONFLICT = "BUSINESS_CONFLICT"` → `409`（原/目标排班已取消、`window` 归属窗口已变化或无可用实际上班归属窗口）
     - `CHAT_READ_ONLY = "CHAT_READ_ONLY"` → `409`（店铺已停用或历史日期消息只读，禁止发送或上传）
     - `INVALID_IMAGE = "INVALID_IMAGE"` → `422`（图片为空、超过 8 MiB、非真实 PNG/JPEG/WebP、损坏或超过 20,000,000 像素解压炸弹）
3. **`RequestBodyLimitMiddleware` 收口加固（`backend/app/main.py` + `test_m2_request_body_limit.py`）**：
   - 仅允许以下 **3 条 M3 图片上传路由**接收 `multipart/form-data`：`{"/api/v1/proofs/upload", "/api/v1/business-entries/upload", "/api/v1/chat/upload"}`，且对这 3 条路由同样实施 **`10 MiB`（`10 * 1024 * 1024` 字节）流式读取上限**（超出立即返回 `422 INVALID_IMAGE` 或 `422 VALIDATION_ERROR`，绝不让超大多部分流式请求打爆 2GB 内存或临时盘）；
   - 其他所有 `/api/v1/*` 路由（无论是否伪造 `Content-Type: multipart/form-data`）一律严格执行 `1 MiB`（`1_048_576` 字节）流式上限！
   - 更新 `create_app` 的 `title="PayDesk M3 API"`, `version="3.0.0"` 与描述说明。

### 2.3 M3 四大模块 REST API 契约与 501 占位路由
在 `backend/app/schemas/` 与 `backend/app/api/v1/` 下新增 4 个模块（`handoff`, `proofs`, `business`, `chat`），挂载进 `app/api/v1/__init__.py`。
**R1 占位规范**：本轮路由先完整执行会话鉴权（`session_contract`）、角色边界（如 `employee_contract`）、CSRF 校验（`csrf_contract`）、幂等头校验（`request_id_contract`）及 Path/Query/Body/Form 参数校验，通过后统一抛出 `AppError("NOT_IMPLEMENTED", 501, "M3-R2 实现")`。

#### 模块 A：点击上班与当班工作台（`schemas/handoff.py` + `api/v1/handoff.py`）
1. **数据契约要点**：
   - `RecentWindowMember`：`{employeeId: Identifier, employeeName: str, position: int (1..4)}`
   - `EmployeeShopWindowItem`：`{shopId: Identifier, shopName: str, shopStatus: ShopStatus, inRecentWindow: bool, recentEmployees: list[RecentWindowMember]}`（隐私铁律：当 `inRecentWindow=False` 时，`employee` 端 `recentEmployees` 必须返回空数组 `[]`，不泄露未授权分店的近期上班名单！）
   - `ManagerShopWindowItem`：`{shopId: Identifier, shopName: str, shopStatus: ShopStatus, inRecentWindow: Literal[True], recentEmployees: list[RecentWindowMember]}`
   - `EmployeeHandoffShiftItem`（扩展 `EmployeeScheduleItem`）：额外包含 `startedShopIds: list[Identifier]`、`canStartWork: bool`（**绝不含任何工资或提成字段**）。
   - `ManagerHandoffShiftItem`（扩展 `ManagerScheduleItem`）：额外包含 `startedShopIds: list[Identifier]`、`canStartWork: Literal[False]`。
   - `ShiftBrief`（供业务归属/交接摘要使用，严格脱敏）：`{id: Identifier, date: str, slot: ShiftKey, employeeId: Identifier, employeeName: str, shopIds: list[Identifier], shopNames: list[str], status: Literal["active", "cancelled", "historical"], startsAt: str, endsAt: str}`。
   - `HandoffShiftBundle`：`{shift: EmployeeScheduleItem, proofs: list[ProofItem], businessEntries: list[BusinessEntryItem], canOpenShiftDetails: bool}`。
2. **端点清单**：
   - `GET /api/v1/handoff/workspace`（登录 `approved` 可调）：
     - 响应：`Annotated[EmployeeHandoffWorkspaceResponse | ManagerHandoffWorkspaceResponse, Field(discriminator="role")]`（含 `role`、`serverNowEpochMs: int`、`serverNowIso: str`、`todayBeijing: str`、`shifts`、`windowShops`）。
   - `POST /api/v1/handoff/check-in`（**仅 `employee`**，需 `X-CSRF-Token` + **必填 `X-Request-Id`**）：
     - 请求：`WorkCheckInRequest {shiftId: Identifier, shopIds: list[Identifier] (1..100 不重复)}`
     - 响应：`WorkCheckInResponse {shift: EmployeeScheduleItem, checkedInShopIds: list[Identifier], windowShopIds: list[Identifier]}`
   - `GET /api/v1/handoff/records`（登录 `approved` 可调）：
     - 查询参数：`date: str | None = None`（`YYYY-MM-DD`，默认北京时间今日）、`shopId: Identifier | None = None`。
     - 契约说明（两层权限融合）：返回该日期下当前用户有权查看的当班记录包 `HandoffRecordsResponse {role: Role, date: str, serverNowEpochMs: int, windowShopIds: list[Identifier], windowShops: list[EmployeeShopWindowItem | ManagerShopWindowItem], bundles: list[HandoffShiftBundle]}`（可做 `EmployeeHandoffRecordsResponse | ManagerHandoffRecordsResponse` 按 `role` 判别联合）。R2 实现时：员工即使被挤出所有门店最近 4 人窗口，仍可在不指定未授权他人门店时正常返回本人排班、本人提交凭证/业务及归属本人的业务；若显式指定 `shopId` 且既不在该店最近 4 人窗口内又在该店当日无本人关联记录，则返回 `403 SHOP_WINDOW_FORBIDDEN`。

#### 模块 B：上下班防伪凭证与受保护读图（`schemas/proofs.py` + `api/v1/proofs.py`）
1. **数据契约要点**：
   - `ProofPhase(StrEnum)`：`START = "start"`, `END = "end"`
   - `ReviewCheckStatus(StrEnum)`：`PENDING = "pending"`, `CONFIRMED = "confirmed"`
   - `UploadedFileResponse`：`{fileId: Identifier, contentType: Literal["image/png", "image/jpeg", "image/webp"], sizeBytes: int (ge=1, le=8_388_608), contentHash: str (64 hex)}`
   - `ProofVersionItem`：`{actorName: str, reason: str, createdAt: str, before: dict[str, Any] | None, after: dict[str, Any]}`
   - `ProofItem`：`{id: Identifier, shiftId: Identifier, shopId: Identifier, shopName: str, phase: ProofPhase, submitterId: Identifier, submitterName: str, mainFileId: Identifier, extraFileIds: list[Identifier], note: str, firstSubmittedAt: str, editExpiresAt: str, updatedAt: str, version: int, checkedStatus: ReviewCheckStatus, canEdit: bool, history: list[ProofVersionItem]}`
2. **端点清单**：
   - `GET /api/v1/shifts/{shiftId}/proofs`（登录 `approved` 可调）：
     - 响应：`ShiftProofsResponse {shift: EmployeeScheduleItem, serverNowEpochMs: int, items: list[ProofItem]}`
   - `POST /api/v1/proofs/upload`（登录 `approved` 可调，`201`，`multipart/form-data`，需 `X-CSRF-Token`）：
     - Form 字段：`shiftId: Annotated[str, Form(min_length=1, max_length=128)]`、`shopId: Annotated[str, Form(min_length=1, max_length=128)]`、`phase: Annotated[ProofPhase, Form()]`、`file: Annotated[UploadFile, File(...)]`
     - 响应：`UploadedFileResponse`
   - `POST /api/v1/proofs/save-batch`（登录 `approved` 可调，需 `X-CSRF-Token` + **必填 `X-Request-Id`**）：
     - 请求：`SaveProofBatchRequest`：
       - `shiftId: Identifier`
       - `phase: ProofPhase`
       - `items: list[SaveProofShopItem]`（`min_length=1, max_length=50`，校验 `shopId` 互不重复；每项含 `shopId: Identifier`、`version: int (strict=True, ge=0)`、`mainFileId: Identifier`、`extraFileIds: list[Identifier] (max_length=3，主图与补图互不重复)`、`note: str = "" (max_length=2000)`、`reason: str = "" (max_length=500；当 version >= 1 时必填非空白)`）
     - 响应：`SaveProofBatchResponse {proofs: list[ProofItem]}`
   - `GET /api/v1/proofs/files/{fileId}`（登录 `approved` 可调）：
     - OpenAPI `responses` 声明 `200` 二进制图片流（`image/png`, `image/jpeg`, `image/webp`）及响应头 `Cache-Control: private, no-store`、`X-Content-Type-Options: nosniff`，不走默认 JSON `response_model`。

#### 模块 C：6 类分类业务与双归属（`schemas/business.py` + `api/v1/business.py`）
1. **数据契约要点**：
   - `BusinessType(StrEnum)`：`REFUND = "refund"`, `TRANSFER = "transfer"`, `USED_DEPOSIT = "usedDeposit"`, `DEPOSIT = "deposit"`, `COST = "cost"`, `AFTER_SALES = "afterSales"`
   - `AttributionMode(StrEnum)`：`WINDOW = "window"`, `MANUAL = "manual"`
   - `PositiveCents = Annotated[int, Field(strict=True, gt=0, le=99_999_999_999, description="正整数分，严禁 0、负数或小数")]`
   - `BusinessEntryId = Annotated[str, Path/Field(min_length=16, max_length=80, pattern=r"^[A-Za-z0-9_-]{16,80}$")]`
   - `BusinessVersionItem`：`{actorName: str, reason: str, createdAt: str, before: dict[str, Any] | None, after: dict[str, Any]}`
   - `BusinessEntryItem`：`{id: str, attributionMode: AttributionMode, sourceShiftId: Identifier, targetShiftId: Identifier, sourceShift: ShiftBrief, targetShift: ShiftBrief, shopId: Identifier, shopName: str, submitterId: Identifier, submitterName: str, type: BusinessType, typeLabel: str, formulaModule: str, amountCents: PositiveCents, occurredAt: str, fileIds: list[Identifier], note: str, firstSubmittedAt: str, editExpiresAt: str, updatedAt: str, version: int, checkedStatus: ReviewCheckStatus, canEdit: bool, history: list[BusinessVersionItem]}`
2. **端点清单**：
   - `GET /api/v1/shifts/{shiftId}/business-entries`（登录 `approved` 可调）：
     - 响应：`ShiftBusinessEntriesResponse {shift: EmployeeScheduleItem, defaultShopIds: list[Identifier], serverNowEpochMs: int, items: list[BusinessEntryItem]}`
   - `GET /api/v1/shifts/{shiftId}/business-targets`（登录 `approved` 可调）：
     - 查询参数：`shopId: Identifier`（必填）、`date: str`（必填 `YYYY-MM-DD`）、`entryId: str | None = None`（可选 `^[A-Za-z0-9_-]{16,80}$`）
     - 响应：`BusinessTargetsResponse {date: str, attributionAt: str, windowShifts: list[ShiftBrief], dateShifts: list[ShiftBrief]}`
   - `POST /api/v1/business-entries/upload`（登录 `approved` 可调，`201`，`multipart/form-data`，需 `X-CSRF-Token`）：
     - Form 字段：`entryId: Annotated[str, Form(min_length=16, max_length=80, pattern=r"^[A-Za-z0-9_-]{16,80}$")]`、`sourceShiftId: Annotated[str, Form(min_length=1, max_length=128)]`、`shopId: Annotated[str, Form(min_length=1, max_length=128)]`、`file: Annotated[UploadFile, File(...)]`
     - 响应：`UploadedFileResponse`
   - `PUT /api/v1/business-entries/{entryId}`（登录 `approved` 可调，需 `X-CSRF-Token` + **必填 `X-Request-Id`**）：
     - 请求：`SaveBusinessEntryRequest`：
       - `version: int`（`strict=True, ge=0`；`0` 表示新建，`>=1` 表示修改）
       - `sourceShiftId: Identifier`
       - `shopId: Identifier`
       - `type: BusinessType`
       - `amountCents: PositiveCents`
       - `occurredAt: str`（必填带时区的 ISO8601 时间字符串，校验非 naive 并统一规范化为北京时间 `+08:00`）
       - `attributionMode: AttributionMode`
       - `targetEmployeeId: Identifier | None = None`（当 `attributionMode == "window"` 时必填非空）
       - `targetShiftId: Identifier`
       - `fileIds: list[Identifier]`（`min_length=1, max_length=3`，互不重复）
       - `note: str = ""`（`max_length=2000`）
       - `reason: str = ""`（`max_length=500`；当 `version >= 1` 修改已有记录时必填 `1..500` 非空白）
     - 响应：`SaveBusinessEntryResponse {entry: BusinessEntryItem}`
   - `GET /api/v1/business-entries/files/{fileId}`（登录 `approved` 可调）：
     - OpenAPI `responses` 声明 `200` 二进制图片流与 `Cache-Control: private, no-store`、`X-Content-Type-Options: nosniff`。

#### 模块 D：分店业务群聊（`schemas/chat.py` + `api/v1/chat.py`）
1. **数据契约要点**：
   - `ChatShopItem`：`{shopId: Identifier, shopName: str, status: ShopStatus, canSend: bool, recentMemberCount: int}`
   - `ChatMessageItem`：`{id: int, shopId: Identifier, shopName: str, senderId: Identifier, senderName: str, senderRole: Role, text: str, fileIds: list[Identifier], date: str, createdAt: str}`
2. **端点清单**：
   - `GET /api/v1/chat/shops`（登录 `approved` 可调）：
     - 响应：`ChatShopsResponse {todayBeijing: str, serverNowEpochMs: int, items: list[ChatShopItem]}`
   - `GET /api/v1/chat/messages`（登录 `approved` 可调）：
     - 查询参数：`shopId: str = "all"`（`"all"` 或具体门店 ID，`min_length=1, max_length=128`）、`date: str | None = None`（`YYYY-MM-DD`，默认北京时间今日）、`q: str | None = None`（`max_length=200`）、`after: int | None = None`（`ge=1`）、`before: int | None = None`（`ge=1`；若同时传 `after` 和 `before` 则返回 `422 VALIDATION_ERROR`）
     - 响应：`ChatMessagesResponse {date: str, todayBeijing: str, isReadOnlyDate: bool, accessibleShopIds: list[Identifier], sendableShopIds: list[Identifier], hasMore: bool, cursor: int | None, oldestCursor: int | None, items: list[ChatMessageItem]}`
   - `POST /api/v1/chat/upload`（登录 `approved` 可调，`201`，`multipart/form-data`，需 `X-CSRF-Token`）：
     - Form 字段：`shopId: Annotated[str, Form(min_length=1, max_length=128)]`、`file: Annotated[UploadFile, File(...)]`
     - 响应：`UploadedFileResponse`
   - `POST /api/v1/chat/messages`（登录 `approved` 可调，`201`，需 `X-CSRF-Token` + **必填 `X-Request-Id`**）：
     - 请求：`SendChatMessageRequest {shopId: Identifier, text: str = "" (max_length=2000), fileIds: list[Identifier] = [] (max_length=3，互不重复；model_validator 校验 text.strip() 与 fileIds 至少一项非空)}`
     - 响应：`SendChatMessageResponse {message: ChatMessageItem}`
   - `GET /api/v1/chat/files/{fileId}`（登录 `approved` 可调）：
     - OpenAPI `responses` 声明 `200` 二进制图片流与 `Cache-Control: private, no-store`、`X-Content-Type-Options: nosniff`。

### 2.4 OpenAPI 导出与测试套件更新
1. 更新 `scripts/export_openapi.py`：默认导出 `backend/openapi/m3.json`（**严禁修改或覆盖 `backend/openapi/m1.json` 与 `backend/openapi/m2.json`**！）。更新 `backend/tests/api/test_openapi_export.py` 断言默认导出 `m3.json` 且保留 `m1.json` 和 `m2.json` 原字节不变。
2. 更新 `backend/tests/api/test_openapi.py`（并新增 `backend/tests/api/test_m3_contracts.py`）：
   - 验证 M1 + M2 + M3 全部路径齐全（共 56 个 operation）；
   - 验证所有写接口（含 3 个 `multipart/form-data` 上传接口）均要求 `X-CSRF-Token`；
   - 验证 M3 全部幂等写接口（`/handoff/check-in`、`/proofs/save-batch`、`/business-entries/{entryId}`、`/chat/messages`）均要求 Header `X-Request-Id` 且所有 JSON/Form Schema 不含 `requestId`；
   - 验证 M3 新增错误码（`SHOP_WINDOW_FORBIDDEN`、`ARTIFACT_EDIT_EXPIRED`、`WORK_ENTRY_OUT_OF_WINDOW`、`PROOF_CONFLICT`、`BUSINESS_CONFLICT`、`CHAT_READ_ONLY`、`INVALID_IMAGE`）状态码映射准确；
   - 验证全量 Schema 不含 `email`、`Role` 枚举仅 `manager|employee`、无浮点金额字段；
   - 验证 M3 新端点未登录返回 `401 AUTH_REQUIRED`、缺 CSRF 返回 `403 CSRF_INVALID`、店长调 `/handoff/check-in` 返回 `403 FORBIDDEN`、鉴权参数通过后当前返回 `501 NOT_IMPLEMENTED`。
3. 新增 `backend/tests/api/test_m3_r2_skeleton.py`：使用 `@pytest.mark.skip(reason="M3-R2")` 编写覆盖 M3 全部核心场景的测试骨架（至少 22 个测试函数，必须覆盖：
   - 本人排班时段内点击上班写入 `work_entries` 并联动 `schedules.shopCheckins`、跨零点凌晨班打卡、重复点击幂等不刷新窗口排序、非时段/停用店打卡 `409 WORK_ENTRY_OUT_OF_WINDOW`；
   - **第 5 位不同员工打卡挤出最近 4 人窗口后**：对同店他人记录、他人凭证图片、他人未归属业务图片、分店群聊读写及群聊图片立即返回 `403 SHOP_WINDOW_FORBIDDEN`；
   - **两层权限不冲突验证**：被挤出窗口后，员工对本人提交的凭证及图片、本人提交的业务及图片、他人代录但计薪归属本人的业务及图片仍返回 `200` 可查看；首次提交 24h 内提交人仍可上传修改（且修改不重置 `firstSubmittedAt`），满 24h 后修改返回 `403 ARTIFACT_EDIT_EXPIRED`；未保存的草稿图片同店窗口同事不可偷看（`403 FORBIDDEN`）；
   - Pillow 真图校验：PNG/JPEG/WebP 正常落盘并与 `diagnostics.inspect()` 100% 兼容、伪造扩展名文本/脚本拦截 `422 INVALID_IMAGE`、`> 8 MiB` 拦截、`> 20,000,000` 像素解压炸弹拦截、内容哈希去重；
   - `proofs/save-batch` 多店原子回滚、版本冲突 `409 VERSION_CONFLICT`、修改凭证自动触发 `review_shops` 失效回退 `pending`、`X-Request-Id` 同号重放与异体冲突；
   - 6 类分类业务双归属：`window` 模式冻结 `max_work_id` 与 `manual` 历史班次选择、同时锁定源/目标班次 `work_started=1`、修改已确认业务自动重置 `pending` 并记 `review_events`；
   - 分店群聊：图文发送、北京时间历史日期只读 `409 CHAT_READ_ONLY`、停用店铺只读 `409 CHAT_READ_ONLY`、`before`/`after` 游标分页与关键词搜索）。

## 3. 完成标准（声称完成前必须逐条实跑并在报告中贴出真实输出）
1. `.\backend\.venv\Scripts\python.exe -m pytest backend/tests -q` → 既有 668 用例 + 新增迁移/M3契约/请求体限制测试全部 `passed`，仅 `test_m3_r2_skeleton.py` 为 `skipped`，`0 failed`！
2. `.\backend\.venv\Scripts\python.exe scripts/export_openapi.py` 成功生成 `backend/openapi/m3.json`，且 `git diff backend/openapi/m1.json backend/openapi/m2.json` 完全为空。
3. 在 `backend/app` 下扫描 `eval\(|exec\(` 结果为 0。
4. 只读保护目录 SHA-256 基线校验通过（`Readonly violations: 0`）。
5. `git status --short` 确认仅修改/新增了 `backend/` 与 `scripts/` 下的文件。

## 4. 最终报告格式（中文）
1. 迁移 `0005` 设计说明与索引清单
2. `RequestBodyLimitMiddleware` 收口与 M3 错误码汇总
3. M3 四大模块共 17 个 REST 端点契约汇总表
4. 5 条完成标准的实跑输出摘要
5. 给 Round 2 前后端并行实现的衔接注意事项
