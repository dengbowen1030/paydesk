# 任务卡 M3-R2-agy：M3 前端契约接入 + Headless Hooks 分离 + 当班工作台/全店交接查阅/分店业务群聊全套双端视图

你是 PayDesk（租号店管家在线版）项目的**前端全量工程师**。总控将逐行审查你的 Git Diff 并在真实浏览器双视口（`1440×900` 电脑屏与 `390×844` 手机屏）下实测验收。
工作目录：`D:\Agent_project\chatgpt\PayDesk\new_paydesk\frontend`（Windows + PowerShell）。

## 0. 必须先读（唯一事实来源与已锁定契约 `contract-m3`）
1. `D:/Agent_project/chatgpt/PayDesk/new_paydesk/docs/01-PRD产品需求文档.md`（v1.3 定稿版）——重点：第 3.2/3.3 节端侧体验、第 4 章 M5（上班入口与两层权限）/ M6（上下班凭证）/ M7（6 类业务双归属）/ M8（分店群聊）。
2. `D:/Agent_project/chatgpt/PayDesk/new_paydesk/docs/02-系统设计方案与实施方法.md`（v1.3 定稿版）——重点：1.2 Headless Hook/UI 1:1 物理分离架构、4.2 两层权限、4.3 真实打卡状态解耦、4.4 幂等 `requestId` 生命周期。
3. `D:/Agent_project/chatgpt/PayDesk/new_paydesk/docs/03-项目交接与续跑总控手册.md`——重点：1.4 七条红线、1.5 内联前端规范、7.1 M3 四大交付范围。
4. 已锁定后端 OpenAPI 契约：`D:/Agent_project/chatgpt/PayDesk/new_paydesk/backend/openapi/m3.json`。
5. 现有前端代码：`src/App.tsx`、`src/config/navigation.ts`、`src/api/{client,m1,m2,types}.ts`、`src/hooks/{useSubmitIntent,useServerTime}.ts`、`src/components/{ui,shared}/`、`src/features/`、`src/pages/`。

## 1. 硬性边界与禁令（违反任一条直接打回）
- **并行工作区隔离铁律（极其重要！）**：后端子 Agent 正在同一工作区并行修改 `backend/`！**你只允许修改/新增 `D:/Agent_project/chatgpt/PayDesk/new_paydesk/frontend/` 目录内的文件**，严禁修改 `frontend/` 以外任何文件，**严禁执行 `git commit` / `git checkout` / `git reset` / `git clean` / `git stash`**！
- **严禁新增任何第三方 npm 包**（复用现有 `package.json` 依赖）。
- **严禁自建前端公式解析器**。

## 2. 强制内联前端设计 Skill、`shadcn/ui` 规范与防坑铁律（必须 100% 遵守）
1. **唯一组件库**：统一复用 `frontend/src/components/ui/` 已有的 22 个 `shadcn/ui` 组件与 `lucide-react` 图标，以及 `src/components/shared/` 通用组件（`<ShopCheckinBadges />`、`<MoneyText />`、`<StatusBadge />`、`<ConfirmActionDialog />`、`<EmptyState />`、`<TableSkeleton />`、`<ForbiddenCard />`）；**严禁引入第二套 UI 库；严禁原生 `alert()` / `confirm()` / `prompt()`；严禁原生小写裸 `<select>`（一律使用 `@/components/ui/select` 或 Tabs/按钮组）**。
2. **克制财务风视觉（Light Mode）**：画布 `bg-slate-50`，卡片 `bg-white border border-slate-200 shadow-sm rounded-lg`，主按钮深色 `slate-900`，严禁花哨大渐变/霓虹色；语义色固定：
   - `emerald`：已点击上班（真实打卡）/ 已核对确认（`confirmed`）/ 在营 / 窗口内可访问
   - `rose`：拒绝 / 超出 24h 不可改提示 / 危险操作 / 错误警示
   - `amber`：待核对（`pending`）/ 24h 修改倒计时临期提醒 / 历史只读提示
   - `slate`：历史归档只读 / 已停用门店 / 未打卡 / 已退出最近 4 人窗口
3. **财务排版**：所有金额、24h 修改剩余倒计时、日期时间、版本号、消息时间、人数统计**强制加 `tabular-nums`**；表格金额列与数字列（含 `TableHead`）强制 `text-right`；分类业务金额录入转换为整数分（`amountCents`）时必须用精确整数换算（如 `parseYuanToCents` / 字符串拆分或整数运算，严禁 `parseFloat(v) * 100` 浮点精度漂移！）。
4. **双端自适应硬约束**：
   - 手机端 `< 768px`：单列卡片排布、**零横向滚动条（`scrollWidth <= innerWidth`）**、所有主按钮/上传触发器/发送按钮/Tab 点击热区 **`>= 44px`**（`min-h-[44px]`）、筛选使用底部 `Sheet`（`side="bottom"`）；
   - 电脑端 `>= 1024px`：左侧 `240px` 可折叠导航 + 宽屏分栏/右侧 `Sheet` 或 `Dialog` 详情与编辑抽屉。
5. **受控表单防坑铁律 + Headless 逻辑分离铁律（重中之重！）**：
   - **React 受控表单防坑铁律**：在使用 `useSubmitIntent()` 的任何组件或 Hook 中，**`useEffect` 依赖数组严禁放入整个 `submitIntent` 对象！只允许解构稳定的 `const { resetIntent } = submitIntent` 并仅依赖具体实体标识/版本号（如 `[open, shiftId, phase, version, resetIntent]`），防止用户每次在输入框打字触发重绘清空已填内容！**
   - **Headless 逻辑层与视图层 1:1 物理分离铁律**：M3 全部接口请求、轮询、游标分页、图片上传状态、24h 倒计时校准、窗口退出缓存清理与 `useSubmitIntent` 提交逻辑，**必须全部抽离至独立的 `src/features/handoff/use*.ts` 与 `src/features/chat/use*.ts` Hook 中**；`src/pages/employee/*` 与 `src/pages/employer/*` 页面 `.tsx` 只保留干净清爽的视图渲染组装，为 M5.5 Figma → React 重设计铺路！

## 3. 本轮四大核心交付任务

### 3.1 生成 M3 OpenAPI 类型、扩展 `FormData` 上传支持与封装 `src/api/m3.ts`
1. 将 `frontend/package.json` 中的 `"gen:api"` 更新为：
   `"gen:api": "openapi-typescript ../backend/openapi/m3.json -o src/api/schema.d.ts"`
   并实跑 `npm run gen:api` 更新 `src/api/schema.d.ts`。
2. 更新 `src/api/types.ts`：导出 M3 全部请求/响应/枚举类型（`HandoffWorkspaceResponse`、`EmployeeHandoffWorkspaceResponse`、`ManagerHandoffWorkspaceResponse`、`WorkCheckInRequest`、`WorkCheckInResponse`、`HandoffRecordsResponse`、`HandoffShiftBundle`、`ShiftBrief`、`ProofPhase`、`ReviewCheckStatus`、`UploadedFileResponse`、`ProofItem`、`ShiftProofsResponse`、`SaveProofShopItem`、`SaveProofBatchRequest`、`SaveProofBatchResponse`、`BusinessType`、`AttributionMode`、`BusinessEntryItem`、`ShiftBusinessEntriesResponse`、`BusinessTargetsResponse`、`SaveBusinessEntryRequest`、`SaveBusinessEntryResponse`、`ChatShopItem`、`ChatMessageItem`、`ChatShopsResponse`、`ChatMessagesResponse`、`SendChatMessageRequest`、`SendChatMessageResponse` 等）及判别守卫函数。
3. 更新 `src/api/client.ts`：
   - 在 `ERROR_FALLBACK_MESSAGES` 中补齐 7 个 M3 新增错误码（`SHOP_WINDOW_FORBIDDEN`、`ARTIFACT_EDIT_EXPIRED`、`WORK_ENTRY_OUT_OF_WINDOW`、`PROOF_CONFLICT`、`BUSINESS_CONFLICT`、`CHAT_READ_ONLY`、`INVALID_IMAGE`）的中文兜底提示（保持优先展示后端返回的精确中文 `error.message`）；
   - **原生支持 `FormData`（`multipart/form-data`）请求**：在 `apiRequest` 中判断 `const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;`——当 `isFormData` 为 `true` 时，**不要手动设置 `headers["Content-Type"] = "application/json"`**（交由浏览器自动附带 `multipart/form-data; boundary=...`），并将 `body: options.body` 直接传给 `fetch`，同时完整保留 `X-CSRF-Token` 自动注入、403 CSRF 自动刷新重试（跨标签切号拦截）及统一错误解析！
4. 新建 `src/api/m3.ts`：完整封装 M3 全部 17 个接口方法（含 `getHandoffWorkspace`、`checkInWork`、`getHandoffRecords`、`getShiftProofs`、`uploadProofImage`、`saveProofBatch`、`getProofFileUrl`、`getShiftBusinessEntries`、`getBusinessTargets`、`uploadBusinessImage`、`saveBusinessEntry`、`getBusinessFileUrl`、`getChatShops`、`getChatMessages`、`uploadChatImage`、`sendChatMessage`、`getChatFileUrl`；其中受保护图片 URL 辅助函数返回 `/api/v1/proofs/files/${encodeURIComponent(fileId)}` 等相对 API 路径，配合会话 Cookie 与 `<img>` 直接安全渲染；另外 `sendChatMessage` 与 `uploadChatImage` 可选透传当前查看的 `date` 查询参数 `?date=YYYY-MM-DD` 以触发跨零点/历史日期服务端只读保护）。

### 3.2 激活路由与导航配置（`navigation.ts` + `App.tsx`）
1. 在 `src/config/navigation.ts` 中，为 `employee-work`（`/employee/work`）、`employee-chat`（`/employee/chat`）、`employer-handoff`（`/employer/handoff`）、`employer-chat`（`/employer/chat`）4 个导航项加上 `implemented: true`。
2. 在 `src/App.tsx` 中挂载 4 个正式页面组件：
   - 员工路由树：`<Route path="work" element={<EmployeeWorkPage />} />`、`<Route path="chat" element={<EmployeeChatPage />} />`
   - 店长路由树：`<Route path="handoff" element={<EmployerHandoffPage />} />`、`<Route path="chat" element={<EmployerChatPage />} />`

### 3.3 Headless Hooks 与 4 个业务页面完整实现

#### A. 员工当班工作台（`src/features/handoff/useEmployeeWorkData.ts` + `src/pages/employee/EmployeeWorkPage.tsx`）
采用清晰易用的响应式分区 / `Tabs` 结构（手机端热区 `>= 44px`，无横向溢出）：
1. **顶部「今日 / 跨零点当班打卡」区**：
   - 读取 `GET /handoff/workspace` 展示本人今日及跨零点凌晨班排班卡片、每店真实打卡徽章 `<ShopCheckinBadges />`（红线 4：`workStarted` 仅展示为“排班已锁定”，绝不当作“已打卡”！），以及本人当前所处的各店「最近 4 人窗口」状态；
   - 对 `canStartWork === true`（或尚有负责门店未打卡且在班次时段内）的排班，支持勾选本班负责门店并点击「立即上班打卡」（`POST /handoff/check-in` + `useSubmitIntent`），打卡成功后同时刷新 `handoff` 与 `schedules` 缓存，使全站打卡徽章即时变绿！
2. **「本班凭证上传 & 6 类分类业务录入」工作区**（支持选择本人排班或从下方关联记录点开编辑）：
   - **上下班防伪凭证面板（`start` 上班凭证 / `end` 下班凭证）**：
     - 支持按班次负责的单个或多个门店同时准备材料，每店包含：**1 张主图**（必传）+ **0~3 张补充图**（选传，支持 PNG/JPEG/WebP 预览与移除）+ **备注**（`<= 2000` 字）；选择图片后立即调用 `POST /proofs/upload` 上传并展示受保护缩略图；
     - 若该店已有凭证（`version >= 1`），展示核对状态（`待核对` / `已确认`）、**基于服务端时间校准的 24 小时可修改剩余倒计时（`tabular-nums`）**、修改原因输入框（修改时必填 `1~500` 字）及历史版本折叠记录；满 24 小时后员工端表单自动置为只读提示“首次提交已满 24 小时，如需更正请联系店长”；
     - 底部「一键批量保存凭证」调用 `POST /proofs/save-batch`（`useSubmitIntent` 锁定同一 `X-Request-Id`）。
   - **6 类分类业务双归属录入面板**：
     - 列表展示当前班次相关的分类业务（区分「本班提交」与「他班代录归属给我」标签、核对状态、金额 `<MoneyText />`、截图缩略图、24h 内本人提交项显示「编辑」按钮，他人代录归属给我的项严格只读不显示编辑按钮）；
     - 「新增 / 编辑分类业务」抽屉或弹窗：
       - 新建打开时生成稳定的草稿 `entryId`（如 `biz-${crypto.randomUUID()}`，满足 `[A-Za-z0-9_-]{16,80}`，打字时绝不重新生成！）；
       - 6 类业务选择器（`Select`）：`refund`（退款）、`transfer`（转账）、`usedDeposit`（顾客用存款/佣金）、`deposit`（顾客存款）、`cost`（成本）、`afterSales`（售后）；
       - 所属门店（`Select`）、正数金额输入（元转整数分精确换算 `amountCents > 0`）、发生时间（默认当前北京时间，提交时确保转为带 `+08:00` 时区的 ISO8601 字符串）、1~3 张凭证截图上传（`POST /business-entries/upload`）、备注（`<= 2000` 字）；
       - **双归属选择器**：支持切换 `window`（按实际上班打卡窗口自动归属：调用 `GET /shifts/{shiftId}/business-targets` 列出 `windowShifts` 供选择归属员工及对应班次）与 `manual`（手动选择指定日期的历史有效排班 `dateShifts`）；
       - 编辑已有业务（`version >= 1`）时必填修改原因（`1~500` 字），通过 `PUT /business-entries/{entryId}` + `useSubmitIntent` 保存。
3. **「同店近期交接记录 & 我的关联记录」查阅区**：
   - 支持按日期与门店筛选调用 `GET /handoff/records`；清晰提示两层权限规则：同店他人记录仅在处于该店「最近 4 人窗口」内时只读可见；本人提交的凭证/业务及归属本人的业务即使退出窗口仍始终可见，且 24 小时内提交人可直接点击修改！

#### B. 店长当班记录全店查阅与修订台（`src/features/handoff/useEmployerHandoffData.ts` + `src/pages/employer/EmployerHandoffPage.tsx`）
1. 顶部提供日期选择（上一天 / 今天 / 下一天 / 日期输入）与门店筛选（全部门店 / 指定门店），展示各门店当前「最近 4 位上班打卡员工」实时窗口卡片（`windowShops`）。
2. 按班次展示全店当班交接包（`bundles`）：
   - 班次头展示员工姓名、班次时段、负责门店、`<ShopCheckinBadges />` 分店真实打卡状态与时间、`workStarted` 排班锁定标记；
   - **上下班凭证对比区**：按门店并排展示 `上班凭证(start)` 与 `下班凭证(end)` 主图/补图（点击可放大查看原图）、备注、核对状态徽章（`pending` 待核对 / `confirmed` 已核对）、版本历史；对**已由员工提交过**的凭证，店长可点击「修订凭证」在抽屉/弹窗中替换或增删图片、修改备注并填写必填修订原因（`1~500` 字）后保存（提示修订将自动使已核对状态回退为待核对）；对员工尚未首次提交的空凭证，按 PRD 规则展示“待当班员工首次提交”；
   - **6 类分类业务双归属明细与代录/修订区**：清晰展示每笔业务的类型、`<MoneyText cents={item.amountCents} />`、发生时间、**原提交班次 → 计薪归属班次（`sourceShift` → `targetShift`）双轨对照**、截图预览、核对状态与修订历史；支持店长随时在指定有效班次下「代录新业务」或「修改已有业务」（必填原因）。

#### C. 分店业务群聊（共用 Hook `src/features/chat/useShopChatData.ts` + 员工页 `EmployeeChatPage.tsx` + 店长页 `EmployerChatPage.tsx`）
1. **门店切换与窗口状态栏**：
   - 调用 `GET /chat/shops` 获取当前可访问门店列表；支持切换 `全部可看门店 (all)` 与单店频道（发送消息时若当前在 `all` 视图，提供发送目标门店选择器 `Select`，单店视图自动锁定当前店）；
   - 若员工当前不在任何门店的最近 4 人窗口内（`items.length === 0`），展示友好的 `<EmptyState />` 引导去「当班工作台」点击上班打卡后再进入对应分店群聊。
2. **日期归档、搜索、游标翻页与 3 秒增量轮询**：
   - 顶部支持切换北京时间日期（默认今日 `todayBeijing`；切换到过去日期时展示醒目 `amber/slate`「历史日期归档 · 只读」横幅并隐藏/禁用底部发送栏）与关键词搜索框 `q`（搜索文字或发送人姓名，防抖查询）；
   - 顶部若 `hasMore === true` 展示「加载更早消息」按钮（传 `before: oldestCursor` 向上拼接历史消息且去重保序）；
   - 当查看 `date === todayBeijing` 且无搜索词时，启用 **3 秒定时增量拉取**（传 `after: cursor` 将新消息平滑追加到底部，无闪烁！）。
3. **图文消息发送栏**：
   - 当所选门店 `canSend === true` 且 `isReadOnlyDate === false` 时开放：支持输入文字（`<= 2000` 字）+ 上传 1~3 张聊天图片（`POST /chat/upload?date=...` 实时预览缩略图并可移除），点击发送调用 `POST /chat/messages?date=...`（接入 `useSubmitIntent` 防连点与断网同号重试）；停用门店展示「该门店已停用，群聊仅供历史查阅」。
4. **退出最近 4 人窗口即时清缓存铁律（PRD 4.M8 必查红线！）**：
   - 在 `useShopChatData.ts` 中：一旦 `GET /chat/messages`、`POST /chat/messages` 或 `POST /chat/upload` 返回 **`403`（特别是 `code === "SHOP_WINDOW_FORBIDDEN"` 或 `"FORBIDDEN"`）**，或者刷新 `GET /chat/shops` 发现某门店已不在 `accessibleShopIds` 中，**必须立即清空内存中该门店（或全部失去权限门店）的消息列表状态与 TanStack Query 缓存（`queryClient.removeQueries`）**，并用 `toast` 提示“您已退出该店最近 4 人当班窗口，群聊权限已收回”，绝不在界面上残留已失权门店的旧聊天记录！

### 3.4 Vitest 自动化测试扩充（`src/__tests__/m3-workflows.test.tsx`）
新增并实跑 M3 核心前端自动化测试（确保既有 36 项测试 + 新增 M3 测试 100% 全绿）：
1. **当班打卡与真实打卡徽章测试**：渲染 `/employee/work`，展示待打卡排班并点击「上班打卡」，验证 `POST /api/v1/handoff/check-in` 携带 `X-Request-Id` 与 `X-CSRF-Token`，且 `workStarted=true` 但 `checkedIn=false` 时绝不误标为“已打卡”。
2. **凭证批量保存与断网同号重试测试**：模拟上传主图（`FormData` 不强制覆盖 `Content-Type: application/json`）并提交 `POST /api/v1/proofs/save-batch`，首次模拟网络失败后点击重试，断言两次请求复用完全相同的 `X-Request-Id`。
3. **6 类分类业务双归属与整数分换算测试**：测试录入金额如 `"12.34"` 元精确提交 `amountCents: 1234`（无浮点误差），验证他人代录归属本人的业务 `canEdit: false` 时只读展示不渲染修改按钮。
4. **群聊退出最近 4 人窗口即时清空缓存测试（必测！）**：先成功加载某门店群聊消息显示在界面上，随后模拟第 5 人打卡挤出使轮询/切换收到 `403 SHOP_WINDOW_FORBIDDEN`，断言原先渲染在页面上的群聊消息正文立即从 DOM 与缓存中清除！
5. **受控表单打字防清空回归测试**：在分类业务弹窗或凭证修改弹窗中连续输入备注与修改原因，断言输入框内容不被 `useEffect` 重置清空。

## 4. 完成标准（声称完成前必须逐条实跑并确认全绿）
1. `npm run gen:api` 成功从 `../backend/openapi/m3.json` 生成最新 `src/api/schema.d.ts`。
2. `npx vitest run` → **全部测试 100% 通过（0 failed）**。
3. `npm run build`（`tsc --noEmit && vite build`）→ **零 TypeScript 错误、零构建报错**。
4. 在 `src/` 下扫描原生 `alert\(|confirm\(|prompt\(` 与区分大小写的小写裸 `<select` 结果均为 0。
5. 确认仅修改/新增了 `frontend/` 下的文件，未触碰 `backend/` 或其他目录，未执行 `git commit`。
