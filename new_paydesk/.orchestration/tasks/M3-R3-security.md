# 任务卡 M3-R3-security：M3 当班打卡 / 两层独立权限 / 防伪图片上传与鉴权读图 / 6 类双归属业务 / 分店群聊 安全威胁建模与全量代码扫描（只读审查）

你是 PayDesk 项目的**安全审查与加固官（Codex Security）**。本轮为 **Milestone 3 · Round 3（交叉审查与安全扫描轮）**。
你运行在严格只读沙箱（`read-only`）下，**不得修改任何代码文件**，负责对 `contract-m3` 之后以及整个 `backend/`、`frontend/` 的 M3 实现做深度安全审查，输出分级报告。

## 0. 必须先读
1. `docs/01-PRD产品需求文档.md`（v1.3 定稿版：第 2 章角色权限、第 4 章 M5/M6/M7/M8、第 5~6 章安全与验收铁律）
2. `docs/02-系统设计方案与实施方法.md`（v1.3 定稿版：4.1 请求体与 CSRF、4.2 两层权限拆分、4.3~4.4 解耦与幂等、5.2 `proof-files/` 存储）
3. `docs/03-项目交接与续跑总控手册.md`（1.4 七条不可违背红线、7.1 M3 四大范围）

## 1. 必须调用的安全技能
- `codex-security:threat-model`（针对两层动态窗口 vs 本人关联 24h 权限边界、图片上传防伪/路径穿越/解压炸弹、受保护二进制图片 IDOR、双归属业务越权篡改、群聊挤出窗口残留与重放建立威胁模型）
- `codex-security:security-diff-scan`（扫描 `backend/app/`、`backend/migrations/0005*`、`frontend/src/` 的全部已改和未跟踪文件）
- 检查 `backend/requirements.txt` 与 `frontend/package.json` 依赖安全。

## 2. M3 重点安全审查清单
1. **两层权限边界与窗口挤出越权（IDOR & Window Eviction）**：
   - 第 5 位不同员工点击上班挤出原员工后：原员工访问同店他人当班记录（`GET /handoff/records`、`GET /shifts/{id}/proofs`、`GET /shifts/{id}/business-entries`）、同店他人凭证图片（`/proofs/files/{fileId}`）、同店他人未归属本人的业务图片（`/business-entries/files/{fileId}`）、分店群聊消息读写及**群聊图片（包括本人早先在群里发过的 `/chat/files/{fileId}`）**，是否 100% 立即返回 `403 SHOP_WINDOW_FORBIDDEN`？
   - 被挤出窗口后，员工对本人提交的凭证/图片、本人提交的业务/图片、他人代录但计薪归属本人的业务/图片是否仍正常可读（200），且**他人代录归属本人的业务绝不允许该目标员工修改（403 FORBIDDEN）**？
   - 首次提交满 24 小时（`now >= first_submitted_at + 86400`）后，员工调用上传或保存修改接口是否严格拦截返回 `403 ARTIFACT_EDIT_EXPIRED`，且中间编辑是否绝不重置 `first_submitted_at`？
   - 尚未关联进 `proofs` / `business_entries` / `chat_messages` 的草稿上传图片，同店窗口内其他同事能否通过猜测或遍历 `fileId` 偷看？
   - `GET /handoff/workspace` 与 `GET /handoff/records` 中，员工未处于某店最近 4 人窗口时，`recentEmployees` 是否严格为空数组 `[]`？是否有任何字段泄露工资、提成比例 `rateBp` 或未授权门店信息？
2. **文件上传安全、路径穿越、解压炸弹与响应头保护**：
   - `RequestBodyLimitMiddleware` 是否严格限制仅 3 条上传路由允许 `10 MiB` `multipart/form-data`，其余全部 API 严格 `1 MiB`（防伪造 `multipart/form-data` 绕过）？
   - 单张图片是否严格限制 `1..8_388_608` 字节、Pillow `verify()` + `load()` 双重真图解码、仅允许 `PNG/JPEG/WEBP`、像素 `<= 20,000,000`（`DecompressionBombWarning` 捕获转 `422 INVALID_IMAGE` 而非 `500`）？
   - 落盘文件名与读图路径是否完全忽略客户端 `filename`、拒绝符号链接并执行 `resolve().is_relative_to(proof_dir.resolve())`？是否与 `app/domain/diagnostics.py` 的 `inspect()` 100% 兼容？
   - 二进制读图接口是否强制返回真实图片 MIME + `Cache-Control: private, no-store` + `X-Content-Type-Options: nosniff`（未被全局中间件覆盖掉 `private`）？
3. **写锁、会话二次复核、CSRF（含 `multipart`）与逻辑幂等（`X-Request-Id`）**：
   - 所有 M3 写接口（含 3 个 `multipart/form-data` 上传接口）是否强制校验绑定会话的 `X-CSRF-Token`，并在进入 `write_lock + write_tx` 后第一时间调用 `revalidate_session`？
   - 幂等接口在窗口失权或会话吊销后重发同一 `X-Request-Id`，是否优先拦截鉴权失败（`401`/`403`）而绝不通过 `replay` 泄露旧响应？
4. **前端安全、群聊退出窗口清缓存与 XSS 防护**：
   - `frontend/src/api/client.ts` 发送 `FormData` 时是否正确附带 `X-CSRF-Token` 与跨标签切号保护？
   - `useShopChatData.ts` 在收到 `403 SHOP_WINDOW_FORBIDDEN` 或门店从可访问列表消失时，是否立即清理内存和 QueryClient 中的该店消息缓存？
   - 聊天文本、业务备注、凭证备注与搜索词在前端是否全部走 React 安全文本转义渲染（无 `dangerouslySetInnerHTML` XSS）？SQL 关键词搜索 `q` 是否 100% 参数化且防通配符滥用？

## 3. 输出格式（中文，分级清晰）
1. **M3 威胁模型摘要**
2. **发现的问题清单**（严格按 **P0 阻断 / P1 必改 / P2 加固建议** 分级，附精确文件路径、行号、触发条件、风险影响与修复建议；无则写“无”）
3. **依赖安全检查结论**
4. **总体安全评级（PASS / CONDITIONAL PASS / BLOCK）**
