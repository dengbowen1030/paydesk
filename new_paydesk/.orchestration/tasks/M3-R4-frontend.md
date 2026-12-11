# 任务卡 M3-R4-frontend：清零 M3-R3 前端审查项（P1-01 同角色切号状态重置 + P1-02 代录徽章视角修正 + P2-01 交接失权清缓存）

你是 PayDesk 项目的**前端工程师（经用户授权由 Codex 执行）**。请阅读 `.orchestration/reviews/M3-R3.md` 中的 **P1-01、P1-02、P2-01**，严格在 `frontend/` 目录内完成修复与 Vitest 回归测试。

## 1. 硬性边界
- **并行隔离铁律**：另一子 Agent 正在并行修改 `backend/`！**你只允许修改/新增 `frontend/` 目录内文件**，严禁触碰 `backend/`、`docs/`、`scripts/`、`.orchestration/`；严禁执行 `git commit` / `git checkout` / `git reset` / `git clean`。
- 严禁新增 npm 包、原生 `alert/confirm/prompt` 或小写裸 `<select`。

## 2. 具体修复项

### 2.1 P1-01：同角色跨标签切号后彻底卸载重建页面子树并清理本地状态
1. 在 `frontend/src/App.tsx` 中：
   - 对已认证员工路由 `<Route path="/employee" element={<EmployeeShell key={`${user.role}:${user.id}`} />}>`（或包裹整个已认证 `<Routes key={`${user.role}:${user.id}`}>`）绑定基于 `user.role` 与 `user.id` 的唯一 React `key`！确保当跨标签页从员工 A 切换为员工 B（或店长 A 切换为店长 B）触发 `AuthContext` 更新 `user` 时，React 立即完整卸载旧账号挂载的所有页面组件（`EmployeeWorkPage`、`EmployeeChatPage`、`EmployerHandoffPage`、`EmployerChatPage` 等），彻底销毁旧账号的群聊消息快照、未发文字/图片草稿、已打开的业务编辑抽屉、凭证草稿与 `useSubmitIntent` 状态！
2. 在 `frontend/src/features/chat/useShopChatData.ts` 中双保险加固：
   - 读取 `const { user } = useAuth();`，当 `user?.id` 发生变化时，递增 `permissionVersion.current`、清空本地 `shops` / `snapshot` / 草稿 / `preview` 并移除聊天缓存，杜绝任何在途异步响应跨账号写入或二次点击误发前任账号草稿。

### 2.2 P1-02：修正 `BusinessEntryCard` 代录归属徽章的角色视角文案
1. 在 `frontend/src/components/handoff/HandoffDetails.tsx` 的 `BusinessEntryCard`（及调用方 `EmployeeWorkPage.tsx` / `EmployerHandoffPage.tsx`）中：
   - 传入可选 `viewerUserId?: string`（员工页传入 `data.user?.id`）；
   - 将原固定三元表达式 `entry.sourceShiftId === contextShiftId ? "本班提交" : "他班代录归属给我"` 修正为精准语义：
     - 若 `entry.sourceShiftId === contextShiftId`：当 `entry.targetShiftId === contextShiftId` 显示 `"本班提交"`，当 `entry.targetShiftId !== contextShiftId` 显示 `"本班代录至他班"`；
     - 若 `entry.sourceShiftId !== contextShiftId`：仅当 `!manager && viewerUserId && entry.targetShift.employeeId === viewerUserId` 时显示 `"他班代录归属给我"`，其余情况（如店长查阅或同店同事查阅他人排班）统一显示 `"他班代录归属本班"`！

### 2.3 P2-01：员工端交接记录遇 403 失权时禁止继续展示旧缓存他人记录
1. 在 `frontend/src/features/handoff/useEmployeeWorkData.ts` 中：
   - 当 `handoffRecordsQuery.isError`（尤其是 `handoffRecordsQuery.error instanceof ApiClientError && handoffRecordsQuery.error.status === 403`）时，`recordBundles` 必须返回空数组 `[]`（绝不继续回显旧 `handoffRecordsQuery.data`），并在捕获到 `403` 时清理对应的 `["handoff", "records", ...]` 缓存及关闭可能打开的 `previewImage`；
   - 同理，当 `shiftProofsQuery` 或 `shiftBusinessQuery` 返回 `403` 时，不继续渲染过期的他人班次材料。

## 3. 新增回归测试与完成标准
1. 在 `frontend/src/__tests__/`（如 `m3-workflows.test.tsx` 或新建 `m3-r4-security.test.tsx`）新增并实跑以下回归测试：
   - **同角色跨标签切号回归（P1-01）**：员工 A 在 `/employee/chat` 已加载消息并输入未发草稿文字 → 触发跨标签切号为同角色员工 B（例如发送触发 403 CSRF + `/auth/me` 返回员工 B）→ 断言员工 A 的旧聊天消息与草稿输入框立即被清空，不会残留给员工 B 误发；
   - **代录业务徽章多视角测试（P1-02）**：断言店长端 `/employer/handoff` 查看跨班代录业务显示 `"他班代录归属本班"`（绝不显示 `"他班代录归属给我"`），员工本人查看归属给自己的代录业务显示 `"他班代录归属给我"`；
   - **交接记录 403 失权清显测试（P2-01）**：员工在 `/employee/work` 先成功查看某门店交接记录，随后刷新返回 `403 SHOP_WINDOW_FORBIDDEN`，断言旧交接记录卡片立即从 DOM 消失并展示错误提示。
2. 实跑 `npx vitest run` → **全部测试 100% 通过（0 failed）**。
3. 实跑 `npm run build` → **0 TypeScript 错误、0 构建报错**。
4. 扫描 `src/` 下原生 `alert\(|confirm\(|prompt\(` 与区分大小写 `<select` 结果均为 0。
