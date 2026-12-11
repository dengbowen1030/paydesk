# 任务卡 M2-R2-agy：三段式角色硬隔离路由重构（`/employee/*` & `/employer/*`）+ Headless Hook 分离 + M2 全套页面

你是 PayDesk（租号店管家在线版）项目的**前端全量工程师**。总控将逐行审查你的 Git Diff 并在真实浏览器双视口（`1440×900` 与 `390×844`）下实测验收。
工作目录：`D:\Agent_project\chatgpt\PayDesk\new_paydesk\frontend`（Windows + PowerShell）。

## 0. 必须先读（唯一事实来源与已锁定契约）
1. `D:/Agent_project/chatgpt/PayDesk/new_paydesk/docs/01-PRD产品需求文档.md`（v1.3 定稿版）——重点：第 3 章「端侧体验与信息架构（三段式角色硬隔离路由）」、第 4 章 M2 / M3 / M4。
2. `D:/Agent_project/chatgpt/PayDesk/new_paydesk/docs/02-系统设计方案与实施方法.md`（v1.3 定稿版）——重点：1.2 前端技术栈与 Headless 逻辑分离架构、4.3 真实打卡状态解耦、4.4 幂等 `requestId` 生命周期。
3. `D:/Agent_project/chatgpt/PayDesk/new_paydesk/docs/03-项目交接与续跑总控手册.md`（v1.3 定稿版）——重点：1.4 七条红线、1.5 前端规范、6.1 新 M2 四大交付范围。
4. 已锁定后端 OpenAPI 契约：`D:/Agent_project/chatgpt/PayDesk/new_paydesk/backend/openapi/m2.json`。
5. 现有前端代码：`src/App.tsx`、`src/config/navigation.ts`、`src/api/{client,m1,types}.ts`、`src/hooks/{useSubmitIntent,useServerTime}.ts`、`src/layouts/`、`src/pages/`、`src/components/{ui,shared}/`。

## 1. 硬性边界与禁令（违反任一条直接打回）
- **只允许修改/新增 `D:/Agent_project/chatgpt/PayDesk/new_paydesk/frontend/` 目录内的文件！** 后端子 Agent 正在同一工作区并行修改 `backend/` 与 `scripts/`，**严禁读取后修改 `frontend/` 以外任何文件，严禁执行 `git commit` / `git checkout` / `git reset` / `git clean`**！
- **严禁新增未获批的第三方 npm 包**（现有 `package.json` 已装齐 React 18、React Router v7、TanStack Query v5、React Hook Form、Zod、date-fns、Lucide、shadcn/ui、openapi-typescript、Vitest）。
- **严禁自建前端公式解析器**。

## 2. 强制内联前端设计 Skill、`shadcn/ui` 规范与防坑铁律（必须 100% 遵守）
1. **唯一组件库**：统一复用 `frontend/src/components/ui/` 已有的 22 个 `shadcn/ui` 组件与 `lucide-react` 图标，以及 `src/components/shared/` 通用原语（`<MoneyText />`、`<RateText />`、`<StatusBadge />`、`<ConfirmActionDialog />`、`<OneTimePasswordDialog />`、`<EmptyState />`、`<TableSkeleton />`、`<ForbiddenCard />`）；**严禁引入第二套 UI 库；严禁使用原生 `alert()` / `confirm()` / `prompt()`；严禁使用原生裸 `<select>` 标签（一律用 `@/components/ui/select` 或按钮组/Tabs）**。
2. **克制财务风视觉（Light Mode）**：画布 `bg-slate-50`，卡片 `bg-white border border-slate-200 shadow-sm rounded-lg`，主按钮深色 `slate-900`，严禁花哨大渐变/霓虹色；语义色固定：
   - `emerald`：收入 / 奖金 / 已通过 / 在营 / **已点击上班（真实打卡）** / **有剩余名额**
   - `rose`：支出 / 扣款 / 负工资 / 已拒绝 / **已满员** / `stale` / 危险操作
   - `amber`：待审核 / 待核对 / 待确认转换班 / `staleReason` 即将失效预警
   - `slate`：历史账册（`历史` 标签）/ 只读归档 / 已停用 / 未打卡
3. **财务排版**：所有金额、比例、倒计时、日期时间、版本号、剩余名额数字**强制添加 `tabular-nums`**；表格金额列与数字列（含 `TableHead`）强制 `text-right`。
4. **双端自适应硬约束**：
   - 手机端 `< 768px`：单列卡片排布、**零横向滚动条（`scrollWidth <= innerWidth`）**、所有主操作按钮/Tab/筛选触发器点击热区 **`>= 44px`**（`min-h-[44px]` 或 `size="touch"` / `size="lg"`）、多条件筛选使用底部抽屉 `Sheet`（`side="bottom"`）；
   - 电脑端 `>= 1024px`：左侧 `240px` 可折叠导航栏 + 右侧 `Sheet` 或居中 `Dialog` 承载编辑表单。
5. **交互底线 + 受控表单防坑铁律 + Headless 逻辑分离铁律**：
   - 所有写操作按钮提交期间必须 Loading + `disabled` 防连点；加载态用 `Skeleton`，空数据用 `<EmptyState />`，反馈用 `Sonner` `toast`，危险/不可逆操作（如取消排班、提前关闭抢班计划、立即退班）用 `<ConfirmActionDialog />`；
   - **React 受控表单防坑铁律（极其重要！）**：在使用 `useSubmitIntent()` 的组件或 Hook 中，**`useEffect` 依赖数组严禁放入整个 `submitIntent` 对象！只允许解构稳定的 `const { resetIntent } = submitIntent` 并仅依赖具体业务实体 ID / 版本号（如 `[open, plan?.id, plan?.version, resetIntent]`），防止用户每次在输入框打字触发重绘清空表单！**
   - **Headless 逻辑层与视图层 1:1 物理分离铁律（为 M5.5 Figma 重设计铺路）**：所有 M2 业务页面的数据查询（`useQuery`）、筛选状态、服务端时间倒计时校准、表单提交与幂等 `useSubmitIntent` 逻辑，**必须全部抽离至独立的 `src/features/<domain>/useXxxData.ts` Hook 中**；`src/pages/employee/*` 与 `src/pages/employer/*` 页面 `.tsx` 只保留清爽、直白、解耦的视图组装代码，严禁把大段 `apiRequest` / 复杂状态拼装与 JSX 混写耦合！

## 3. 本轮四大核心交付任务

### 3.1 基于 `backend/openapi/m2.json` 生成契约类型与封装 M2 API
1. 将 `package.json` 中的 `"gen:api"` 更新为：
   `"gen:api": "openapi-typescript ../backend/openapi/m2.json -o src/api/schema.d.ts"`
   并实际运行 `npm run gen:api` 生成最新 `src/api/schema.d.ts`。
2. 更新 `src/api/types.ts` 与 `src/api/client.ts`：
   - 补齐 `ErrorCode` 新增的 9 个 M2 业务错误码（`SCHEDULE_CONFLICT`、`SCHEDULE_LOCKED`、`GRAB_PLAN_OVERLAP`、`GRAB_PLAN_LOCKED`、`GRAB_NOT_OPEN`、`GRAB_QUOTA_EXCEEDED`、`GRAB_CAPACITY_FULL`、`SHIFT_CHANGE_CONFLICT`、`SHIFT_CHANGE_NOT_ELIGIBLE`）的默认兜底文案（注意保留 `client.ts` 优先展示后端返回的精确中文 `error.message` 逻辑，只有 `VERSION_CONFLICT` 才触发全局缓存刷新文案）；
   - 新增 `src/api/m2.ts`：严格按 `schema.d.ts` 封装排班（`getSchedules`, `getWeekSchedules`, `getScheduleHistory`, `createSchedule`, `updateSchedule`, `cancelSchedule`）、抢班（`getGrabPlans`, `createGrabPlan`, `updateGrabPlan`, `closeGrabPlan`, `claimGrabShift`）、退转换班（`getShiftChanges`, `getColleagueEligibleShifts`, `createShiftChange`, `cancelShiftChange`, `acceptShiftChange`, `rejectShiftChange`）全部类型安全请求方法，确保所有要求 `X-Request-Id` 的写方法透传 `requestId` 参数给 `apiRequest(..., { requestId })`！

### 3.2 三段式角色硬隔离路由重构 + `VITE_BASE_PATH` 部署前缀支持
彻底废除旧 `/app/*`（店长员工混居）与 `/m/*`（按屏幕宽度硬切）路由方案，删除或清理不再使用的旧壳子引用，重构 `vite.config.ts`、`src/config/navigation.ts`、`src/layouts/` 与 `src/App.tsx`：
1. **统一路由前缀支持**：
   - `vite.config.ts`：读取环境变量 `process.env.VITE_BASE_PATH`（默认 `"/"`，若配置如 `"/paydesk"` 自动规范化为 `"/paydesk/"`）作为 Vite `base`；同时注意若 `client.ts` 发起 `/api/v1/...` 请求保持根路径或兼容代理（默认 `/api/v1/...` 不变）；
   - `src/App.tsx`：`<BrowserRouter basename={resolveRouterBasename(import.meta.env.BASE_URL)}>`（根 `"/"` 时传 `"/"` 或 `undefined`，子路径 `"/paydesk/"` 时传 `"/paydesk"`，并导出纯函数 `resolveRouterBasename` 供单测覆盖）。
2. **认证后按角色物理硬分流（不按屏幕宽度分流！每个路由自己做手机/电脑响应式）**：
   - `resolveDefaultLandingPath(role)`：`role === "employee"` 固定返回 `"/employee"`；`role === "manager"` 固定返回 `"/employer"`（同步更新 `LoginPage.tsx` 与 `SetupPage.tsx` 登录/初始化成功后的跳转逻辑）。
   - 未初始化 → 强制 `/setup`；未登录 → 仅开放 `/login`、`/register`，其余跳 `/login`；已登录但 `status !== "approved"` → 强制 `/account-status`。
   - **员工登录且 `approved`（仅挂载员工路由树 `EmployeeShell`）**：
     - `/employee`：员工工作台首页（`src/pages/employee/EmployeeHomePage.tsx`）
     - `/employee/grab`：三轮抢班中心（`src/pages/employee/EmployeeGrabPage.tsx`）
     - `/employee/schedules`：我的排班与退/转/换班（`src/pages/employee/EmployeeSchedulesPage.tsx`）
     - `/employee/work`：当班工作台（M3 占位页）
     - `/employee/chat`：分店业务群聊（M3 占位页）
     - `/employee/wages`：我的月度工资（M4 占位页）
     - `/employee/account`：个人账号设置（改密，复用 M1 账号改密能力）
     - 员工访问 `/`、`/login`、**任何 `/employer/*`** 或未知路径 → **一律 `<Navigate to="/employee" replace />` 硬重定向拦截！**
   - **老板/店长登录且 `approved`（仅挂载老板路由树 `EmployerShell`）**：
     - 日常运营：
       - `/employer`：老板总览首页（`src/pages/employer/EmployerOverviewPage.tsx`，承接升级原 M1 Overview，链接全部指向 `/employer/*`）
       - `/employer/schedules`：全店实时查班与基础排班周表（`src/pages/employer/EmployerSchedulesPage.tsx`）
       - `/employer/grab-plans`：三轮抢班管理（`src/pages/employer/EmployerGrabPlansPage.tsx`）
       - `/employer/shift-changes`：退转/换班只读记录（`src/pages/employer/EmployerShiftChangesPage.tsx`）
       - `/employer/handoff`（M3 占位）、`/employer/chat`（M3 占位）
     - 核对与薪酬（M4 占位）：`/employer/reviews`、`/employer/formulas`、`/employer/payroll`、`/employer/adjustments`、`/employer/wages`
     - 经营与财务（M5 占位）：`/employer/daily-ledgers`、`/employer/expenses`、`/employer/profit-reports`
     - 基础档案（无损迁入 M1 已实现页面，更新所有内部跳转为 `/employer/*`）：
       - `/employer/shops`（店铺与班次管理）
       - `/employer/staff`（员工与店长管理）
       - `/employer/account`（个人账号设置）
     - 历史与运维：
       - `/employer/import`（M5 旧版 JSON 无缝迁移与手工交接班占位）
       - `/employer/backups`（M5 数据备份与完整性诊断占位）
       - `/employer/audit-logs`（无损迁入 M1 操作审计日志）
     - 老板访问 `/`、`/login`、**任何 `/employee/*`** 或未知路径 → **一律 `<Navigate to="/employer" replace />` 硬重定向拦截！**
3. **双端响应式壳子设计**：
   - `EmployeeShell.tsx`：电脑端 `>= 1024px` 左侧清爽员工专属导航栏 + 顶部服务端北京时间与账号退出菜单；手机端 `< 1024px` 顶部精简栏 + 底部固定高频 Tab 导航栏（首页 `/employee`、抢班 `/employee/grab`、我的排班 `/employee/schedules`、工作台 `/employee/work`、更多/账号抽屉，每个点击热区 `>= 44px`，预留底部安全内边距防遮挡）。
   - `EmployerShell.tsx`：电脑端 `>= 1024px` 左侧 `240px` 可折叠 5 大业务域分组侧边栏；手机端 `< 1024px` 顶部带侧滑菜单按钮（`Sheet side="left"`）+ **一键直达「实时查班」(`/employer/schedules`) 快捷按钮**，方便老板掏出手机 1 秒查班！

### 3.3 Headless 数据 Hooks（`src/features/*`）与 M2 核心业务页面实现

#### A. 员工端核心页面（`src/features/{grab,schedules,exchanges}/` + `src/pages/employee/`）
1. **员工首页（`EmployeeHomePage.tsx` + `useEmployeeHomeData.ts`）**：
   - 汇总展示：本人今日/本周近期排班卡片（按门店清晰展示 `shopCheckins` 真实打卡状态）、当前正在开放或即将开放的三轮抢班提醒卡（一键去 `/employee/grab`）、待本人确认的同事转/换班提醒数（一键去 `/employee/schedules`）。
2. **三轮抢班中心（`EmployeeGrabPage.tsx` + `useEmployeeGrabData.ts` —— 手机端头号核心场景）**：
   - 顶部固定/醒目状态区：当前抢班计划选择（若有多个计划默认选当前开放或最新计划）、当前所在轮次徽章（`第 1 轮开放中` / `等待下一轮` / `已关闭`）、**基于 `serverNowEpochMs` 偏移量校准的每秒倒计时（`tabular-nums`）**、本人第 1/2/3 轮已抢/限额/剩余额度清晰展示；
   - 日期与班次筛选（支持全部日期或单日快捷切换，手机端按钮热区 `>= 44px`）；
   - 按 `日期 + 班次（早/下午/晚/凌晨）` 聚合渲染卡片：
     - 卡片内列出该班次下各门店余位按钮/复选框：在营且有余位显示 `<店名> · 剩 X`（`emerald` 语义），本人已占显示 `<店名> · 已抢`（禁用勾选并显著标记），满员显示 `<店名> · 满`（`rose` 语义禁用），停用显示 `<店名> · 停用`（`slate` 禁用）；
     - 支持在同一张（同日同班）卡片内勾选 **1 家或多家门店**（提示：同日同班跨店合并仅消耗首次成功轮次 1 份额度），点击卡片或底部固定栏的「一键提交抢班」按钮（`min-h-[44px]`）；
     - 提交严格通过 `useSubmitIntent` 传递 `X-Request-Id`：提交中按钮 Loading + `disabled`；若遇网络异常或 `5xx` 保留同一 `requestId` 提示用户点击重试安全重放；若勾选门店变更调用稳定的 `resetIntent()` 重置意图；成功后 `toast.success` 并刷新抢班总览与排班缓存！
3. **我的排班与自助退/转/换班（`EmployeeSchedulesPage.tsx` + `useEmployeeSchedulesData.ts` + `useEmployeeShiftChangesData.ts`）**：
   - 使用 `Tabs` 清晰承载「我的排班（周表/列表）」与「退 / 转 / 换班」两大面板（支持从排班卡片一键带入当前班次发起退/转/换班）：
   - **我的排班面板**：
     - 支持上一周 / 本周 / 下一周切换与门店筛选（调用 `GET /schedules/week`）；
     - 手机端自适应单列按日排班卡片，电脑端展示清爽周表/列表；
     - **红线 4 严格呈现**：每家负责门店根据 `shopCheckins` 展示 `已打卡 HH:mm`（`emerald`）或 `未打卡`（`slate`）；`workStarted === true` 仅显示锁图标/徽章 `已锁定（不可退改）`，**严禁把 `workStarted` 显示为“已打卡/已上班”**；`isHistorical === true` 展示 `历史`（`slate`）标签；
     - 支持查看所选日期涉及本人的「排班变更历史」（`GET /schedules/history`）。
   - **退 / 转 / 换班面板**：
     - 「发起申请」弹窗/抽屉（`Dialog` / `Sheet`）：从 `myEligibleShifts` 选择本人未开班未锁定排班 → 选择操作类型（`withdraw` 退班 / `transfer` 转班 / `swap` 换班）→ 勾选要退/转出的负责门店（支持部分门店或全部门店）→ 若为转/换班，用 `Select` 选择接收同事（来自 `colleagues`）→ 若为 `swap` 换班，自动调用 `GET /shift-changes/colleagues/{id}/shifts` 加载该同事可换班次并勾选对方要换出的门店 → 填写原因（1~500 字）→ 通过 `useSubmitIntent` 提交（退班前弹出确认提示说明即时生效并释放抢班名额与额度）；
     - 「申请记录与待我处理」列表：按状态过滤，醒目置顶「待我确认（我是接收方且 `status === 'pending'`）」的申请；若后端返回 `staleReason` 非空，展示醒目 `amber` 预警条说明原排班已变动；
     - 操作按钮：接收方对 `pending` 申请可点「同意接班/换班」（`accept`，注意：若后端返回 200 但 `request.status === 'invalid'`，友好提示 `responseReason` 该申请已自动失效且未改动排班！）或「拒绝」（`reject`）；发起方对 `pending` 申请可点「撤回申请」（`cancel`）；点击申请可展开查看完整 `events` 流转时间线。

#### B. 老板/店长端核心页面（`src/features/{schedules,grab,exchanges}/` + `src/pages/employer/`）
1. **全店实时查班与基础排班周表（`EmployerSchedulesPage.tsx` + `useEmployerSchedulesData.ts` —— 电脑端排班管理 + 老板手机端随时查班双合一）**：
   - 顶部工具栏与视图切换：支持一键切换 **「按日实时卡片视图」**（默认在手机 `< 768px` 极佳体验，电脑端也可随时切）与 **「全员周排班表视图」**（调用 `GET /schedules/week`，电脑宽屏表格直观展示周一至周日 × 4 班次，手机端切换周视图时也须改为纵向按日分组卡片绝不产生页面级横向滚动条！）；
   - 多维实时筛选（手机端收纳进底部 `Sheet side="bottom"` + 顶部快捷今/明/本周按钮，电脑端平铺工具栏）：
     - 日期 / 上下周快捷翻页 / 回到今天；
     - 门店筛选（全部门店 / 指定门店）；
     - 员工筛选（全部员工 / 指定员工）；
     - 班次时段筛选（全部班次 / 早班 / 下午班 / 晚班 / 凌晨班）；
     - 是否包含历史账册投影排班开关（`Switch`）。
   - **真实打卡状态精确展示（红线 4）**：每条排班清晰列出值班员工、负责门店列表、**每家门店独立的真实打卡状态（读取 `shopCheckins`：已打卡显示 `emerald` 徽章 + 北京时间 `HH:mm`，未打卡显示 `slate` `未打卡`）**、排班锁定标记（`workStarted` 仅标为 `排班已锁定`）、历史标签（`isHistorical`）以及店长专属的班次工资快照展示（`wageDisplay` / `historyWages` 使用 `<MoneyText />`，若 `stale` 标 `amber/rose` 提示）。
   - **店长排班增改取消与变更历史**：
     - 「新增排班」与「编辑排班」抽屉/弹窗（选择日期、4 班次 `Select`、在职 `approved` 员工 `Select`、负责门店多选 `Checkbox`、操作原因 1~500 字，带 `useSubmitIntent` 与乐观锁 `version`；`workStarted` 或 `isHistorical` 的排班禁用编辑/取消并提示原因）；
     - 「取消排班」采用 `<ConfirmActionDialog />` 填写原因后提交；
     - 「排班变更历史」抽屉/弹窗：按日期查看全店排班 `before -> after` 变更留痕。
2. **三轮抢班管理（`EmployerGrabPlansPage.tsx` + `useEmployerGrabPlansData.ts`）**：
   - 列表展示所有抢班计划：名称、排班起止日期、当前状态（未开抢 / 第 1·2·3 轮开放中 + 服务端校准倒计时 / 已结束 / 已提前关闭）、总名额与已抢席位汇总；
   - 选中计划详情：展示 3 轮时间窗口与每轮限额、按日期×班次×门店展示名额矩阵（含 `used / capacity` 及店长可见的已抢员工姓名 `assignees`）、以及计划 `events` 操作与抢班流水日志；
   - 「新建抢班计划」与「编辑计划（仅第一轮开抢前且未关闭可用）」弹窗/抽屉：
     - 填写名称、排班起止日期（1~31 天）、3 轮北京时间起止（`YYYY-MM-DDTHH:MM`）与每轮每人限额 `quota`、操作原因；
     - **便捷名额格配置器**：提供「按所选在营门店 × 日期范围 × 4 个标准班次一键生成名额格（可设默认名额如 `1`）」快捷工具，并允许逐格微调 `capacity`（`0..1000`），避免手工逐条录入几百格！提交接入 `useSubmitIntent`；
   - 「提前关闭计划」按钮：`<ConfirmActionDialog />` 输入关闭原因后调用 `POST /grab-plans/{id}/close`。
3. **退转/换班只读总览（`EmployerShiftChangesPage.tsx` + `useEmployerShiftChangesData.ts`）**：
   - **严格只读（PRD M4）**：老板端按状态（全部 / 待确认 / 已完成 / 已拒绝 / 已撤回 / 已失效）和类型（退班 / 转班 / 换班）筛选查看全店全部申请、原班次/目标班次详情、`staleReason` 提示及完整 `events` 时间线；**严禁渲染任何代审批同意/拒绝按钮**，并在页头清晰说明“退/转/换班由员工之间自主发起与确认，店长端实时只读留痕监管”。

### 3.4 Vitest 自动化测试翻新与扩充
1. 更新 `src/__tests__/app-routing.test.tsx` 及 M1 既有测试中引用旧 `/app/*`、`/m/*` 路径的断言，使其全面对齐新 `/employee/*` 与 `/employer/*` 三段式物理硬隔离路由！
2. 新增 M2 核心单元测试（确保全部真实运行通过）：
   - **角色路由硬隔离与 `basename` 测试**：员工访问 `/employer/schedules` 被重定向至 `/employee`；店长访问 `/employee/grab` 被重定向至 `/employer`；`resolveRouterBasename("/paydesk/") === "/paydesk"`；
   - **红线 4 打卡状态解耦测试**：传入 `workStarted: true` 但 `shopCheckins: [{ checkedIn: false, enteredAt: null }]` 的排班数据，断言界面渲染为 `未打卡` + `已锁定`，**绝不出现“已打卡”误导文案**；传入 `checkedIn: true` 时正确展示打卡时间；
   - **员工抢班交互与幂等测试**：渲染 `/employee/grab`，勾选同日同班多家有余位门店提交抢班，模拟一次网络错误后点击重试，断言两次请求携带完全相同的 `X-Request-Id`；
   - **退转换班与店长只读测试**：员工发起退班/换班及接收方同意（含返回 `status: "invalid"` 时的友好提示）；店长渲染 `/employer/shift-changes` 断言无同意/拒绝操作按钮；
   - **受控表单防坑回归测试**：在新建排班或新建抢班计划弹窗中连续输入名称与原因，断言输入框值不被 `useEffect` 重置清空。

## 4. 完成标准（声称完成前必须逐条实跑并确认全绿）
1. `npm run gen:api` 成功从 `../backend/openapi/m2.json` 生成 `src/api/schema.d.ts`。
2. `npx vitest run` → **全部测试 100% 通过（0 failed）**。
3. `npm run build`（即 `tsc --noEmit && vite build`）→ **零 TypeScript 错误、零构建报错**。
4. 在 `src/` 下扫描原生 `alert\(|confirm\(|prompt\(` 与区分大小写的小写裸 `<select` 结果均为 0；扫描残留旧路由字符串 `"/app/` 或 `"/m/` 结果为 0。
5. 确认未修改 `frontend/` 以外任何文件，未执行 `git commit`。
