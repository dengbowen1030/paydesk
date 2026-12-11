# 任务卡 M2-R3-security：M2 排班 / 三轮抢班 / 自助退转换班 / 双端隔离路由 安全威胁建模与全量代码扫描（只读审查）

你是 PayDesk 项目的**安全审查与加固官（Codex Security）**。本轮为 **Milestone 2 · Round 3（交叉审查与安全扫描轮）**。
你运行在严格只读沙箱（`read-only`）下，**不得修改任何代码文件**，负责对 `contract-m2` 之后以及整个 `backend/`、`scripts/`、`frontend/` 的 M2 实现做深度安全审查，输出分级报告。

## 0. 必须先读
1. `docs/01-PRD产品需求文档.md`（v1.3 定稿版：第 2 章角色权限、第 3 章三段式角色硬隔离路由、第 4 章 M2/M3/M4、第 5 章安全与并发铁律）
2. `docs/02-系统设计方案与实施方法.md`（v1.3 定稿版：2.1 单进程写锁、4.1~4.4 安全/解耦/幂等）
3. `docs/03-项目交接与续跑总控手册.md`（v1.3 定稿版：1.4 七条不可违背红线）

## 1. 必须调用的安全技能
- `codex-security:threat-model`（针对 M2 排班权限边界、三轮并发抢班防超售/防刷额度、员工自助退转换班防伪造/防竞态、前端角色隔离路由建立威胁模型）
- `codex-security:security-diff-scan`（扫描 `backend/app/`、`backend/migrations/0003*`、`scripts/`、`frontend/src/` 的全部已改和未跟踪文件）
- 检查 `backend/requirements.txt` 与 `frontend/package.json` 依赖安全。

## 2. M2 重点安全审查清单
1. **角色垂直与水平越权（IDOR & Role Escalation）**：
   - `employee` 能否通过伪造 `employeeId` 参数在 `GET /schedules` 或 `GET /schedules/week` 查看他人排班？
   - `employee` 能否调用店长排班创建/修改/取消、抢班计划创建/修改/关闭接口？
   - `manager` 能否调用员工专属的 `POST /grab-plans/{id}/claims` 或退转换班发起/撤回/同意/拒绝接口（PRD M4 规定店长只读不代审批）？
   - `employee` A 能否对 `employee` B 的排班发起退/转/换班，或替 `employee` C 点击 `accept`/`reject`/`cancel`？
   - `GET /shift-changes/colleagues/{id}/shifts` 是否泄露非 `eligible` 排班、已取消排班、工资或非员工用户信息？
2. **敏感数据裁剪与隐私泄漏**：
   - `employee` 调用 `/schedules`、`/schedules/week`、`/schedules/history`、`/grab-plans`、`/shift-changes` 时，响应 JSON（含嵌套历史快照 `before`/`after`/`source`/`target`）是否有任何路径泄漏 `wageDisplay`、`historyWages`、`historyDigest`、`rateBp`、他人抢班名单 `assignees` 或计划 `events`？
3. **写锁、并发竞态（TOCTOU）与防超售**：
   - 所有 M2 写接口是否在进入 `write_lock + write_tx(connection)` **内部**第一时间调用 `revalidate_session` 二次复核会话状态与角色（防止刚被店长停用或改角色的账号在并发窗口穿透写入）？
   - 15 人并发抢最后 1 席、跨店同班原子回滚、个人每轮限额计算、`shift-changes/{id}/accept` 双方版本复核与 `status='invalid'` 持久化，是否存在锁外预读后写入导致的竞态超售或超额扣减？
4. **逻辑提交幂等（`X-Request-Id`）与 CSRF**：
   - 所有写接口是否强制校验 `X-CSRF-Token`？
   - 幂等写接口是否在业务副作用之前同一写事务内执行 `replay`，并在成功后 `remember`？不同用户使用相同 `X-Request-Id` 是否隔离（主键 `(user_id, request_id)`）？同用户同号篡改路径参数（如换了一个 `plan_id` 或 `shift_change_id`）或请求体是否被 `request_hash`/`endpoint` 拦截返回 `409 VERSION_CONFLICT`？
5. **SQL 注入、JSON 解析炸弹与前端路由/XSS 安全**：
   - SQL 查询是否 100% 参数化绑定？
   - 前端 `/employee/*` 与 `/employer/*` 路由守卫是否存在越权渲染或开放重定向？是否有 `dangerouslySetInnerHTML` 或敏感信息存入 `localStorage`？

## 3. 输出格式（中文，分级清晰）
1. **M2 威胁模型摘要**
2. **发现的问题清单**（严格按 **P0 阻断 / P1 必改 / P2 加固建议** 分级，附精确文件路径、行号、触发条件、风险影响与修复建议；无则写“无”）
3. **依赖安全检查结论**
4. **总体安全评级（PASS / CONDITIONAL PASS / BLOCK）**
