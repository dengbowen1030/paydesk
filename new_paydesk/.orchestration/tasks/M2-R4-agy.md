# 任务卡 M2-R4-agy：清零 M2-R3 前端审查项（同步 `SessionUserPublic` 移除员工提成比例展示 + 跨标签切号 CSRF 重试防护）

你是 PayDesk 项目的前端全量工程师。本轮为 **Milestone 2 · Round 4（缺陷清零回归轮）**。
后端已完成 `M2-R4-codex` 并更新了 `backend/openapi/m2.json`（将认证会话接口 `/auth/me`、`/auth/login`、`/auth/password`、`/auth/register`、`/setup/manager` 返回的用户模型拆分为不含 `rateBp` 的 `SessionUserPublic`，仅店长 `/users/*` 保留含 `rateBp` 的 `UserPublic`）。

请先阅读审查报告 `D:/Agent_project/chatgpt/PayDesk/new_paydesk/.orchestration/reviews/M2-R3.md`，定点完成以下 2 项前端修复并跑通全量测试与构建！

## 1. 硬性约束
- **只允许修改/新增 `D:/Agent_project/chatgpt/PayDesk/new_paydesk/frontend/` 内文件**；严禁触碰其他目录，严禁执行 `git commit`。
- 严格遵守 `shadcn/ui` 规范、受控表单 `useEffect` 防坑铁律与 Headless Hook/UI 分离规范。

## 2. 本轮 2 项定点修复清单

### 修复 1（P1-01 前端同步）：重新生成 OpenAPI 类型并移除员工账号页提成比例展示
1. 运行 `npm run gen:api` 从最新 `../backend/openapi/m2.json` 重新生成 `src/api/schema.d.ts`。
2. 更新 `src/api/types.ts`、`src/contexts/AuthContext.tsx` 等关联类型定义（区分当前登录会话用户 `SessionUserPublic` 与店长人员管理列表中的 `UserPublic`）。
3. 修改 `src/pages/shared/AccountPage.tsx`：**彻底删除向 `employee` 展示「个人专属提成比例 / `rateBp`」的区块**（PRD 2.3 节规定提成比例对员工保密）。
4. 在 Vitest 测试中更新 mock 用户结构并新增断言：员工访问 `/employee/account` 页面绝不出现“提成比例”字样或比例数值。

### 修复 2（P2-04 前端安全加固）：多标签页切换账号时拦截旧页面 CSRF 自动重发
- **场景**：浏览器标签页 1 停留在员工 A 的抢班页，用户在标签页 2 退出并登录了员工 B（或店长）；回到标签页 1 点击提交时，旧 `X-CSRF-Token` 失效触发 `403 CSRF_INVALID`，`src/api/client.ts` 自动请求 `/api/v1/auth/me` 同步最新令牌。
- **修复要求**：
  1. 在 `src/api/client.ts` 中维护当前内存绑定的登录用户标识 `sessionUserId: string | null`（在 `captureAuthSessionCsrf` 时同步记录 `data.user.id`，退出登录或重置时清空，并允许 `AuthContext` 同步设置；扩展 `ApiLifecycleHooks` 增加 `onIdentityChanged?: (nextUser: SessionUserPublic) => void`）。
  2. 当非公开写接口收到 `403 CSRF_INVALID` 并请求 `/api/v1/auth/me` 成功拿到 `meJson` 时：
     - 若请求发起前已记录 `expectedUserId` 且 `meJson.user.id !== expectedUserId`（或角色发生变化）：**严禁使用新账号的 CSRF Token 自动重发旧请求！** 应更新最新 `sessionCsrfToken` 与 `sessionUserId`，触发 `lifecycleHooks.onIdentityChanged?.(meJson.user)` 让 `AuthContext` 立即切换当前用户并清空旧 Query 缓存，同时抛出清晰的 `ApiClientError`（如 `status: 409, code: "VERSION_CONFLICT"` 或保留 `403 FORBIDDEN`，文案：`检测到当前浏览器登录账号已切换，原操作已安全拦截，界面已同步为最新账号`）。
     - 仅当 `expectedUserId === null || meJson.user.id === expectedUserId` 时，才按原逻辑透明重试一次写请求。
  3. 在 `src/api/__tests__/client.test.ts` 中新增单元测试覆盖“同一用户 CSRF 刷新透明重试成功”与“跨账号切换时拦截重发并触发 `onIdentityChanged`”两种分支！

## 3. 完成标准
1. `npm run gen:api` 成功同步最新 `schema.d.ts`。
2. `npx vitest run` → **100% 全绿（0 failed）**。
3. `npm run build`（`tsc --noEmit && vite build`）→ **0 错误**。
4. `frontend/src/` 下原生弹窗、小写 `<select`、残留 `/app/` 或 `/m/` 扫描均为 `0`。
