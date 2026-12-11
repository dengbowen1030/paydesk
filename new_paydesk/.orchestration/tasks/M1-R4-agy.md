# 任务卡 M1-R4-agy：M1 Round 4 前端缺陷清零与安全加固回归（第 1/2 次回环）

你是 PayDesk 项目的**前端全量工程师（AGY / Gemini Carbon）**。本轮为 **Milestone 1 · Round 4（缺陷清零回归轮 - 前端线）**。
请先完整阅读总控与安全官联合出具的审查报告：`D:\Agent_project\chatgpt\PayDesk\new_paydesk\.orchestration\reviews\M1-R3.md`。

## 1. 严格边界与设计规范约束
- **只允许修改 `D:\Agent_project\chatgpt\PayDesk\new_paydesk\frontend\` 目录内文件**，严禁触碰 `backend/`、`docs/`、`.orchestration/` 或原只读目录，**严禁执行 `git commit`**。
- 继续严格遵守 `shadcn/ui` 唯一组件库、Slate 财务风配色、`tabular-nums` 等宽数字、零 `alert/confirm/prompt/eval`、零裸 `<select>`、React `^18.3.1` 锁定铁律。

## 2. 本轮必须修复清单（逐项闭环）

1. **`[P1-SEC-2]` 修复注销失败时吞掉异常谎报“已退出登录”的共享终端残留会话风险**
   - **背景**：门店电脑常由多人轮班共用。当多标签页导致内存 `sessionCsrfToken` 过期（`POST /api/v1/auth/logout` 返回 `403 CSRF_INVALID`）或遇到网络中断/`500` 错误时，原 `AuthContext.tsx` 的 `logoutAndClear` 吞掉了异常并清空前端状态提示“已退出登录”，但服务端 `paydesk_session` Cookie 仍有效，下一位员工刷新页面即恢复上一位店长身份！
   - **修复要求**：
     1. 在 `src/api/client.ts` 的 `apiRequest` 中：当**认证后写接口**（`isWriteMethod && !isPublicWrite`，包含 `/api/v1/auth/logout` 等）返回 `403` 且 `code === "CSRF_INVALID"` 且 `!_hasRetriedCsrf` 时，先清空内存 `sessionCsrfToken`，主动请求一次 `GET /api/v1/auth/me` 同步服务端当前会话的最新 `csrfToken`；若 `/auth/me` 返回 `200` 拿到新 token，自动透明重试一次原写请求！若 `/auth/me` 返回 `401 AUTH_REQUIRED`：对于 `/api/v1/auth/logout` 可直接视为会话已失效；对于其他写接口正常走未授权钩子。
     2. 在 `src/contexts/AuthContext.tsx` 的 `logoutAndClear`（以及 `src/api/m1.ts` 的 `logout`）中：
        - **不要在 `logout` 的 `finally` 里无条件清空 `sessionCsrfToken` 掩盖失败**；仅当 `POST /api/v1/auth/logout` 成功返回 `200`，或者抛出 `ApiClientError` 且 `status === 401`（代表服务端会话确实已不存在/已过期）时，才清空 `sessionCsrfToken`、`setUser(null)`、`queryClient.clear()` 并预热 `getSetupStatus()`；
        - 若遇到其他异常（如断网 `NETWORK_ERROR`、`500`、或重试后仍 `403`），**必须保留当前登录态并将错误向上抛出**！
     3. 检查所有调用 `logoutAndClear()` 的组件（`DesktopShell.tsx`、`MobileEmployeeShell.tsx`、`ManagerShiftsQueryPage.tsx`、`AccountStatusPage.tsx`）：在 `try ... catch` 中捕获异常并调用 `toast.error(err instanceof Error ? err.message : "退出登录失败，服务端会话尚未注销，请重试")`，**绝不在失败时弹出“已退出登录”或强跳 `/login`**。
     4. 在 `src/api/__tests__/client.test.ts`（或新增单测）中补充测试用例：① 会话写接口遇 `403 CSRF_INVALID` 自动通过 `/auth/me` 刷新 CSRF 并重试成功；② `logout` 遇 `500` / 网络错误时正确抛出异常不谎报成功，遇 `401` 时正常视为已注销。

2. **`[P1-F1]` 对齐操作审计日志页 `targetType` 筛选枚举与后端真实落库值**
   - 修改 `src/pages/app/AuditLogsPage.tsx`：
     - 将 `TARGET_TYPE_OPTIONS` 严格修正为后端真实写入的 `target_type` 值：
       - `all`：全部目标类型
       - `user`：人员账号与认证事件 (`user`)
       - `shop`：门店档案 (`shop`)
       - `payroll_defaults`：全局薪酬默认 (`payroll_defaults`)  ← **注意后端是 `payroll_defaults` 而非 `payroll_settings`**
       - `shop_settings`：分店参数覆盖 (`shop_settings`)
     - 同时优化“动作标识”筛选体验：保留自由输入框的同时，提供几个常用动作快捷点选 Badge/按钮（如 `setup.manager`、`auth.login`、`user.approve`、`user.disable`、`user.role`、`shop.create`、`settings.payroll-defaults`、`settings.shop`），店长一键点击即可精准过滤对应审计事件。

3. **`[P1-F2]` 防止店长在人员管理列表中误点本人「重置密码」导致瞬时踢下线丢码**
   - 修改 `src/pages/app/StaffPage.tsx`：
     - 在表格操作列下拉菜单中，当 `isSelf`（`item.id === currentUser.id`）为 `true` 时，**不要渲染「重置密码」**，改为渲染「修改本人密码」菜单项（点击 `navigate("/app/account")`）；
     - 当店长对本人执行「停用账号」（`type === "disable" && target.id === currentUser.id`，在有多名在职店长时合法）成功后，不要再去请求 `invalidateQueries(["users"])` 触发无意义的 `401`，而是关闭弹窗并调用 `await refreshBootstrap()`（平滑切回未登录态并提示“您已停用本人账号，会话已注销”）。

4. **`[P2-SEC-4]` 角色手机壳子守卫完善与开发测试依赖 `vitest` 安全升级**
   - 在 `src/layouts/MobileEmployeeShell.tsx` 中，若当前登录用户 `user.role === "manager"`，渲染 `<Navigate to="/m/shifts-query" replace />`，确保店长在手机端始终进入店长专属的班次查询页（符合 PRD“店长不参与抢班”边界）。
   - 升级开发依赖 `vitest`（及配套 `@vitest/*` 如有）至修复 `GHSA-5xrq-8626-4rwp` / `GHSA-67mh-4wv8-2f99` 公告的安全版本（例如 `npm install -D vitest@^3.2.4`，注意保持 `react@^18.3.1` 不变！若升级后 `vitest.config` / `vite.config.ts` 类型有细微调整一并适配），运行 `npm audit --omit=dev` 确认生产依赖 `0 vulnerabilities`，并确保 `npx vitest run` 与 `npm run build` 100% 零报错通过。

## 3. 完成标准（实跑贴出输出）
1. `npx vitest run` 全部单测（含新增 CSRF 自动刷新重试与注销失败保护测试）通过。
2. `npm run build`（`tsc --noEmit && vite build`）零报错通过。
3. `npm audit --omit=dev` 生产依赖漏洞数为 `0`（并贴出 `npm audit` 摘要）。
4. `git status --short` 确认只修改了 `frontend/` 目录。
