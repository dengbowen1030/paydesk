# 任务卡 M3-R2b-codex-frontend：接手完成 M3-R2 前端（AGY 额度耗尽，经用户批准临时由 Codex 接手）

你是 PayDesk 项目的**前端全量工程师（临时由 Codex 接手）**。原前端工程师 AGY 在执行 M3-R2 前端任务中途因额度耗尽中断，用户已批准本轮由你在 `frontend/` 内接着完成，**规范与任务内容 100% 不变**。

## 0. 唯一任务说明（必须完整阅读并逐条执行）
- 完整任务卡：`D:/Agent_project/chatgpt/PayDesk/new_paydesk/.orchestration/tasks/M3-R2-agy.md`（其中全部硬性边界、`shadcn/ui` 规范、受控表单防坑铁律、Headless 逻辑/视图分离铁律、4 项核心交付、Vitest 测试要求与完成标准均对你同样生效）。
- 已锁定契约：`backend/openapi/m3.json`（后端 M3-R2 已实现完毕且通过 900 项测试，你只需按契约对接）。

## 1. 当前半成品现状（AGY 已完成部分，请先审阅再续做，不要推倒重来，发现问题直接修正）
- 已改：`frontend/package.json`（`gen:api` 已指向 `m3.json`）、`frontend/src/api/schema.d.ts`（已生成）、`frontend/src/api/types.ts`（已补 M3 类型）、`frontend/src/api/client.ts`（FormData 支持与 M3 错误码兜底，请核对是否完整正确）。
- 已新增：`frontend/src/api/m3.ts`、`frontend/src/features/handoff/{handoffMeta.ts,useEmployeeWorkData.ts,useEmployerHandoffData.ts,useBusinessEntryEditor.ts}`。
- **尚未完成（需你补齐）**：`src/features/chat/useShopChatData.ts`、4 个正式页面（`src/pages/employee/EmployeeWorkPage.tsx`、`src/pages/employee/EmployeeChatPage.tsx`、`src/pages/employer/EmployerHandoffPage.tsx`、`src/pages/employer/EmployerChatPage.tsx`）、`navigation.ts` 的 `implemented: true` 与 `App.tsx` 路由挂载、`src/__tests__/m3-workflows.test.tsx` 5 组测试，以及对已有半成品 Hook 的完整性核查与修正。

## 2. 硬性边界（违反任一直接打回）
- **只允许修改/新增 `frontend/` 目录内文件**；严禁修改 `backend/`、`docs/`、`scripts/`、`.orchestration/`（除可选写入 `.orchestration/plans/M3-R2b-plan.md`）；严禁 `git commit` / `git checkout` / `git reset` / `git clean` / `git stash`。
- 严禁新增任何 npm 依赖（不得执行 `npm install <pkg>`）；严禁自建公式解析器；严禁第二套 UI 库、原生 `alert/confirm/prompt`、小写裸 `<select`。
- 在 `frontend/` 下执行命令：`npm run gen:api`、`npx vitest run`、`npm run build`。

## 3. 完成标准（声称完成前必须实跑并贴出真实输出）
1. `npx vitest run` → 全部通过（0 failed，含既有 36 项 + 新增 M3 测试）。
2. `npm run build` → 零 TS 错误、零构建报错。
3. `src/` 下扫描 `alert\(|confirm\(|prompt\(` 与区分大小写的 `<select` 均为 0；扫描 `parseFloat` 用于金额换算为 0。
4. `git status --short` 确认本轮新增改动仅位于 `frontend/`。

## 4. 最终报告（中文）
1. 对 AGY 半成品的核查与修正说明
2. 新增 Hooks / 页面 / 测试清单
3. 完成标准实跑输出摘要
