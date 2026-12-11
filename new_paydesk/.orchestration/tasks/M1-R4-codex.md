# 任务卡 M1-R4-codex：M1 Round 4 后端缺陷清零与安全加固回归（第 1/2 次回环）

你是 PayDesk 项目的**后端 & 迁移工程师**。本轮为 **Milestone 1 · Round 4（缺陷清零回归轮 - 后端线）**。
请先完整阅读总控与安全官联合出具的审查报告：`.orchestration/reviews/M1-R3.md`。

## 1. 严格边界与契约约束
- **只允许修改 `backend/` 目录内文件**，严禁触碰 `frontend/`、`docs/`、`.orchestration/` 或原只读目录，**严禁执行 `git commit`**。
- **严禁破坏 `contract-m1` OpenAPI 契约**（`backend/openapi/m1.json` 路径、请求/响应 schema、错误码枚举保持完全兼容）。
- 使用 `superpowers:test-driven-development`（先写/改失败测试再改实现）与 `superpowers:verification-before-completion`。

## 2. 本轮必须修复清单（逐项闭环）

1. **`[P1-SEC-1]` 禁止未初始化状态下通过匿名自助注册锁死初始化入口**
   - 在 `POST /api/v1/auth/register` 的 `write_lock + write_tx` 内，先检查系统是否已初始化（`SELECT EXISTS(SELECT 1 FROM users)`）；若为 `0`（尚未创建首位店长），立即抛出 `AppError("FORBIDDEN", 403, "系统尚未初始化，请先创建首位店长")`。
   - 同步更新 `backend/tests/api/test_m1_r2.py` 中对应测试（验证未初始化时注册返回 `403 FORBIDDEN`，随后携带合法 `setupToken` 仍可正常调用 `POST /api/v1/setup/manager` 完成首次店长创建！）。

2. **`[P1-B1]` 修复 `test_infrastructure_r2.py` 跨沙箱/宿主目录权限可移植性**
   - 修改 `backend/tests/api/test_infrastructure_r2.py` 中 `test_pytest_writable_cache_uses_distinct_run_directories` 与 `test_pytest_cache_write_failure_also_moves_enabled_cacheprovider`：不要直接依赖磁盘上真实的 `backend/.pytest_cache` 目录（该目录在沙箱外宿主运行时可能因 ACL 在 `mkdir` 阶段即不可写），改为将 `conftest` 的默认缓存根路径指向测试创建的 `tmp_path / ".pytest_cache"` 来分别测试“可写”与“不可写（`mkdir` 拒绝 & `write_bytes` 拒绝）”分支，确保宿主和沙箱直接运行 `pytest backend/tests -q` 均 100% 全绿。

3. **顺带闭环 3 项安全加固（`[P2-SEC-1]` ~ `[P2-SEC-3]`）**
   - **`[P2-SEC-1]` 写事务内复核操作者会话与权限**：在持有 `write_lock + write_tx(connection)` 执行认证后写操作（如 `users.py`、`shops.py`、`settings.py`、`auth.py` 改密/注销）时，使用当前 `connection` 重新校验当前请求的 `token_hash` 仍在 `sessions` 表未过期，且用户 `status`/`role` 仍满足当前操作要求（若已被并发吊销返回 `401 AUTH_REQUIRED`，被停用返回 `403 ACCOUNT_NOT_APPROVED`，被降级返回 `403 FORBIDDEN`），并补充并发撤权回归测试。
   - **`[P2-SEC-2]` 锁外执行高耗时 PBKDF2 + 注册频控**：
     - 在 `setup_manager`、`register`（注意 `register` 可先做快速只读或限流预检，或将 `hash_password` 放在获取 `write_lock` 前执行，进入 `write_tx` 后再做最终初始化状态、限流与唯一性原子检查并落库）中，确保 600,000 次 PBKDF2 `hash_password()` 不长时间霸占全局 `write_lock`（`users.py` 的 `create_user` 和 `reset_password` 你已经在锁外算了，保持一致，包括 `auth/password` 的新密码哈希也可在锁外预生成或验证后优化）。
     - 为 `POST /api/v1/auth/register` 增加单客户端 IP 频控（复用 `login_attempts` 表命名空间如 `register:<ip>`，5 分钟内超过 5 次注册尝试返回 `429 RATE_LIMITED` 并带 `Retry-After`，防匿名刷号填满待审列表；注意检查现有测试中单 IP 连续注册是否超过 5 次，若有合法批量测试场景用不同可信 `X-Real-IP` 测试，并新增专门的注册第 6 次 429 单测）。
   - **`[P2-SEC-3]` 鉴权响应统一禁止缓存**：在中间件或 `require_session` / 响应处理中，确保所有携带/依赖会话鉴权的 API 成功响应均带有 `Cache-Control: no-store` 响应头，补一条单测验证 `GET /api/v1/users`、`GET /api/v1/audit-logs` 等均含 `Cache-Control: no-store`。
   - 顺带增强 `client_ip()`：若直连 `127.0.0.1/::1` 时收到多个不同的 `X-Real-IP` 头，拒绝歧义回退为 `peer`（单值合法 IP 正常采信）。

## 3. 完成标准（实跑贴出输出）
1. `backend\.venv\Scripts\python.exe -m pytest backend/tests -q` **全绿（0 failed, 0 skipped, 0 errors）**。
2. `backend\.venv\Scripts\python.exe scripts/export_openapi.py` 执行成功，`m1.json` 契约结构零破坏。
3. `git status --short` 确认只修改了 `backend/`。
