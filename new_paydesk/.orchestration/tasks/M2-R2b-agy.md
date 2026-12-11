# 任务卡 M2-R2b-agy：续跑完成 M2 前端 `App.tsx` 路由收口、全套 M2 单测与构建清零

你是 PayDesk 项目的前端全量工程师。上一轮 `M2-R2-agy` 在已完成绝大部分代码文件（`schema.d.ts`、`src/api/m2.ts`、`EmployeeShell.tsx`、`EmployerShell.tsx`、`src/features/*` 全部 9 个数据 Hooks、`src/pages/employee/*` 与 `src/pages/employer/*` 全部页面）后，在最后一步因 429 配额耗尽中断，尚未更新 `src/App.tsx`、尚未补齐 M2 新增 Vitest 测试与实跑 `npm run build`。

请立即接续收尾！

## 1. 必读上下文与红线约束
1. 先完整阅读原始任务卡：`D:/Agent_project/chatgpt/PayDesk/new_paydesk/.orchestration/tasks/M2-R2-agy.md`（必须 100% 遵守其中第 1~4 节全部红线、`shadcn/ui` 规范、受控表单 `useEffect` 防坑铁律与 Headless Hook/UI 分离规范）。
2. **只允许修改/新增 `D:/Agent_project/chatgpt/PayDesk/new_paydesk/frontend/` 内的文件**；严禁触碰 `backend/`、`scripts/`、`docs/`；严禁执行 `git commit` / `git reset` / `git checkout`。

## 2. 本次续跑收尾清单
1. **检查上一轮末尾文件完整性**：
   - 检查 `src/pages/employer/EmployerGrabPlansPage.tsx`、`src/pages/employer/EmployerShiftChangesPage.tsx`、`src/pages/auth/{LoginPage,SetupPage,RegisterPage,AccountStatusPage}.tsx`、`src/pages/employer/{ShopsPage,StaffPage,AuditLogsPage}.tsx`、`src/pages/shared/{AccountPage,MilestonePlaceholderPage}.tsx` 是否完整无截断，且内部跳转全部已更新为 `/employee/*` 或 `/employer/*`（零残留 `/app/` 或 `/m/`）。
2. **完成 `src/App.tsx` 三段式角色硬隔离路由收口 + `VITE_BASE_PATH` 支持**：
   - 导出纯函数 `resolveRouterBasename(baseUrl?: string)` 并在 `<BrowserRouter basename={resolveRouterBasename(import.meta.env.BASE_URL)}>` 中挂载；
   - 按 `M2-R2-agy.md` 第 3.2 节完整挂载：
     - 未初始化 → `/setup`
     - 未登录 → `/login`、`/register`（其余跳 `/login`）
     - 非 `approved` → `/account-status`
     - `employee` (`approved`) → `EmployeeShell`（`/employee`、`/employee/grab`、`/employee/schedules`、`/employee/work`、`/employee/chat`、`/employee/wages`、`/employee/account`；访问 `/`、`/login`、`/employer/*` 或未知路径一律 `<Navigate to="/employee" replace />`）
     - `manager` (`approved`) → `EmployerShell`（`/employer`、`/employer/schedules`、`/employer/grab-plans`、`/employer/shift-changes`、`/employer/shops`、`/employer/staff`、`/employer/audit-logs`、`/employer/account` 及全部 M3~M5 规划路由占位页 `/employer/handoff`、`/employer/chat`、`/employer/reviews`、`/employer/formulas`、`/employer/payroll`、`/employer/adjustments`、`/employer/wages`、`/employer/daily-ledgers`、`/employer/expenses`、`/employer/profit-reports`、`/employer/import`、`/employer/backups`；访问 `/`、`/login`、`/employee/*` 或未知路径一律 `<Navigate to="/employer" replace />`）。
3. **翻新既有单测并新增 M2 专项 Vitest 单元测试**：
   - 修复/更新 `src/__tests__/app-routing.test.tsx` 与 `src/pages/employer/__tests__/*` 使其对齐新路由体系；
   - 新增 M2 单元测试（如 `src/__tests__/m2-workflows.test.tsx`），真实覆盖：
     1. 角色硬隔离重定向（员工访问 `/employer/schedules` 跳 `/employee`；老板访问 `/employee/grab` 跳 `/employer`）与 `resolveRouterBasename("/paydesk/") === "/paydesk"`；
     2. **红线 4 打卡解耦**：当 `workStarted: true` 且 `shopCheckins: [{ shopId: "s1", shopName: "小婵租号", checkedIn: false, enteredAt: null }]` 时，断言渲染 `未打卡` 与锁定标志，绝不把 `workStarted` 渲染为“已打卡”；当 `checkedIn: true` 时正确展示打卡时间；
     3. **员工三轮抢班与 `useSubmitIntent` 幂等**：勾选同日同班多家有余位门店提交抢班，模拟首次网络异常后点击重试，断言两次请求头 `X-Request-Id` 完全一致；
     4. **退转换班与店长只读**：员工发起退班/换班及接收方同意（含后端返回 200 `status: "invalid"` 时的失效提示）；店长访问 `/employer/shift-changes` 断言无同意/拒绝代审批按钮；
     5. **受控表单防坑回归**：在排班或抢班计划弹窗中输入文字，断言不会被 `useEffect` 重置清空。
4. **实跑构建与红线自检清零**：
   - 运行 `npx vitest run` 确保 100% 全绿（0 failed）；
   - 运行 `npm run build`（`tsc --noEmit && vite build`）确保 0 TypeScript 错误、0 构建告警/错误；
   - 扫描 `src/` 确认无原生 `alert(` / `confirm(` / `prompt(`、无小写裸 `<select`、无残留 `"/app/` 或 `"/m/` 旧路由路径（测试中断言旧路径重定向除外）。
