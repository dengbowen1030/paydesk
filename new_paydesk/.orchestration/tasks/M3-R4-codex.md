# 任务卡 M3-R4-codex：清零 M3-R3 后端审查项（P1-03 锁外 Pillow 解码 + 去重免重复审计 + 未关联草稿配额防护）

你是 PayDesk 项目的**后端工程师**。请阅读 `.orchestration/reviews/M3-R3.md` 中的 **P1-03**，在 `backend/` 内完成精准修复与回归验证。

## 1. 硬性边界
- **并行隔离铁律**：另一子 Agent 正在并行修改 `frontend/`！**你只允许修改 `backend/` 目录内文件**，严禁触碰 `frontend/`、`docs/`、`scripts/`、`backend/openapi/m1.json`、`backend/openapi/m2.json`、`backend/openapi/m3.json`、`backend/legacy_harness/`；严禁执行 `git commit` / `git checkout` / `git reset` / `git clean`。
- **Python 环境铁律**：只准用 `.\backend\.venv\Scripts\python.exe`（Python 3.12.10）。
- **锁定契约不破坏**：`backend/openapi/m3.json` 路径、请求/响应 Schema 与 `ErrorCode` 枚举（`RATE_LIMITED` 已存在于全局 `ErrorCode` 中并映射 429！）保持 100% 兼容零改动。

## 2. 具体修复项（P1-03）
1. **锁外执行 Pillow 真图校验与哈希计算，锁内极速落盘（保持 403 权限错误优先于 422 图片错误！）**：
   - 在 `POST /api/v1/proofs/upload`、`POST /api/v1/business-entries/upload`、`POST /api/v1/chat/upload` 中：
     1. 先用只读 `with request_db(request) as conn:` 调用业务授权检查（`proofs.editable(...)` / `business.authorize_upload(...)` / `chat.access(..., write=True, date_context=...)`）——这样当调用者失权（`403 SHOP_WINDOW_FORBIDDEN`）、超 24h（`403 ARTIFACT_EDIT_EXPIRED`）或停用店/历史日期（`409 CHAT_READ_ONLY`）时，**在读取/解码大图之前就立即按原错误码拦截返回**，不消耗 Pillow CPU，也保证既有 44 项验收测试的错误码优先级 100% 不变！
     2. 在 **`write_lock` 锁外**执行 `payload = images.upload_bytes(file)`、`content_type, extension = images.validate_image(payload)` 与 `content_hash = hashlib.sha256(payload).hexdigest()`（可在 `images.py` 提供 `prepare_image(file)` 辅助函数，同时保留 `store_image` 对未预检调用的兼容兜底）。
     3. 进入 `with request_db(request) as conn, write_lock, write_tx(conn):`，首步执行 `actor = revalidate_session(request, conn)` 并再次执行业务授权检查（防止并发窗口内权限刚发生变化），再调用 `images.store_image(...)` 完成哈希查重、原子临时文件落盘与入库。
2. **统一去重上传不写重复审计日志**：
   - 在 `backend/app/api/v1/business.py` 与 `backend/app/api/v1/chat.py` 的图片上传路由中，与 `proofs.py` 保持一致：**仅当 `if created_paths:`（本次实际新建落盘了图片，而非命中哈希去重复用旧记录）时才调用 `record_audit(...)`**。
3. **单用户未关联孤立草稿图片配额保护（关闭安全报告 P2-02）**：
   - 在 `images.store_image`（仅在未命中已有哈希去重、即将新建文件且 `actor["role"] != "manager"` 时）统计当前 `actor["id"]` 名下**尚未被任何正式记录引用的孤立草稿图片总数**：
     - `proof_files` 中 `uploader_id = actor["id"]` 且既不在 `proofs`（`main_file` 或 `extra_files`）也不在 `business_entries`（`files_json`）中的记录数；
     - 加上 `chat_files` 中 `uploader_id = actor["id"]` 且不在 `chat_messages`（`files_json`）中的记录数；
   - 若未关联孤立草稿总数 `>= 50`（可定义为模块常量 `MAX_UNPUBLISHED_DRAFTS_PER_USER = 50`，方便单测 `monkeypatch` 为小数值测试！），立即抛 `AppError("RATE_LIMITED", 429, "待提交草稿图片过多，请先完成当前凭证/业务/消息提交后再上传", {"retryAfter": 60})`！

## 3. 新增回归测试与完成标准
1. 在 `backend/tests/api/` 新增 `test_m3_r4_fixes.py`，实测覆盖：
   - 相同图片重复上传至 `proofs/upload`、`business-entries/upload`、`chat/upload` 时返回相同 `fileId` 且 `audit_logs` 仅记录首次上传的 1 条审计；
   - 普通员工未保存草稿数达到 `MAX_UNPUBLISHED_DRAFTS_PER_USER`（通过 `monkeypatch` 设为如 `3`）时，新图片上传返回 `429 RATE_LIMITED`（含 `Retry-After` 头）且磁盘不残留文件，而已上传同哈希图片去重或将草稿正式保存发布后即可继续上传；
   - 验证锁外解码不改变失权/过期时的 `403` 优先拦截行为。
2. 实跑 `.\backend\.venv\Scripts\python.exe -m pytest backend/tests -q` → **全量 100% 通过（0 failed, 0 skipped）**！
3. `git diff backend/openapi/m1.json backend/openapi/m2.json backend/openapi/m3.json` 为空；`eval\(|exec\(` 扫描为 0；只读基线 `Readonly violations: 0`。
