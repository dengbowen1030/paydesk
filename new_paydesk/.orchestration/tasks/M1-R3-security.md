# 任务卡 M1-R3-security：M1 安全威胁建模与全量代码安全扫描（只读审查）

你是 PayDesk 项目的**安全审查与加固官（Codex Security）**。本轮为 **Milestone 1 · Round 3（交叉审查与安全扫描轮）**。
你运行在只读沙箱（`read-only`）下，**不得修改任何业务代码文件**，只负责对当前工作区中的 `backend/` 与 `frontend/` 全部 M1 实现执行深度安全审查并输出分级安全报告。

## 0. 必须先读
1. `docs/01-PRD产品需求文档.md`（第 2 章角色权限、第 4 章 M1、第 5 章安全铁律）
2. `docs/02-系统设计方案与实施方法.md`（第 3.1~3.3、4.1 公网安全与 HTTPS 硬性前置条件）

## 1. 必须使用的安全技能
请调用并使用以下 `codex-security` 技能执行系统化扫描：
- `codex-security:threat-model`（针对 M1 认证、会话、初始化、多店长治理与前端 SPA 边界建立简明威胁模型）
- `codex-security:security-diff-scan`（扫描 `backend/app/`、`backend/migrations/`、`frontend/src/` 的全部代码与未跟踪新文件）
- 检查 `backend/requirements.txt` 与 `frontend/package.json` / `package-lock.json` 是否存在已知高危依赖漏洞或危险配置。

## 2. M1 重点安全审查清单
1. **密码与身份认证**：PBKDF2 迭代数与盐长、旧版哈希兼容是否存在降级/解析绕过、未知用户名时序侧信道（用户枚举）、姓名 NFKC 归一化一致性。
2. **会话安全**：会话固定（登录/初始化/改密是否签发新令牌）、令牌哈希存储、注销与停用/改角色/重置密码是否在同一事务内即时吊销会话、`Cache-Control: no-store`。
3. **CSRF 与 Cookie 属性**：登录前匿名 `paydesk_preauth` + `X-CSRF-Token` 签名防伪造与过期校验、登录后会话 CSRF 常量时间比对、`PAYDESK_ENV=prod` 下 `Secure; HttpOnly; SameSite=Lax; Path=/api` 是否可被配置意外关闭。
4. **限流与 IP 欺骗防护**：`client_ip()` 是否严格仅在直连 `127.0.0.1 / ::1` 时信任 `X-Real-IP`、伪造多值 `X-Real-IP` 或 `X-Forwarded-For` 能否绕过 `5 次 / 5 分钟` 登录与改密限流、成功登录是否会清空失败计数导致撞库绕过。
5. **系统初始化抢占与权限越界**：`POST /api/v1/setup/manager` 在 `prod` 下空 `PAYDESK_SETUP_TOKEN` 或并发请求能否被抢占；非 `approved` 账号能否访问除 `/auth/me`、`/auth/logout` 外的任何接口；`employee` 访问 `GET /shops` 是否有敏感字段泄漏；最后一名在职店长保护是否存在并发 TOCTOU 漏洞。
6. **审计脱敏与前端 XSS / 敏感信息暴露**：`audit_logs` 快照与错误响应（含 422 校验错误）是否可能泄漏明文密码/临时密码/令牌；前端是否有 `dangerouslySetInnerHTML`、`localStorage` 存储敏感令牌或开放重定向漏洞。

## 3. 输出格式（中文，分级清晰，供总控判定是否进入 Round 4 修复）
1. **简明威胁模型摘要**（信任边界与核心资产）
2. **发现的问题清单**（严格按 **P0 阻断 / P1 必改 / P2 加固建议** 分级；每条必须给出精确文件路径、行号、攻击/触发路径、影响与修复建议；若某级别为 0 项请明确写“无”）
3. **依赖安全检查结论**
4. **总体安全评级（PASS / CONDITIONAL PASS / BLOCK）**
