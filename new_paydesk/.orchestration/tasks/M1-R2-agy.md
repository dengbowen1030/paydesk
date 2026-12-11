# 任务卡 M1-R2-agy：初始化 shadcn/ui 组件体系 + 双端响应式壳子 + M1 账号/人员/店铺/审计全流程界面

你是 PayDesk 项目的**前端全量工程师（AGY / Gemini Carbon）**。本轮为 **Milestone 1 · Round 2（隔离实现轮 - 前端线）**。
与此同时，后端子 Agent 正在独立开发 `backend/` 目录。你**严禁触碰 `backend/` 或仓库中除 `frontend/` 以外的任何目录**。
工作目录：`D:\Agent_project\chatgpt\PayDesk\new_paydesk`（前端代码全部位于 `D:\Agent_project\chatgpt\PayDesk\new_paydesk\frontend`）。

---

## 0. 必须先读（唯一事实来源与已锁定契约）
1. `D:\Agent_project\chatgpt\PayDesk\new_paydesk\docs\01-PRD产品需求文档.md`（重点：第 2 章角色权限、第 3 章端侧体验与 5 大分组导航、第 4 章 M1 & M16）
2. `D:\Agent_project\chatgpt\PayDesk\new_paydesk\docs\02-系统设计方案与实施方法.md`（重点：1.2 前端技术栈、4.1 安全与 CSRF、4.4 幂等 `requestId` 生命周期）
3. **已锁定后端 OpenAPI 契约（只读，严禁修改）**：`D:\Agent_project\chatgpt\PayDesk\new_paydesk\backend\openapi\m1.json`（也可只读参考 `backend/app/schemas/*.py` 了解全部请求/响应模型细节）

---

## 1. 硬性边界与技术栈红线（违反任意一条直接 P0 打回）
1. **目录写权限隔离**：**只允许在 `D:\Agent_project\chatgpt\PayDesk\new_paydesk\frontend\` 内创建和修改文件**。严禁修改 `backend/`、`docs/`、`scripts/`、`.orchestration/`、`.gitignore` 或 `本地工资计算器/`。**严禁执行 `git commit` / `git reset` / `git checkout`**。
2. **锁定技术栈**：
   - **React 18**（强制锁定 `react@^18.3.1` 与 `react-dom@^18.3.1`，**不要装 React 19**，确保全部 Radix / shadcn / ECharts 生态零兼容隐患）+ **TypeScript（`strict: true`）** + **Vite** + **Tailwind CSS** + **shadcn/ui** + **lucide-react** + **echarts**（先安装好供后续报表使用）+ **sonner**。
   - **已获批辅助库**：`react-router-dom`（v6）、`@tanstack/react-query`（v5）、`react-hook-form`、`zod`、`@hookform/resolvers`、`date-fns`、`clsx`、`tailwind-merge`、`class-variance-authority`、`@radix-ui/*`（shadcn 所需底层原语）；开发依赖：`openapi-typescript`、`vitest`、`@testing-library/react`、`@testing-library/jest-dom`、`jsdom`。
   - **严禁引入**：Ant Design、MUI、Arco、Chakra 等第二套 UI 库；Next.js；Vercel / Supabase / Stripe 等无关云栈；任何前端自定义算薪公式解析器或 `eval()`。

---

## 2. 内联前端设计 Skill 与 shadcn/ui 风格约束（强制逐条落实）

1. **shadcn/ui 唯一组件库铁律**：
   - 统一使用 **shadcn/ui**（组件源码全部沉淀在 `frontend/src/components/ui/`，图标统一用 `lucide-react`）。
   - 所有弹窗、抽屉、按钮、输入框、下拉框、表格、标签页、徽章、卡片、日期选择、骨架屏、提示条必须复用 `shadcn/ui` 组件（`Button`, `Input`, `Label`, `Select`, `Dialog`, `AlertDialog`, `Sheet`, `Table`, `Tabs`, `Badge`, `Card`, `Skeleton`, `Sonner`, `DropdownMenu`, `Tooltip`, `Separator`, `Breadcrumb`, `ScrollArea`, `Switch`, `Textarea` 等，M1 一次性沉淀完整基础组件库供 M2~M6 复用！）。
   - **严禁**混装第二套 UI 库；**严禁**使用浏览器原生 `alert()` / `confirm()` / `prompt()` 和未封装的粗糙原生 `<select>`。
2. **克制清爽的财务工作台视觉风格（Light Mode 为主）**：
   - **整体气质**：专业、干净、高信息密度的现代 SaaS 运营与财务后台（参考 Linear / Stripe 后台的克制感），**严禁花哨大渐变、严禁霓虹配色、严禁廉价阴影堆砌**。
   - **色彩系统（基于 shadcn Slate 中性色板）**：
     - 画布底色：`bg-slate-50`；卡片/面板：`bg-white border border-slate-200 shadow-xs rounded-lg`（若用 Tailwind v3 用 `shadow-sm`）。
     - 主强调色：沉稳的深色主按钮（`bg-slate-900 hover:bg-slate-800 text-white` 或 `indigo-600`），保持耐看不刺眼。
     - 严格统一的业务语义色：
       - `emerald`（翠绿）：收入、奖金、已通过（`approved`）、营业中（`active`）、已点击上班、有余位；
       - `rose`（玫红）：支出、扣款、负工资、已拒绝（`rejected`）、已满员、已过期 `stale`、危险操作；
       - `amber`（琥珀黄）：待审核（`pending`）、待核对、75% 磁盘预警、待确认补差；
       - `slate`（中性灰）：历史账册、只读归档、已停用/离职（`disabled` / `inactive`）。
3. **财务级排版与对齐规范**：
   - 所有金额、提成比例、倒计时、日期时间、版本号、名额数字**强制添加 `tabular-nums`（等宽数字）**。
   - 表格中的所有金额列与数字列（如专属提成、投流费、版本号）**强制右对齐（`text-right`）**，保证小数点与数字上下对齐（对应表头 `TableHead` 同步 `text-right`）。
4. **双端布局硬约束**：
   - **手机端（`< 768px`：员工抢班中心、店长查班次，以及公共登录/注册/状态页）**：单列卡片布局、**零横向滚动条（`overflow-x-hidden` 且内容自然折行，390×844 视口下 `document.documentElement.scrollWidth <= window.innerWidth`）**；主操作按钮与底部导航点击热区高度 `≥ 44px`（`min-h-[44px]`）便于单手点按；底部固定栏（Sticky Bottom Bar）+ 筛选用 `Sheet`（`side="bottom"`）底部抽屉。
   - **电脑端（`≥ 1024px`：5 大分组 16 大管理模块）**：左侧可折叠导航栏（展开宽度 `240px`，折叠宽度 `64px`）+ 顶部面包屑与店铺/服务端时间/账号状态栏 + 宽屏数据表格 + 右侧 `Sheet` 或居中 `Dialog` 表单，减少整页跳转打断心流。
5. **交互体验底线**：
   - 所有写操作按钮提交中必须展示 Loading 态（`Loader2 className="animate-spin"`）并 `disabled` 防连点；
   - 列表加载用 `Skeleton` 骨架屏，空列表用统一 `<EmptyState>` 提示，结果反馈统一用 `Sonner` Toast；
   - 停用账号、拒绝注册、变更角色、重置密码、停用店铺等危险/关键治理操作**必须经 `AlertDialog` 二次确认**（支持填写可选操作原因 `reason` 写入后端审计日志）。

---

## 3. 与后端 `m1.json` 契约精准对接规范（务必仔细阅读）

### 3.1 自动生成契约类型 + Vite 代理
- 在 `package.json` 添加脚本：`"gen:api": "openapi-typescript ../backend/openapi/m1.json -o src/api/schema.d.ts"`，并执行生成 `src/api/schema.d.ts`，所有 API 请求/响应类型均派生自 `schema.d.ts`，**禁止手写猜测接口字段**。
- `vite.config.ts` 配置开发端口 `5173`，并将 `/api` 代理至 `http://127.0.0.1:8000`（`changeOrigin: false`，保证同源 Cookie `Path=/api` 与本机回环地址正常透传）。

### 3.2 匿名 CSRF 引导 + 会话 CSRF 双阶段协议（极其关键！）
后端对**全部写接口（包括登录前的公开 POST）**都强制校验 `X-CSRF-Token`：
1. **登录前（公开写接口 `/api/v1/setup/manager`、`/api/v1/auth/register`、`/api/v1/auth/login`）**：
   - 前端调用 `GET /api/v1/setup/status` 时，后端会种下 HttpOnly 的 `paydesk_preauth` Cookie，并在响应头返回 `X-CSRF-Token`！
   - `src/api/client.ts` 必须在每次收到 `GET /api/v1/setup/status` 响应时，执行 `const preauth = res.headers.get("X-CSRF-Token")` 并缓存 `preauthCsrfToken`。
   - 调用 `/setup/manager`、`/auth/register`、`/auth/login` 前，若 `preauthCsrfToken` 为空，自动先请求一次 `GET /api/v1/setup/status` 获取 `preauthCsrfToken`，并在请求头带上 `X-CSRF-Token: preauthCsrfToken`！若公开写接口意外返回 `403 CSRF_INVALID`，自动重新拉一次 `GET /api/v1/setup/status` 更新 token（避免 preauth 过期卡死用户）。
2. **登录后（会话写接口）**：
   - `POST /auth/login`、`POST /setup/manager`、`GET /auth/me`、`POST /auth/password` 的响应 JSON 均包含 `{ user, csrfToken }`。
   - `client.ts` 保存 `sessionCsrfToken = data.csrfToken`，所有认证后非 GET 请求统一携带 `X-CSRF-Token: sessionCsrfToken`（且全程 `credentials: "include"`）。
   - `POST /auth/logout` 成功后清空 `sessionCsrfToken`，方便回到登录页时重新走 `preauthCsrfToken`。
3. **统一错误处理**：
   - 后端所有错误统一返回 `{"error": {"code": "...", "message": "...", "details": ...}}`。
   - 为全部错误码提供清晰的中文友好提示（优先使用后端返回的中文 `error.message`，并对 `VERSION_CONFLICT` 提示“数据已被其他人更新，已为您刷新最新数据”并触发列表 invalidate；对 `LAST_MANAGER_PROTECTED` 提示“禁止停用或降级最后一名在职店长”；对 `LAST_ACTIVE_SHOP` 提示“至少需保留一家在营店铺”；对 `RATE_LIMITED` 展示剩余等待秒数）。

### 3.3 关键字段与校验细节
- **无邮箱**：全站任何表单、表格、类型中**不得出现邮箱输入框或邮箱列**！统一使用「姓名 + 密码」。
- **姓名规则**：提交前做 `value.normalize("NFKC").trim()` 预览校验：长度 `2 ~ 20` 字符，**中间不得包含任何空格或空白字符**。表单下方给出清晰灰字说明（如：“真实姓名 2~20 字，不含空格；重名可加数字后缀如 张三2”）。
- **密码规则**：契约规定密码长度 **`10 ~ 128` 字符**（原样提交，不做 trim/NFKC），注册、初始化店长、新建账号、修改密码表单均用 Zod 校验 `min(10)` 且明确提示“密码长度至少 10 位”。
- **金额与比例整数换算（严防 JS 浮点精度 bug）**：
  - 提成比例 `rateBp`：整数基点（`7000` = `70%` / `70.00%`；支持最多两位小数百分比，如 `72.5%` = `7250` bp，用整数安全解析函数转换，禁止裸 `parseFloat(v) * 100` 产生 `7249.9999999`）。
  - 投流费 `adCents`：整数分（`2000` = `¥20.00`，同样用安全字符串转整数分函数转换）。
- **新增店铺请求体**：注意 `POST /api/v1/shops` 的 `CreateShopRequest` 要求固定携带 `version: 0`！编辑店铺 `PATCH /api/v1/shops/{id}` 至少携带变更后的 `name` 或 `note` 之一以及当前 `version`。

### 3.4 逻辑提交级幂等 Hook：`useSubmitIntent`（红线 4 基础设施 + 单测）
在 `src/hooks/useSubmitIntent.ts` 实现并配套 `src/hooks/__tests__/useSubmitIntent.test.ts`（Vitest 测试）：
- 发起一次逻辑提交意图时生成唯一 `requestId`（`crypto.randomUUID()`）并锁定 `isSubmitting = true`；
- 若请求因网络异常或 `5xx` 失败，用户点击重试时**严格复用同一个 `requestId`**；
- 仅当服务端返回 `2xx` 成功，或返回 `4xx` 明确业务拒绝且表单重新编辑调用 `resetIntent()` 时，才销毁旧 `requestId`，下次提交生成新编号。

---

## 4. 本轮必须交付的页面与组件清单

### 4.1 公共复用业务组件（`src/components/shared/`）
- `<MoneyText cents={...} signed? />`：整数分格式化为 `¥0.00`，强制 `tabular-nums`，可选正绿负红语义色，`null` 显示 `未配置`。
- `<RateText rateBp={...} fallback="继承默认" />`：基点格式化为百分比（如 `70%` 或 `72.5%`），强制 `tabular-nums`。
- `<StatusBadge />`：统一渲染用户状态（`approved` 翠绿 / `pending` 琥珀黄 / `rejected` 玫红 / `disabled` 中性灰）、店铺状态（`active` 翠绿 / `inactive` 中性灰）及角色徽章（`manager` 店长 / `employee` 员工）。
- `<EmptyState />`、`<TableSkeleton />`、`<ConfirmActionDialog />`（基于 `AlertDialog`，支持标题、说明、危险红按钮或常规主按钮、可选填写 `reason` 操作原因、提交中 Loading 防连点）。
- `<OneTimePasswordDialog />`：当店长新建账号（未手填初始密码）或重置密码拿到后端仅返回一次的 `temporaryPassword` 时，弹出醒目弹窗展示姓名 + 临时密码（`tabular-nums font-mono`），提供「一键复制姓名与初始密码」按钮，并提示关闭后无法再次查看。

### 4.2 认证与初始化闭环页（同时完美适配 `390×844` 手机与 `1440×900` 电脑，零横向滚动）
1. **启动路由守卫**：先拉取 `GET /api/v1/setup/status` 与 `GET /api/v1/auth/me`：
   - 若 `initialized === false` → 强制跳转 `/setup`（首位店长初始化页）；
   - 若已初始化且未登录 → 跳转 `/login`（允许访问 `/register`）；
   - 若已登录但 `user.status !== "approved"` → 强制停留在 `/account-status` 状态提示页！
2. **首位店长初始化页（`/setup`）**：干净清爽的向导卡片，输入店长姓名、密码（≥10位）、确认密码；当 `setupTokenRequired === true` 时显示必填的「服务器初始化令牌（Setup Token）」输入框（dev 环境 `setupTokenRequired === false` 时隐藏或标为免填）；提交成功后直接进入工作台。
3. **登录页（`/login`）**：姓名 + 密码登录，按钮高度 ≥ 44px，底部提供“新员工自助注册”入口。
4. **员工自助注册页（`/register`）**：姓名 + 密码 + 确认密码，注册成功后清晰提示“注册申请已提交，请联系店长审核通过后使用”并引导前往登录或查看状态。
5. **非正常状态拦截页（`/account-status`）**：根据 `pending`（琥珀黄：等待店长审核）、`rejected`（玫红：注册未通过，可联系店长重新审批）、`disabled`（中性灰：账号已停用）展示清晰说明卡片、当前登录姓名，以及醒目的「刷新状态」与「退出登录」按钮（调用 `POST /api/v1/auth/logout`）。

### 4.3 双端响应式布局壳子（智能分流 + 自由切换）
- 已通过审核（`approved`）的用户登录后自动按视口与角色分流：
  - 视口 `< 768px`：员工默认进 `/m/grab`，店长默认进 `/m/shifts-query`；
  - 视口 `≥ 768px`：统一进 `/app/overview`。
- **手机端专项壳子（`/m/*`）**：
  - **员工手机端**：顶部紧凑状态栏（品牌名 + 服务端北京时间校准指示 + 账号菜单/退出登录）+ 内容单列卡片区 + 底部固定导航栏（Sticky Bottom Tabs，高度 ≥ 56px，每个点击项 ≥ 44px）：`抢班中心 (/m/grab)`、`我的排班 (/m/shifts)`、`我的工资 (/m/wages)`。M1 阶段这三个 Tab 渲染高保真结构化就绪占位卡片（例如 `/m/grab` 顶部展示常驻吸顶条样式预览：轮次/倒计时 `tabular-nums`/剩余额度，主体使用 `<EmptyState>` 标注“三轮自动抢班将在 M2 接入实时计划数据”，同时展示当前在营店铺徽章列表读取自真实 `GET /api/v1/shops`！）。
  - **店长手机端（`/m/shifts-query`）**：顶部标题栏 + 筛选按钮（点击弹出底部 `Sheet` 抽屉预览：日期/门店/员工/班次筛选结构，门店选项读取真实 `GET /api/v1/shops`，班次读取真实 `GET /api/v1/shift-slots`！）+ 周视图/按日卡片切换 Tabs + M2 排班数据就绪提示卡片 + 一键切回电脑端工作台 `/app/overview` 与退出登录入口。
- **电脑端宽屏工作台壳子（`/app/*`）**：
  - 左侧 `240px` 可折叠导航栏，严格按 PRD 3.3 划分为 **5 大分组 / 16 个模块**：
    1. **日常运营**：工作台概览（M1 实装）、基础排班与周表（M2）、三轮抢班管理（M2）、退转/换班记录（M2）、当班记录（M3）、分店业务群聊（M3）
    2. **核对与薪酬**：店长核对工作台（M4）、自定义计算公式（M4）、工资核算草稿（M4）、奖惩记录（M4）、月度工资结算与发放（M4）/ 员工显示「我的月度工资（M4）」
    3. **经营与财务**（仅店长）：每日经营流水（M5）、其他收支（M5）、月度/年度利润报表（M5）
    4. **基础档案**：店铺与班次管理（M1 实装，仅店长）、员工与店长管理（M1 实装，仅店长）、个人账号设置（M1 实装，全员）
    5. **历史与运维**（仅店长）：旧版迁移与历史账册（M5）、数据备份与完整性诊断（M5）、操作审计日志（M1 实装，仅店长）
  - 员工登录电脑端时，左侧菜单自动隐藏“仅店长”模块，且直接输 URL 访问店长路由时显示干净的 403 无权限提示卡片。
  - 顶部栏：动态面包屑 + 服务端北京时间（调用 `GET /api/v1/time`，`tabular-nums`）+ 当前角色徽章与用户姓名下拉菜单（个人账号设置 / 切换手机端视图 / 退出登录）。
  - M2~M5 待开发模块路由统一指向干净克制的阶段占位组件（展示模块名称、所属里程碑 M2~M5、核心功能说明），绝不白屏或 404。

### 4.4 M1 真实全功能业务页面（100% 联调真实后端 API，零 Mock 假数据！）
1. **工作台概览（`/app/overview`）**：
   - 店长视图：顶部 4 张财务风数据指标卡片（`tabular-nums`：待审批注册人数 `amber` 高亮 + 一键去审批、在职员工与店长数、在营店铺数、全局默认提成比例），下方展示待审核员工快捷列表与店铺快捷状态概览。
   - 员工视图：欢迎卡片（当前账号状态、角色）、当前在营门店列表（读取真实 `GET /api/v1/shops`）、标准班次时段一览（读取真实 `GET /api/v1/shift-slots`）与快捷入口。
2. **员工与店长管理（`/app/staff`，仅店长）**：
   - 顶部筛选栏：状态 `Select`（全部 / 待审核 / 已通过 / 已拒绝 / 已停用）、角色 `Select`（全部 / 店长 / 员工）、姓名搜索框、右上角「新建账号」主按钮。
   - 「新建账号」`Dialog`：输入姓名、选择角色（员工/店长）、密码方式切换（“自动生成随机初始密码” 或 “手动指定初始密码”）；创建成功后刷新列表，若返回 `temporaryPassword` 立即弹出 `<OneTimePasswordDialog />`。
   - 人员宽屏表格（专属提成、版本号、创建时间全部 `tabular-nums`，数字列 `text-right`）：
     - 待审核/已拒绝员工：「通过审核」「拒绝」（弹确认框可填原因）；
     - 在职/已停用账号：「停用账号」（玫红危险确认框 + 可填原因）、「恢复启用」；
     - 员工专属提成设置（仅 `employee` 行可点，店长行显示 `—`）：打开 `Dialog` 设置专属提成百分比（如 `70%`）或一键“清空并恢复继承分店/全局默认（`null`）”；
     - 角色调整：「提升为店长」/「降为普通员工」（`AlertDialog` 二次确认，清晰说明多店长权限一致，以及角色变更会立即强制对方重新登录）；
     - 「重置密码」：`AlertDialog` 二次确认后调用 `POST /api/v1/users/{id}/reset-password`，弹出 `<OneTimePasswordDialog />`。
3. **店铺与班次管理（`/app/shops`，仅店长）**：
   - 使用 `Tabs` 清晰分为两个标签页：
     - **Tab 1：门店档案与分店参数覆盖**：
       - 「新增店铺」`Dialog`（姓名 + 备注，提交 `version: 0`）；
       - 门店表格：名称、状态 `<StatusBadge />`、备注、创建时间（`tabular-nums`）、操作按钮：「编辑信息」（`Dialog`）、「分店提成与投流覆盖」（右侧 `Sheet` 抽屉！）、「停用 / 启用」（`AlertDialog` 确认 + 原因）。
       - 右侧 `Sheet`「分店提成与投流覆盖」：拉取 `GET /api/v1/shops/{id}/settings`，直观对比展示每一项的【分店覆盖值（留空代表继承全局）】与【当前实际生效值 `effective`（`emerald` / `slate` `tabular-nums`）】，支持单独清空某一项恢复继承或填写 `0` 元明确免投流，点击保存调用 `PUT /api/v1/shops/{id}/settings`。
     - **Tab 2：全局默认提成与标准班次时段**：
       - 上半区：只读展示 `GET /api/v1/shift-slots` 返回的 4 个系统内置标准班次卡片/表格（早班、下午班、晚班、凌晨班，标注起止时间 `tabular-nums` 与“跨零点·归属开始日期”徽章）。
       - 下半区：全局默认薪酬参数表单（读取 `GET /api/v1/settings/payroll-defaults`，未配置时清晰显示 `amber` 提示“尚未配置全局默认参数”，表单填写全局默认提成比例 `%` 与早/下午/晚/凌晨 4 个班次默认投流费 `元`，调用 `PUT /api/v1/settings/payroll-defaults` 保存）。
4. **个人账号设置（`/app/account`，店长与员工共用，手机端菜单也可跳转访问）**：
   - 展示本人姓名、角色、状态、注册时间；
   - 修改登录密码卡片：当前密码、新密码（≥10位）、确认新密码，提交 `POST /api/v1/auth/password`，成功后自动更新前端内存 `csrfToken`（无需掉线重登）并弹出成功 Toast。
5. **操作审计日志（`/app/audit-logs`，仅店长）**：
   - 筛选栏：操作人 `Select`（结合 `/api/v1/users` 展示姓名）、目标类型 `Select`（全部 / `user` / `shop` / `payroll_settings` / `shop_settings` / `setup` / `auth`）、动作标识 `Input`（支持回车筛选与重置）。
   - 审计表格：时间（`tabular-nums`）、操作人姓名（映射自用户表，系统事件显示“系统”）、动作标识 `<Badge variant="outline" />`、目标类型与 ID、操作原因、客户端 IP（`tabular-nums font-mono`）、「查看快照」按钮。
   - 点击「查看快照」打开右侧 `Sheet` 抽屉：左右或上下并列清晰展示 `before`（变更前）与 `after`（变更后）格式化 JSON 快照；列表底部支持基于 `nextCursor` 的「加载更多」游标翻页。

---

## 5. 完成标准（交付前必须在终端实跑全部通过并贴出输出）
1. `npm run gen:api` 成功从 `../backend/openapi/m1.json` 生成最新 `src/api/schema.d.ts`。
2. `npx vitest run` 单元测试（含 `useSubmitIntent` 幂等生命周期与金额/基点安全换算工具函数测试）全部通过。
3. `npx tsc --noEmit && npm run build` **零报错**完成生产构建。
4. 自检红线扫描（必须实跑确认 0 违规）：
   - `src/` 下无 `alert(`、`confirm(`、`prompt(`、`eval(`；
   - `src/`（除 `components/ui/select.tsx` 内部如有封装外）业务页面无裸 `<select`；
   - `src/` 无 `email` 表单字段；
   - `package.json` 无第二套 UI 库、无禁用云栈，且 `react` 版本为 `^18.x`。
5. `git status --short` 确认改动**100% 仅位于 `frontend/` 目录内**。

## 6. 交付报告格式（中文）
1. 完成模块清单（shadcn/ui 基础组件列表、公共业务组件、双端壳子、M1 业务页）
2. 契约对接说明（双阶段 CSRF 实现、整数分/基点换算、`useSubmitIntent` 测试结果）
3. 第 5 节全部自检与构建命令的真实终端输出摘要
