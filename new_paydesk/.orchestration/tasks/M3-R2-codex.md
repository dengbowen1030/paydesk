# 任务卡 M3-R2-codex：M3 当班打卡 / 两层独立权限 / Pillow 真图防伪与受保护读图 / 6 类双归属业务 / 分店群聊完整后端实现

你是 PayDesk（租号店管家在线版）项目的**后端 & 迁移 & 压测工程师**。总控将逐行审查你的 Git Diff，任何违反红线或破坏已锁定契约的行为都将直接打回。
工作目录：`D:\Agent_project\chatgpt\PayDesk\new_paydesk`（Windows + PowerShell）。

## 0. 必须先读（唯一事实来源与已锁定契约 `contract-m3`）
1. `docs/01-PRD产品需求文档.md`（v1.3 定稿版）——重点：第 2 章权限矩阵、第 4 章 M5（上班入口与两层权限分层）/ M6（上下班凭证上传）/ M7（分类业务双归属）/ M8（分店业务群聊）、第 5~6 章铁律与验收标准。
2. `docs/02-系统设计方案与实施方法.md`（v1.3 定稿版）——重点：4.2 两层权限函数拆分、4.3 真实打卡状态解耦、4.4 幂等 `requestId`、5.2 `proof-files/` 与备份诊断一致性。
3. `docs/03-项目交接与续跑总控手册.md`——重点：1.4 七条红线、7.1~7.2 M3 交付蓝图。
4. 已锁定契约（标签 `contract-m3`）：
   - `backend/openapi/m3.json`（**已锁定给前端并行生成 TS 类型，严禁改动任何已有路径、请求/响应字段名、Schema 结构或错误码枚举！同时严禁修改 `m1.json` 与 `m2.json`！**）
   - `.orchestration/plans/M3-R1-plan.md`（特别阅读其中的 `Round 2 handoff` 注意事项）
   - `backend/app/schemas/{m3_common,handoff,proofs,business,chat}.py`
   - `backend/app/api/v1/{m3_common,handoff,proofs,business,chat,dependencies}.py`
   - `backend/tests/api/test_m3_r2_skeleton.py`（全部 44 个验收用例说明）
   - 原领域参考：`backend/app/domain/{handoff,proofs,business,chat,review,diagnostics,backup}.py`（注意：`backend/legacy_harness/server.py` 与 `backend/tests/legacy/` 直接调用 `app/domain/*.py`，严禁破坏 175 项旧回归测试！请在 `backend/app/services/` 下实现干净规范的 FastAPI 服务层，如 `m3_authz.py`, `images.py`, `handoff.py`, `proofs.py`, `business.py`, `chat.py`）。

## 1. 技能与硬性约束
- 必须使用 skills：`superpowers:writing-plans`、`superpowers:test-driven-development`、`superpowers:systematic-debugging`、`superpowers:verification-before-completion`。可用 MCP `context7`。
- **严禁**使用 `vercel:*`、`supabase:*`、`stripe` 相关技能或依赖。
- **并行工作区隔离铁律（极其重要！）**：前端子 Agent（`agy -p`）正在同一工作区并行修改 `frontend/`！**你只允许写入 `backend/`（若需写计划文档只可写 `.orchestration/plans/M3-R2-plan.md`），严禁触碰 `frontend/`、`docs/`、`scripts/`、`backend/openapi/m1.json`、`backend/openapi/m2.json`、`backend/openapi/m3.json`、`backend/legacy_harness/`**；**严禁执行 `git checkout`、`git reset`、`git clean`、`git stash`、`git commit`、`git tag`**！
- **Python 环境铁律**：必须统一使用 `D:\Agent_project\chatgpt\PayDesk\new_paydesk\backend\.venv\Scripts\python.exe`（Python 3.12.10）。
- 严禁在 `backend/app/` 中出现 `eval(` 或 `exec(`。

## 2. 核心实现要求（逐条对齐 PRD 与 44 个验收场景）

### 2.1 两层独立授权模型（`app/services/m3_authz.py`，彻底消解窗口挤出与 24h 修改权冲突）
必须物理拆分为两个独立鉴权原语，严禁混写：
1. **`can_access_shop_window(conn, actor, shop_id) -> bool`（第 1 层：每店最近 4 位不同员工动态窗口）**：
   - `actor["role"] == "manager"`：恒为 `True`；
   - `actor["role"] == "employee"`：查询 `SELECT employee_id, MAX(id) AS latest FROM work_entries WHERE shop_id = ? GROUP BY employee_id ORDER BY latest DESC LIMIT 4`，仅当 `actor["id"]` 在结果集中为 `True`；
   - **控制范围**：同店他人当班记录、同店他人已保存凭证与图片、同店他人与本人无关（既非本人提交也非计薪归属本人）的业务与图片、**全部分店群聊消息收发/图片上传/群聊图片读取（注意：群聊图片哪怕是本人之前发的，一旦退出该店最近 4 人窗口，读取 `/chat/files/{fileId}` 也必须立即返回 `403 SHOP_WINDOW_FORBIDDEN`！）**。
2. **`can_access_own_artifact(...)`（第 2 层：本人关联关系，不受最近 4 人窗口挤出影响）**：
   - **凭证（`proofs`）**：
     - 只读查看：`actor["role"] == "manager"`，或 `proof_row["submitter_id"] == actor["id"]`，或 `shift_row["employee_id"] == actor["id"]` → **即使已被第 5 人挤出窗口、即使已超过 24 小时，仍享有只读查看凭证与图片的权限（返回 `200`）**；
     - 写入/上传修改：
       - 首次提交（`proof_row is None`）：**仅允许排班本人 `actor["role"] == "employee" and shift_row["employee_id"] == actor["id"]`**（店长首次代交返回 `403 FORBIDDEN`“首次材料请由当班员工提交，店长可修改已提交材料”；其他员工返回 `403 FORBIDDEN`）；
       - 修改已有凭证（`proof_row is not None`）：`actor["role"] == "manager"` 随时可改（须带非空 `reason`）；`employee` 必须满足 `proof_row["submitter_id"] == actor["id"]`（否则 `403 FORBIDDEN`），且 `now_epoch < proof_row["first_submitted_at"] + 86400`（若 `now_epoch >= first_submitted_at + 86400`，返回 **`403 ARTIFACT_EDIT_EXPIRED`**！）。**不受最近 4 人窗口挤出阻断，且修改绝不重置 `first_submitted_at`！**
   - **分类业务（`business_entries`）**：
     - 只读查看：`actor["role"] == "manager"`，或 `entry_row["submitter_id"] == actor["id"]`，或 `target_shift_row["employee_id"] == actor["id"]`（计薪归属给本人的代录业务） → **被挤出窗口及满 24h 后仍可只读查看记录与图片（返回 `200`）**；
     - 写入/上传修改：
       - 新建（`entry_row is None`）：`actor["role"] == "manager"` 或 `source_shift_row["employee_id"] == actor["id"]`（其他员工返回 `403 FORBIDDEN`）；
       - 修改已有业务（`entry_row is not None`）：`actor["role"] == "manager"` 随时可改（须带非空 `reason`）；`employee` **仅限原提交人 `entry_row["submitter_id"] == actor["id"]`**（若只是计薪归属目标员工 `target_shift.employee_id == actor["id"]` 而非提交人，即使在 24h 内修改也必须返回 `403 FORBIDDEN`！），且 `now_epoch < entry_row["first_submitted_at"] + 86400`（满 24h 返回 **`403 ARTIFACT_EDIT_EXPIRED`**！）。修改同样不重置 `first_submitted_at`，不受窗口挤出阻断！
   - **未发布草稿图片隔离**：已上传至 `proof_files` 或 `chat_files` 但尚未被正式 `proofs` / `business_entries` / `chat_messages` 引用的草稿图片，仅允许 `uploader_id == actor["id"]` 或 `manager`（群聊草稿仅限上传者本人或店长）读取，**同店最近 4 人窗口内的其他同事偷看草稿一律返回 `403 FORBIDDEN`**！

### 2.2 Pillow 真图校验、不可变存储与中间件响应头保护（`app/services/images.py` + `app/main.py`）
1. **单图流式/字节边界与 Pillow 双重校验**：
   - 从 `UploadFile` 最多读取 `8_388_608 + 1` 字节：若为空（`0` 字节）或 `> 8_388_608`（`8 MiB`），立即抛 `AppError("INVALID_IMAGE", 422, ...)`；
   - 使用 Pillow 校验：局部或全局保护 `Image.MAX_IMAGE_PIXELS = 20_000_000`，将 `Image.DecompressionBombWarning` 转为错误捕获；先 `Image.open(io.BytesIO(payload))` 检查 `image.format in {"PNG", "JPEG", "WEBP"}` 且 `image.width * image.height <= 20_000_000` 并调 `image.verify()`，再重新 `Image.open(io.BytesIO(payload))` 调 `image.load()` 确保完整可解码；任何异常统一抛 `AppError("INVALID_IMAGE", 422, ...)`（绝不抛 500，绝不依赖客户端文件名或 MIME 头！）。
2. **与 `diagnostics.py` / `backup.py` 100% 兼容的不可变落盘与哈希去重**：
   - 存储根目录固定为 `request.app.state.settings.proof_dir`（即 `db_path.parent / "proof-files"`）；
   - 在 `with request_db(request) as conn, write_lock, write_tx(conn):` 内二次复核会话与当前业务上传权限，计算 `content_hash = hashlib.sha256(payload).hexdigest()`：
     - `proof_files` 按 `(shift_id, shop_id, phase, actor["id"], content_hash)` 查重；`chat_files` 按 `(shop_id, actor["id"], content_hash)` 查重；若已存在且磁盘文件完好，直接复用返回已有 `{fileId, contentType, sizeBytes, contentHash}`（不重复插表、不覆盖磁盘文件）；
     - 新增文件时生成纯安全标识（如 `img_<content_hash[:24]>_<secrets.token_hex(6)>` 或 `chat_<content_hash[:24]>_<secrets.token_hex(6)>`），落盘文件名为 `{file_id}.{extension}`（`png` / `jpg` / `webp`），先写同目录隐藏临时文件再 `os.replace` 原子落盘，数据库异常时在 `except` 中清理新落盘文件与临时文件；确保 `app/domain/diagnostics.py` 的 `inspect()` 校验 `row['id'] + '.' + row['extension']`、文件字节数与 SHA-256 **100% 零告警通过**！
3. **受保护读图响应头与 `app/main.py` 中间件衔接（必改细节！）**：
   - 读图路由校验 `fileId` 无路径分隔符，校验目标文件 `not path.is_symlink()` 且 `path.resolve().is_relative_to(proof_dir.resolve())` 且 `path.is_file()`；
   - 返回 `Response(content=..., media_type=row["content_type"], headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"})`；
   - **修复 `app/main.py` 中的 `prevent_session_response_caching` 中间件**：当下游响应已显式设置 `Cache-Control: private, no-store` 时保留原值，不要无条件覆盖为 `"no-store"`！

### 2.3 四大业务模块细节与幂等规范
1. **写接口通用规范**：
   - 所有写接口在 `with request_db(request) as conn, write_lock, write_tx(conn):` 内第一步调用 `actor = revalidate_session(request, conn)`；
   - 带 `X-Request-Id` 的 4 个接口（`POST /handoff/check-in`、`POST /proofs/save-batch`、`PUT /business-entries/{entryId}`、`POST /chat/messages`）：
     - **先做实时权限校验再 `replay`（或确保失权后重试 `X-Request-Id` 优先返回 `403`/`401` 而不泄露旧缓存响应，详见 `test_chat_request_id_concurrency_replays_one_message_and_rechecks_access`！）**；
     - `request_hash` 覆盖路径参数 + 规范化请求体 JSON；重放异体/异端点由 `replay` 自动抛 `409 VERSION_CONFLICT`；任何 4xx 业务失败抛异常回滚事务，绝不写入 `idempotency_keys`！
     - 成功写入必须同步记录领域历史表及 `record_audit(..., ip=client_ip(request))`。
2. **模块 A（`handoff`）**：
   - `GET /handoff/workspace`：返回今日排班 + 昨日归属但当前北京时间仍处于 `[startsAt, endsAt)` 内的 `active` `overnight` 凌晨班；员工端严格仅返回本人排班（`EmployeeHandoffShiftItem`）且未在窗口内的门店 `recentEmployees=[]`；店长端返回今日全店排班（`ManagerHandoffShiftItem`, `canStartWork=False`）及全店窗口名单。
   - `POST /handoff/check-in`：仅员工本人 `active` 排班可调（非本人排班返回 `403 FORBIDDEN`）；若排班已 `cancelled`、或存在未打卡门店但当前不在 `[startsAt, endsAt)` 内、或所选任一未打卡门店非 `active` → 整笔回滚抛 `409 WORK_ENTRY_OUT_OF_WINDOW`；已存在于 `work_entries` 的门店不重复插入、**绝不更新原 `id` 或 `entered_at`**；新增打卡时置 `schedules.work_started = 1`（若原为 0 则 `version + 1`）；若所选门店此前已全部打过卡且当前员工已被挤出所有所选门店的最近 4 人窗口，返回 `403 SHOP_WINDOW_FORBIDDEN`。
   - `GET /handoff/records`：默认北京时间今日。对员工融合第 1 层（`windowShopIds` 内的同店排班/凭证/业务）与第 2 层（当日属于本人的排班、本人提交的凭证/业务、计薪归属本人的业务，裁剪掉无权查看的其他门店与无关同事记录）；若显式传了 `shopId` 且员工既不在该店最近 4 人窗口内、当日在该店也无任何第 2 层本人关联记录，则返回 `403 SHOP_WINDOW_FORBIDDEN`；未传 `shopId` 时即使 `windowShopIds=[]` 也正常返回 `200`（含当日第 2 层关联 `bundles` 或空列表）。`history` 版本明细仅对 `manager` 或第 2 层关联本人返回，同店窗口旁观同事返回 `history=[]`。
3. **模块 B（`proofs`）**：
   - `checkedStatus` 计算：与 `domain/review.py` 一致——仅当 `review_shops` 存在且 `status == 'checked'` 且 `json.loads(proof_versions_json) == 当前该班该店 {phase: version}` 时为 `'confirmed'`，否则为 `'pending'`。
   - `POST /proofs/save-batch`：单事务原子处理 `items`；校验 `shopId` 属于该 `active` 班次（排班 `cancelled` 抛 `409 PROOF_CONFLICT`）、第 2 层写权限、`version == (old['version'] if old else 0)`（不匹配抛 `409 VERSION_CONFLICT`）、图片均属于 `(shift_id, shop_id, phase)`；更新保留原 `first_submitted_at`，锁定 `schedules.work_started = 1`，写 `proof_versions`，若 `review_shops` 已有记录则将其置回 `status='pending', version=version+1`（保留已填 `start_cents`/`end_cents`）并写 `review_events`（与 `domain/review.py:invalidate_proof` 对齐），写 `record_audit`。任一店失败整批回滚！
4. **模块 C（`business`）**：
   - 6 类映射严格对齐：`refund`→`('退款','refund')`, `transfer`→`('转账','transfer')`, `usedDeposit`→`('顾客用存款','commission')`, `deposit`→`('顾客存款','deposit')`, `cost`→`('成本','cost')`, `afterSales`→`('售后','afterSales')`；金额全程使用整数分 `amount_cents` / `amountCents`。
   - `GET /shifts/{shiftId}/business-targets`：校验调用者对该源班次及 `shopId` 有访问权，仅返回脱敏 `ShiftBrief`（`windowShifts` 按 `work_entries` 计算实际上班归属窗口；若传 `entryId` 且已有记录则校验查看权限并按首次提交时间与冻结的 `business_attribution.max_work_id` 重算）。
   - `PUT /business-entries/{entryId}`：源班次或目标班次非 `active`、或 `window` 模式下该员工无可用实际上班窗口 / `targetShiftId` 与窗口不一致 → 抛 `409 BUSINESS_CONFLICT`；修改已有记录时禁止更换 `sourceShiftId`（否则 `422 VALIDATION_ERROR`），`version` 不符抛 `409 VERSION_CONFLICT`；保存时更新/写入 `business_attribution`（首次 `window` 冻结当前 `MAX(work_entries.id)`，后续编辑保留原 `max_work_id`！），同时将 `source_shift_id` 与 `target_shift_id` 置 `work_started = 1`（绝不伪造 `work_entries`！），若原 `checked_status == 'confirmed'` 则重置为 `'pending'` 并写入 `review_events`（注意：`review_events` 中存快照结构，与 `domain/review.py` 兼容），写 `business_versions` 与 `record_audit`。
5. **模块 D（`chat`）**：
   - 严格按 `can_access_shop_window` 控制（无第 2 层豁免！）；
   - `GET /chat/shops`：员工返回当前处于最近 4 人窗口内的门店列表（若无则返回空列表 `200`，不抛 403），`canSend = (shop.status == 'active')`；店长返回全部门店。
   - `GET /chat/messages`：若 `shopId == 'all'`，聚合当前有权门店（员工若当前无任何窗口门店则抛 `403 SHOP_WINDOW_FORBIDDEN`；店长若无店返回空列表）；若指定具体 `shopId`，不存在抛 `404 NOT_FOUND`，无窗口权限抛 `403 SHOP_WINDOW_FORBIDDEN`；当查询 `date != today_beijing()` 时，`isReadOnlyDate=True` 且 `sendableShopIds=[]`；支持 `q` 字面量子串匹配（消息正文或发送者姓名，不把 `%` / `_` 当 SQL 通配符！`instr(lower(...), lower(?)) > 0`），支持 `before` / `after` 游标无漏无重正序返回（每页 100 条，`hasMore` 准确）。
   - **历史日期只读写保护（兼容锁定契约 `m3.json`）**：`POST /chat/messages` 与 `POST /chat/upload` 在保持 `m3.json` 契约签名不变的前提下，额外检查 `request.query_params.get("date")`——若调用方附带了 `?date=...` 查询参数：格式非法抛 `422 VALIDATION_ERROR`，若 `date != today_beijing()` 立即抛 `409 CHAT_READ_ONLY`！门店 `status != 'active'` 同样抛 `409 CHAT_READ_ONLY`。消息统一写入服务端北京时间 `today_beijing()`。

### 2.4 解锁全部 44 个 M3-R2 测试并更新 R1 占位断言
1. 移除 `backend/tests/api/test_m3_r2_skeleton.py` 中全部 44 个 `@pytest.mark.skip`，全部实现为真实 HTTP + SQLite + Pillow 断言测试（零 skip、零假断言！）。
2. 更新 `backend/tests/api/test_m3_routes.py` 中原断言 `501 NOT_IMPLEMENTED` 的用例，使其适配 M3-R2 真实业务状态码（如不存在班次/文件返回 `404`、无窗口返回 `403`、正常查询返回 `200` 等），保留全部未登录 `401`、缺/错 CSRF `403`、非 `approved` `403`、店长打卡 `403`、参数非法 `422` 边界断言！

## 3. 完成标准（声称完成前必须逐条实跑并贴出真实输出）
1. `.\backend\.venv\Scripts\python.exe -m pytest backend/tests -q` → **全量通过（860+ passed, `0 failed, 0 skipped`）**！
2. `git diff backend/openapi/m1.json backend/openapi/m2.json backend/openapi/m3.json` → **完全为空（契约 0 破坏）**，且实时运行 `create_app().openapi()` 与 `backend/openapi/m3.json` 契约路径/Schema 保持一致！
3. `backend/app` 下扫描 `eval\(|exec\(` 结果为 0。
4. `.orchestration/readonly-baseline.sha256` 校验 `Readonly violations: 0`。
5. 确认未触碰 `frontend/`、`docs/`、`scripts/`、`backend/legacy_harness/`，未执行 `git commit`。

## 4. 最终报告格式（中文）
1. M3 四大模块与两层权限/Pillow 防伪存储核心实现说明
2. 全量 `pytest` 实跑结果摘要（确认 `0 failed, 0 skipped`）
3. `diagnostics.inspect()` 兼容性、缓存头保留与契约一致性自检结果
