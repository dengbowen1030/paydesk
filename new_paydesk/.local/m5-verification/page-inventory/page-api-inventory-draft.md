# PayDesk 全站每页接口数据清单（R2 素材稿，已补M5实际映射）

提取日期：2026-12-03。基于 `frontend/src/App.tsx`、`config/navigation.ts`、`api/m1.ts`～`m5.ts`、页面/Hook与冻结的 `backend/openapi/m5.json`。本稿用于总控整理交付文档，不代表新增一次功能验收。已按前端交付文件定点补齐M5五页、Blob/raw ZIP、备份告警以及受影响的历史工资/周表/奖惩展示；其余26页沿用首次提取结果，未重扫。

统计为31个实际路由：4个认证/状态页、7个员工页、20个店长页。5个M5页面均已在App.tsx挂载并启用导航，不再使用占位页。`/`、未知路由及跨角色访问是重定向，不另算页面；弹窗、抽屉、`?tab=changes`、`?tab=defaults`不另算页面。

文中API路径均以 `/api/v1` 为共同前缀。页面/Hook相对路径均基于 `frontend/src/`。字段列表挑选展示、提交和状态决策所需字段，不替代OpenAPI完整定义。API返回某字段，不表示当前页面已经为每个字段做了单独控件。

## 一、共用会话、传输与视图边界

| 项目 | 真实入口和必须保留的约定 |
| --- | --- |
| 全站启动 | `contexts/AuthContext.tsx` 的 `useAuth()`：先 `GET /setup/status`，初始化后再 `GET /auth/me`；返回 `initialized/setupTokenRequired` 与 `user/csrfToken`。未初始化只挂载setup；未登录只挂载login/register；非approved只挂载account-status。 |
| 会话公开字段 | `SessionUserPublic`只有 `id/name/role/status/version/createdAt`，不含 `rateBp`、密码或邮箱。店长人员管理的 `UserPublic`另有`rateBp`。 |
| 角色与切号 | `employee`、`manager`分开挂载Shell。Shell key含角色与用户ID；切号清React Query缓存并卸载旧页面。窗口重新聚焦/变可见时核实 `/auth/me`，核实中隐藏旧敏感内容；不要在新视图绕过此生命周期。 |
| 顶栏与退出 | 两个Shell均调用 `hooks/useServerTime.ts`→`GET /time`，字段 `epochMs/iso8601/tz`；60秒校时，本地逐秒显示。退出由 `useAuth.logoutAndClear()`→`POST /auth/logout`，清缓存后重新预热setup状态。 |
| API封装 | `api/client.ts`集中Cookie credentials、CSRF、身份核实、错误处理与版本冲突通知；不要在页面直接另写fetch绕过。API路径不是Vite的页面部署前缀。 |
| M5文件传输 | `api/m5.ts`统一调用同一个`api/client.ts`。原档与ZIP下载用`responseType: "blob"`；成功读取Blob后再次检查当前会话身份，避免跨标签切号取得旧账号结果。恢复上传直接以File/Blob为body并设置`contentType: "application/zip"`，不包装JSON或multipart。JSON预览仍为FormData file字段。 |
| CSRF | 所有写请求携带绑定会话或预认证Cookie的 `X-CSRF-Token`。M5原档/备份敏感下载使用POST+CSRF。`POST /internal/backups`使用独立本机令牌，不是用户页面接口。 |
| 幂等与版本 | 对契约要求的业务提交传 `X-Request-Id`，一次意图固定编号，断网/5xx重试复用；已明确成功或业务拒绝后才结束意图。修改时提交 `version`，409后刷新确认，不能自动覆盖。`useSubmitIntent()`与M4 `features/pay/useM4Mutation.ts`应保留。 |
| M5提交生命周期 | `features/finance/useM5Mutation.ts`冻结提交闭包并复用编号，成功失效`m5/m4/schedules/shops/users`相关缓存；错误保留重试或冲突状态。M5新增POST由`m5Api.createBody()`去掉编辑草稿的version，PATCH/PUT保留version。原档/ZIP下载与只读诊断不要求业务幂等号。 |
| 金额与公式 | 业务金额以整数分传输，运行时安全范围±9007199254740991；输入用精确字符串工具转换，不能 `parseFloat()*100`。比例用基点`rateBp`。新账ROUND_HALF_UP；历史旧口径由后端冻结计算；页面不得另建公式引擎。容量百分比等非金额字段可以是小数。 |
| 共用错误 | `AUTH_REQUIRED`、`CSRF_INVALID`、`FORBIDDEN`、`ACCOUNT_NOT_APPROVED`、`VALIDATION_ERROR`、`VERSION_CONFLICT`、`RATE_LIMITED`、`NOT_FOUND`。`error.code/message`供业务提示；401清身份，409使相关缓存过期；不将失败展示为成功。 |
| Hook视图替换 | M2～M5业务页已有独立数据Hook，重设计主要替换页面视图，保留Hook接口、提交意图、缓存键、时间校准与权限状态。M1认证页、Account/Staff/Shops/AuditLogs仍有页面内请求与表单逻辑；本清单如实标明，M5.5替换时需保留这些逻辑或先抽离，当前不追加重构任务。 |

## 二、逐页路由与代码位置

| 路由 | 角色/入口条件 | 页面文件 | 数据Hook或当前逻辑位置 |
| --- | --- | --- | --- |
| `/setup` | 尚未初始化 | `pages/auth/SetupPage.tsx` | 页面内表单 + `contexts/AuthContext.tsx` |
| `/login` | 已初始化、未登录 | `pages/auth/LoginPage.tsx` | 页面内表单 + `useAuth()` |
| `/register` | 已初始化、未登录 | `pages/auth/RegisterPage.tsx` | 页面内表单 + `useAuth()` |
| `/account-status` | 已登录、非approved | `pages/auth/AccountStatusPage.tsx` | `useAuth()` + 页面内刷新/退出状态 |
| `/employee` | approved employee | `pages/employee/EmployeeHomePage.tsx` | `features/schedules/useEmployeeHomeData.ts` |
| `/employee/grab` | approved employee | `pages/employee/EmployeeGrabPage.tsx` | `features/grab/useEmployeeGrabData.ts` |
| `/employee/schedules` | approved employee | `pages/employee/EmployeeSchedulesPage.tsx` | `features/schedules/useEmployeeSchedulesData.ts` + `features/exchanges/useEmployeeShiftChangesData.ts` |
| `/employee/work` | approved employee | `pages/employee/EmployeeWorkPage.tsx` | `features/handoff/useEmployeeWorkData.ts`；复用 `useBusinessEntryEditor.ts` |
| `/employee/chat` | approved employee | `pages/employee/EmployeeChatPage.tsx` | `features/chat/useShopChatData.ts` |
| `/employee/wages` | approved employee | `pages/employee/EmployeeWagesPage.tsx` | `features/wages/useEmployeeWagesData.ts` |
| `/employee/account` | approved employee | `pages/shared/AccountPage.tsx` | 页面内表单 + `useAuth()` |
| `/employer` | approved manager | `pages/employer/EmployerOverviewPage.tsx` | `features/overview/useEmployerOverviewData.ts` |
| `/employer/schedules` | approved manager | `pages/employer/EmployerSchedulesPage.tsx` | `features/schedules/useEmployerSchedulesData.ts` |
| `/employer/grab-plans` | approved manager | `pages/employer/EmployerGrabPlansPage.tsx` | `features/grab/useEmployerGrabPlansData.ts` |
| `/employer/shift-changes` | approved manager，只读流转 | `pages/employer/EmployerShiftChangesPage.tsx` | `features/exchanges/useEmployerShiftChangesData.ts` |
| `/employer/handoff` | approved manager | `pages/employer/EmployerHandoffPage.tsx` | `features/handoff/useEmployerHandoffData.ts`；复用 `useBusinessEntryEditor.ts` |
| `/employer/chat` | approved manager | `pages/employer/EmployerChatPage.tsx` | `features/chat/useShopChatData.ts` |
| `/employer/reviews` | approved manager | `pages/employer/EmployerReviewsPage.tsx` | `features/reviews/useEmployerReviewsData.ts` |
| `/employer/formulas` | approved manager | `pages/employer/EmployerFormulasPage.tsx` | `features/formulas/useEmployerFormulasData.ts` |
| `/employer/payroll` | approved manager | `pages/employer/EmployerPayrollPage.tsx` | `features/payroll/useEmployerPayrollData.ts` |
| `/employer/adjustments` | approved manager | `pages/employer/EmployerAdjustmentsPage.tsx` | `features/adjustments/useEmployerAdjustmentsData.ts` |
| `/employer/wages` | approved manager | `pages/employer/EmployerWagesPage.tsx` | `features/wages/useEmployerWagesData.ts` |
| `/employer/daily-ledgers` | approved manager | `pages/employer/EmployerDailyLedgersPage.tsx` | `features/daily-ledgers/useEmployerDailyLedgersData.ts` |
| `/employer/expenses` | approved manager | `pages/employer/EmployerExpensesPage.tsx` | `features/expenses/useEmployerExpensesData.ts` |
| `/employer/profit-reports` | approved manager | `pages/employer/EmployerProfitReportsPage.tsx` | `features/profit-reports/useEmployerProfitReportsData.ts` |
| `/employer/shops` | approved manager | `pages/employer/ShopsPage.tsx` | 页面及其内嵌表单组件内请求 |
| `/employer/staff` | approved manager | `pages/employer/StaffPage.tsx` | 页面及其内嵌表单组件内请求 |
| `/employer/account` | approved manager | `pages/shared/AccountPage.tsx` | 页面内表单 + `useAuth()` |
| `/employer/import` | approved manager | `pages/employer/EmployerImportPage.tsx` | `features/import/useEmployerImportData.ts` |
| `/employer/backups` | approved manager | `pages/employer/EmployerBackupsPage.tsx` | `features/backups/useEmployerBackupsData.ts`，共享`useBackupStatus()` |
| `/employer/audit-logs` | approved manager | `pages/employer/AuditLogsPage.tsx` | 页面内 `useInfiniteQuery` 与筛选状态 |

## 三、认证与账号页面

| 页面/动作 | 接口 | 主要请求 → 主要响应 |
| --- | --- | --- |
| setup初始化 | `POST /setup/manager` | `name/password/passwordConfirm/setupToken` → `user/csrfToken`；成功后标记initialized，进入店长端。 |
| login登录 | `POST /auth/login` | `name/password` → `user/csrfToken`；按角色和账号状态分流。 |
| register注册 | `POST /auth/register` | `name/password/passwordConfirm` → `user`；不自行认定通过审核。 |
| account-status刷新 | `GET /setup/status`、`GET /auth/me` | `user.status`决定pending/rejected/disabled提示；approved后转角色首页。 |
| account-status退出 | `POST /auth/logout` | 无业务body → `success`；失败时仍说明未成功注销。 |
| employee/account、employer/account | `POST /auth/password` | `oldPassword/newPassword/newPasswordConfirm` → 刷新`user/csrfToken`；旧会话撤销。初始资料直接取`useAuth.user`。 |

本组关键状态/错误：`SETUP_ALREADY_DONE`、`SETUP_TOKEN_INVALID`、`INVALID_CREDENTIALS`、`USERNAME_TAKEN`、`RATE_LIMITED`。姓名+密码流程无邮箱。密码和临时密码不能写日志或浏览器长期缓存。

## 四、员工首页、抢班与排班

### `/employee`

加载 `GET /schedules?startDate&endDate&includeHistorical=false`（今天至后6天）、`GET /grab-plans`、`GET /shift-changes?status=pending`。本页无业务写入，按钮跳往相应业务页。

展示数据：本人 `id/date/slot/shopIds/shopNames/status/shopCheckins/startsAt/endsAt`；抢班计划 `name/currentRound/rounds/myUsedByRound/cells`和`serverNowEpochMs`；待确认调班 `applicantId/recipientId/kind/status`。Hook把排班拆今日/近期，把待处理拆收件/发件。员工响应不含他人工资、历史内部来源或抢班占位名单。

### `/employee/grab`

| 动作 | 接口 | 主要请求 → 主要响应 |
| --- | --- | --- |
| 加载/15秒刷新 | `GET /grab-plans` | → `role=employee/serverNowEpochMs/serverNowIso/items`；每计划含`id/name/startDate/endDate/rounds/version/closed/currentRound/myUsedByRound/cells`。 |
| 跨店同班抢班 | `POST /grab-plans/{id}/claims` | `version/date/slot/shopIds` → `schedule/roundNumber`。 |

`cells`含`date/slot/shopId/shopName/capacity/used/remaining/mine/shopActive`；无`assignees`。倒计时采用返回的服务端时间加`grabClock.ts`。状态区分未开始、开放轮次、等待下一轮、已结束、关闭。关键错误：`GRAB_NOT_OPEN/GRAB_QUOTA_EXCEEDED/GRAB_CAPACITY_FULL/GRAB_PLAN_LOCKED/VERSION_CONFLICT`。一次跨店选择作为同一提交意图；不能部分成功后在前端拼接成成功。

### `/employee/schedules`（排班与调班两个页内Tab）

| 动作 | 接口 | 主要请求 → 主要响应 |
| --- | --- | --- |
| 门店与本人周表 | `GET /shops`；`GET /schedules/week?date&shopId` | 门店只`id/name/status`；周表`role/startDate/endDate/items`，仅本人班次。 |
| 排班历史抽屉 | `GET /schedules/history?date` | → `items`含操作、原因、前后快照和时间，员工侧已裁剪敏感信息。 |
| 调班列表/候选 | `GET /shift-changes?status&kind` | → `items/myEligibleShifts/colleagues/serverNowEpochMs`；本人可发起班次与合法同事候选来自此响应，不调用店长users接口。 |
| 换班对方班次 | `GET /shift-changes/colleagues/{id}/shifts` | → `items`，仅选择收件人且换班模式打开时请求。 |
| 发起退/转/换班 | `POST /shift-changes` | `kind/sourceId/sourceVersion/shopIds/recipientId?/targetId?/targetVersion?/targetShopIds?/reason` → `item/source/target`等变更响应。 |
| 撤回/同意/拒绝 | `POST /shift-changes/{id}/cancel`、`accept`、`reject` | `version/reason` → 最新申请及关联排班。 |

班次真实打卡看`shopCheckins[].checkedIn/enteredAt`，`workStarted`只是锁定。申请状态 `pending/completed/cancelled/rejected/invalid`，`staleReason/responseReason/events`用于解释失效和流转。关键错误 `SCHEDULE_LOCKED/SHIFT_CHANGE_CONFLICT/SHIFT_CHANGE_NOT_ELIGIBLE/VERSION_CONFLICT`。员工不显示`wageDisplay/historyWages/historyDigest/legacyEmployeeId/sourceRowCount`。

## 五、当班与交接记录

### `/employee/work`

初始加载 `GET /handoff/workspace`（30秒刷新）、`GET /shops`。workspace含`serverNowEpochMs/todayBeijing/shifts/windowShops`；选择班次后加载 `GET /shifts/{shiftId}/proofs` 和 `GET /shifts/{shiftId}/business-entries`。近期同店记录使用 `GET /handoff/records?date&shopId`。

`POST /handoff/check-in`提交`shiftId/shopIds`，返回`shift/checkedInShopIds/windowShopIds`；每店是否打卡以`shopCheckins`为准。

### `/employer/handoff`

加载 `GET /shops`和`GET /handoff/records?date&shopId`（30秒刷新）；响应`bundles`每项含`shift/proofs/businessEntries/canOpenShiftDetails`，另有`windowShops/recentEmployees`与校时时间。此页没有代员工点击上班操作。可以修订已提交凭证和业务，复用下面两组接口。

### 两页共同使用的凭证/业务数据组

| 动作 | 接口 | 主要请求 → 主要响应 |
| --- | --- | --- |
| 上传凭证图片 | `POST /proofs/upload`，multipart | `shiftId/shopId/phase/file` → `fileId/contentType/sizeBytes/contentHash`。 |
| 批量提交凭证 | `POST /proofs/save-batch` | `shiftId/phase/items[]`；每店`shopId/version/mainFileId/extraFileIds/note/reason` → 已保存凭证。 |
| 凭证读图 | `GET /proofs/files/{fileId}` | 二进制图片，实时鉴权；不是静态资源URL。 |
| 业务归属候选 | `GET /shifts/{shiftId}/business-targets?shopId&date&entryId` | → `date/attributionAt/windowShifts/dateShifts`。 |
| 上传业务图片 | `POST /business-entries/upload`，multipart | `entryId/sourceShiftId/shopId/file` → `fileId/contentType/sizeBytes/contentHash`。 |
| 保存六类业务 | `PUT /business-entries/{entryId}` | `version/sourceShiftId/shopId/type/amountCents/occurredAt/attributionMode/targetEmployeeId?/targetShiftId?/fileIds/note/reason` → 最新业务。 |
| 业务读图 | `GET /business-entries/files/{fileId}` | 二进制图片，实时鉴权。 |

凭证字段：`phase/mainFileId/extraFileIds/note/submitterId/firstSubmittedAt/editExpiresAt/version/checkedStatus/canEdit/history`。业务字段：`sourceShiftId/targetShiftId/sourceShift/targetShift/type/formulaModule/amountCents/fileIds/attributionMode/firstSubmittedAt/editExpiresAt/canEdit/checkedStatus/history`。编辑器统一在`features/handoff/useBusinessEntryEditor.ts`，不能把归属选择逻辑移回视图重新实现。

员工同店他人记录按最近4人窗口；本人提交或计薪归属数据按关联保留读取，首次提交人24小时内可改。店长可改已有材料。关键错误：`SHOP_WINDOW_FORBIDDEN/ARTIFACT_EDIT_EXPIRED/WORK_ENTRY_OUT_OF_WINDOW/PROOF_CONFLICT/BUSINESS_CONFLICT/INVALID_IMAGE`。窗口丢失须清除他人记录和图片缓存，不能误删本人关联授权。

## 六、分店群聊（`/employee/chat`、`/employer/chat`）

两个页面共用 `features/chat/useShopChatData.ts`，使用同一接口；权限由后端按角色裁剪。

| 动作 | 接口 | 主要请求 → 主要响应 |
| --- | --- | --- |
| 门店与可发言状态 | `GET /chat/shops` | → `todayBeijing/serverNowEpochMs/items[shopId,shopName,status,canSend,recentMemberCount]`。 |
| 搜索、上翻、增量 | `GET /chat/messages?shopId&date&q&before&after` | → `items/hasMore/cursor/oldestCursor/accessibleShopIds/sendableShopIds/isReadOnlyDate/todayBeijing`；before/after按具体操作择一。 |
| 上传图片 | `POST /chat/upload`，multipart | `shopId/file`；封装在选中历史日期时还带`?date`作为只读写入保护提示 → 图片元数据。 |
| 发送消息 | `POST /chat/messages` | `shopId/text/fileIds`；封装可带`?date` → 最新消息。 |
| 读图 | `GET /chat/files/{fileId}` | 二进制图片，当前权限实时校验。 |

消息字段`id/shopId/shopName/senderId/senderName/senderRole/text/fileIds/date/createdAt`。3秒增量轮询、日期按服务端北京时间；历史日期只读，停用门店只读。员工被挤出窗口后清除该店缓存与草稿。错误重点`SHOP_WINDOW_FORBIDDEN/CHAT_READ_ONLY/INVALID_IMAGE`。POST的可选date来自当前封装，主OpenAPI写入参数未单独列出，交付时保持现行Hook行为即可。

## 七、店长日常运营页面

### `/employer`

加载 `GET /users`、`GET /shops`、`GET /settings/payroll-defaults`、`GET /schedules?date`、`GET /grab-plans`。Hook计算待审核人员、在营门店、店长/员工数量、默认提成、今日排班与开放计划；不是另一个独立经营统计接口。快捷审核使用 `POST /users/{id}/approve`，body `version/reason`。其余入口跳往对应页面。

`EmployerShell`已挂载 `components/finance/BackupAlerts.tsx`，共用 `features/backups/useEmployerBackupsData.ts` 导出的`useBackupStatus()`→`GET /backups`，查询键`["m5","backups"]`。有queued/running任务时3秒刷新，否则60秒；备份页复用同一查询。全店长端显著提示`CAPACITY_75/CAPACITY_85/BACKUP_FAILED/OFFSITE_FAILED`，提供“查看备份状态”链接。异地未配置、通知未配置等信息留在备份页如实显示，不冒充成功。

### `/employer/schedules`

| 动作 | 接口 | 主要请求 → 主要响应 |
| --- | --- | --- |
| 筛选档案 | `GET /shops`、`GET /users` | 店长完整门店和人员列表，用于门店/员工选项。 |
| 按日/范围查班 | `GET /schedules?date&startDate&endDate&shopId&employeeId&slot&includeHistorical` | → `role=manager/startDate/endDate/items`。 |
| 周表 | `GET /schedules/week?date&shopId&employeeId` | → 一周全员班次与历史投影。 |
| 历史操作 | `GET /schedules/history?date` | → `items[action/reason/before/after/actorName/createdAt]`。 |
| 新增/修改排班 | `POST /schedules`；`PATCH /schedules/{id}` | `date/slot/employeeId/shopIds/reason`，修改加`version` → `schedule`。 |
| 取消 | `POST /schedules/{id}/cancel` | `version/reason` → 软取消后的班次。 |

店长班次除员工公共字段外含`wageDisplay/historyDigest/historyWages/legacyEmployeeId/sourceRowCount`。M5扩展还包含`historicalCompletionStatus/historicalPublicationStatus/historicalPaymentStatus/historicalIncompleteCount/historicalFutureCount`。页面`renderManagerWageInfo()`对历史班次展示“历史计算值”，用精确整数工具汇总返回的`historyWages`或使用`wageDisplay.amountCents`；明确“完成、公布和付款状态未知”，并显示不完整/未来条数。它只汇总后端冻结值，不重新执行公式。新班次继续显示正常快照及stale。历史班次仍不在此页面改派/取消。关键错误`SCHEDULE_CONFLICT/SCHEDULE_LOCKED/VERSION_CONFLICT`。

### `/employer/grab-plans`

加载 `GET /grab-plans`与`GET /shops`。店长计划多出`cells[].assignees[employeeId,employeeName,roundNumber]`和`events`；同样含服务端时间、轮次、额度和名额。

新增 `POST /grab-plans`、修改 `PUT /grab-plans/{id}`：`name/startDate/endDate/rounds[opens,closes,quota]/cells[date,slot,shopId,capacity]/reason`，修改另传`version`。关闭 `POST /grab-plans/{id}/close`：`version/reason`。最多31天/2000格、三轮依次不重叠由后端校验；开始后仅关闭。错误`GRAB_PLAN_OVERLAP/GRAB_PLAN_LOCKED/VERSION_CONFLICT`。本页不调用claims替员工抢班。

### `/employer/shift-changes`

仅 `GET /shift-changes?status&kind`。响应`role=manager/serverNowEpochMs/items`，每项含申请人与接收人、源/目标排班、涉及店铺、状态、原因、版本、时间与事件。没有创建/同意/拒绝按钮，也不应接入写接口。店长不代员工审批。

## 八、核对与薪酬页面

### `/employer/reviews`

加载`GET /shops`、`GET /reviews/overview?date&shopId`；选班后`GET /shifts/{shiftId}/review`。概览按日列班次，详情`shift/ready/shops/businessEntries`；每店含凭证、`currentProofVersions/recordedProofVersions/proofChangedSinceReview/startCents/endCents/commuteDiffCents/status/version/history`。

逐店保存/确认：`PUT /shifts/{shiftId}/reviews/shops/{shopId}`，body `action/version/startCents/endCents/proofVersions/start+end/reason`（`proofVersions`为含`start/end`的对象，非平铺字段）。逐笔业务确认/退回：`POST /business-entries/{entryId}/review`，body `action/version/reason`。视图中的凭证和业务图片仍走第五节受保护图片接口。

错误`REVIEW_CONFLICT/REVIEW_PROOF_STALE/REVIEW_INCOMPLETE`；材料版本变化后不能用旧图片完成确认。

### `/employer/formulas`

| 动作 | 接口 | 主要请求 → 主要响应 |
| --- | --- | --- |
| 列表/语法说明 | `GET /formulas?includeArchived=true` | `defaultFormulaId/items/events/supportedVariables/supportedFunctions`；公式含`id/version/name/expr/note/status/isDefault/parentFormulaId/createdByName/createdAt/archivedAt`。 |
| 新建/复制版本 | `POST /formulas` | `name/expr/note/parentFormulaId?/setAsDefault/reason` → 新公式与默认状态。 |
| 切默认/归档 | `POST /formulas/{id}/set-default`、`archive` | `reason` → 最新公式状态。 |
| 防抖试算 | `POST /formulas/evaluate` | `expr/roundingMode/variables`（各模块整数分与`rateBp`） → `valid/roundingMode/normalizedVariables/unroundedYuan/amountCents`。 |

试算不要求requestId。错误`FORMULA_INVALID/FORMULA_CONFLICT/FORMULA_DEFAULT_PROTECTED`。公式不可原地编辑，页面“编辑”实际应创建新版本；前端没有第二套解析器。

### `/employer/payroll`

加载`GET /shops`、`GET /formulas?includeArchived=true`、`GET /payroll/overview?date&shopId`；选班后`GET /shifts/{shiftId}/payroll`。概览字段`draftTotalCents/readyCount/missingCount/staleCount/items`；详情字段`sourceHash/readyForSnapshot/hasSnapshot/stale/latestRevision/issues/totalPreviewCents/totalSnapshotCents/shops/history/inputHistory`。

逐店参数保存：`PUT /shifts/{shiftId}/payroll/inputs`，body `items[shopId,version,rateBp,adCents,formulaId]/reason`。生成快照：`POST /shifts/{shiftId}/payroll/snapshots`，body `sourceHash/latestRevision/shopInputVersions/reason`。

每店`shops[]`包含核对与业务合计、参数来源、公式版本/表达式、`inputVersion/shopSourceHash/previewCalculation/latestSnapshot/stale/issues`。逐店计薪后汇总，保留负工资。错误`PAYROLL_NOT_READY/PAYROLL_CONFLICT`。`GET /payroll/monthly`契约存在，但目前此页Hook未调用，不能把它写成当前页面初始请求。

### `/employer/adjustments`

加载`GET /shops`、`GET /users`、`GET /adjustments?month&shopId&employeeId&includeVoided`。新增`POST /adjustments`、编辑`PATCH /adjustments/{id}`：`shopId/employeeId/date/type/nature/amountCents/note/reason`，编辑加`version`；作废`POST /adjustments/{id}/void`：`version/reason`。

字段`empNameSnapshot/date/month/type/nature/amountCents/signedAmountCents/note/version/voided/isHistorical/legacyLocked/history`。`nature=bonus/deduction`决定加减，金额本身为正。M5已在这个既有页面启用“修订历史”：仍由 `features/adjustments/useEmployerAdjustmentsData.ts`调用原`PATCH /adjustments/{id}`，带version/reason并单独确认“保留来源版本、原始JSON不变、已公布工资走补差”；历史作废仍用`POST /adjustments/{id}/void`，带version/reason并危险确认，不新增另一套奖惩入口。后端拒绝缺少可修订来源的旧锁记录。错误`ADJUSTMENT_LOCKED/VERSION_CONFLICT`。写后工资来源和未公布单状态会变化。

### `/employer/wages`

| 动作 | 接口 | 主要请求 → 主要响应 |
| --- | --- | --- |
| 月概览 | `GET /wages?month`；`GET /time` | `role=manager/month/summary/items`；时间供付款日期限制与显示。 |
| 员工月详情 | `GET /wages/{month}/employees/{employeeId}` | 工资来源、奖惩、最新应发、差额、待公布状态、工资单和付款历史。 |
| 确认/刷新 | `POST /wages/confirm` | `employeeId/month/sourceHash/latestRevision/expectedPendingId?/expectedPendingVersion?/reason` → `outcome/detail`。 |
| 公布/撤销 | `POST /wages/statements/{id}/publish`、`cancel` | `version/reason` → 最新月详情。 |
| 线下发放登记 | `POST /wages/statements/{id}/payments` | `version/amountCents/paidOn/method/note/reason` → 最新月详情。 |
| 作废发放 | `POST /wages/statements/{id}/payments/{paymentId}/void` | `version/reason` → 最新月详情。 |

详情主要字段：`shifts/adjustments/shiftCommissionCents/bonusCents/deductionCents/latestTotalCents/sourceHash/issues/canConfirmOrRefresh/latestRevision/lastPublishedTargetCents/proposedDiffCents/hasUnconfirmedDiff/pendingStatementId/pendingIsStale/publishedTotalCents/paidCents/positiveRemainingCents/negativeRecoveryCents/statements`。

工资单含`kind/status/isStale/amountCents/targetTotalCents/sourceHash/paidCents/remainingCents/recoveryRequired/version/snapshot/payments/history`。状态为pending/published/cancelled，stale为独立标记；`cancelled_zero_difference`表示只撤旧单不建零补差。付款方式`bank/wechat/alipay/cash/other`，负补差标待回收，不传负付款。错误`WAGE_NOT_READY/WAGE_CONFLICT/WAGE_STATEMENT_STALE/WAGE_NO_DIFFERENCE/WAGE_ALREADY_PUBLISHED/WAGE_PAYMENT_INVALID/WAGE_PAYMENT_EXCEEDED`。

M5增加的`historicalCalculatedCents/historicalRecordCount/historicalIncompleteCount/historicalFutureCount/historicalCompletionStatus/historicalPublicationStatus/historicalPaymentStatus/historicalItems`已交给 `components/finance/HistoricalWageSummary.tsx`展示：旧口径历史计算值、输入条数、不完整/未来条数、完成/公布/付款均未知；详情可展开`historicalItems[recordId,date,inputState,calculatedCents]`。这些值与新版工资单/付款区分开，导入不自动形成已确认或已公布工资。员工工资页不新增历史计算明细接口。

### `/employee/wages`

只调用 `GET /wages`，期待`role=employee/items`。每项**仅**`month/totalAmountCents/lastPublishedAt`，只包括本人已公布月份。没有工资详情、公式、比例、他人金额、付款流水或未公布草稿接口。Hook验证role并按当前`user.id`隔离；恢复窗口聚焦时会话核验与工资缓存刷新由共用AuthContext承担。

## 九、基础档案与审计

### `/employer/shops`（店铺与默认配置两个Tab）

| 动作 | 接口 | 主要请求 → 主要响应 |
| --- | --- | --- |
| 门店列表 | `GET /shops` | `items[id,name,status,note,version,createdAt]`。 |
| 创建/编辑 | `POST /shops`；`PATCH /shops/{id}` | `name/note/version`；编辑含`reason` → `shop`。 |
| 停用/恢复 | `POST /shops/{id}/disable`、`enable` | `version/reason` → `shop`。 |
| 分店覆盖 | `GET/PUT /shops/{id}/settings` | PUT `rateBp/adCents/version` → `shopId/rateBp/adCents/version/updatedBy/updatedAt/effective`。 |
| 标准班次与全局默认 | `GET /shift-slots`；`GET/PUT /settings/payroll-defaults` | 班次`key/name/start/end/crossesMidnight`；PUT `rateBp/adCents/version` → 最新默认配置与更新时间。 |

`adCents`按四个班次键组织；null表示继承/未设置，不自动填零。`effective`展示分店实际继承结果。至少留一家在营门店，错误`LAST_ACTIVE_SHOP/VERSION_CONFLICT`。标准四班在此显示，当前没有任意新增自定义班次时段写接口。

### `/employer/staff`

| 动作 | 接口 | 主要请求 → 主要响应 |
| --- | --- | --- |
| 查询 | `GET /users?status&role&q` | `items`包含`id/name/role/status/version/createdAt/rateBp`。 |
| 创建账号 | `POST /users` | `name/role/initialPassword?` → `user/temporaryPassword`；随机密码只本次展示。 |
| 审核/拒绝/停用/启用 | `POST /users/{id}/approve`、`reject`、`disable`、`enable` | `version/reason` → `user`。 |
| 升降角色 | `PATCH /users/{id}/role` | `role/version/reason` → `user`，角色变化吊销旧会话。 |
| 设置提成 | `PATCH /users/{id}/rate` | `rateBp/version` → `user`；null恢复继承。 |
| 重置密码 | `POST /users/{id}/reset-password` | 无body → `temporaryPassword`，吊销目标全部旧会话。 |

状态pending/approved/rejected/disabled；最后一位approved店长受保护。错误`LAST_MANAGER_PROTECTED/USERNAME_TAKEN/VERSION_CONFLICT`。不得把临时密码保存到审计或长期缓存。

### `/employer/audit-logs`

加载`GET /users`建立操作者姓名映射；列表`GET /audit-logs?actorId&action&targetType&cursor&limit`，无限分页响应`items/nextCursor`。每条含`id/actorId/action/targetType/targetId/reason/before/after/ip/createdAt`，详情弹窗展示前后快照。本页无修改、删除或修复动作。

## 十、M5五页实际接口映射

以下五页均只允许approved manager，员工403；新增/修改保留version、reason、CSRF和逻辑提交编号。本节已读取实际页面和Hook，所述为代码接入事实；业务、金额与浏览器验收仍由各轮执行证据另行证明。共同API封装为`api/m5.ts`。

### `/employer/daily-ledgers`

| 动作 | 接口 | 主要请求 → 主要响应 |
| --- | --- | --- |
| 日期区间与门店筛选 | `GET /daily-ledgers?dateFrom&dateTo&shopId&includeVoided`；`GET /shops` | `items/missingDays/warnings`；缺失项含`shopId/shopName/date/state=not_recorded或voided`。 |
| 新增/修订 | `POST /daily-ledgers`；`PATCH /daily-ledgers/{id}` | `shopId/date/revenueCents/transferCents/refundCents/costCents/adSpendCents/shareCents/refundManual/transferManual/note/reason`；修订加version。 |
| 作废/恢复 | `POST /daily-ledgers/{id}/void`、`restore` | `version/reason` → `ledger`。 |
| 当日日历联动 | `GET /schedules?date&shopId&includeHistorical=true` | 由`m2Api.getSchedules`获取所选日排班与历史投影，不另建工资公式。 |

实际Hook为`features/daily-ledgers/useEmployerDailyLedgersData.ts`；调用`m5Api.ledgers/saveLedger/ledgerAction`以及`m1Api.listShops/m2Api.getSchedules`。流水字段除录入值外含`referenceRefundCents/referenceTransferCents/actualRevenueCents/grossProfitCents/ledgerProfitCents/voided/isHistorical/legacyLocked/sourceRecordId/version/history`。同店同日唯一；租号分成仅参考；四种视图为`daily/month/half/year`，Hook根据月份/半年/全年生成同一接口日期区间。历史PATCH弹出单独修订确认，保留version+reason；作废/恢复经危险操作确认。错误`FINANCE_CONFLICT/LEGACY_LOCKED`。

### `/employer/expenses`

`GET /expenses?month&shopId&includeVoided` + `GET /shops`；新增`POST /expenses`、修订`PATCH /expenses/{id}`：`shopId/date/nature/type/amountCents/note/reason`，修改加version；作废`POST /expenses/{id}/void`：`version/reason`。

实际Hook为`features/expenses/useEmployerExpensesData.ts`；调用`m5Api.expenses/saveExpense/voidExpense`与`m1Api.listShops`。响应`items/incomeCents/expenseCents`；单条含`nature=income或expense/amountCents/version/voided/isHistorical/legacyLocked/sourceRecordId/history`。方向由nature决定，金额为正；归入净利润。历史修订另有确认弹窗，作废带原因；当前没有恢复其他收支的独立接口或按钮。错误`FINANCE_CONFLICT/LEGACY_LOCKED`。

### `/employer/profit-reports`

实际Hook为`features/profit-reports/useEmployerProfitReportsData.ts`，调用`m5Api.profit/fees/saveFee`与`m1Api.listShops`：`GET /profit-reports?year&month&shopId`（年度模式不传month）、`GET /shops`、`GET /month-fees?month&shopId`；月抽成保存`PUT /month-fees/{shopId}/{month}`：`amountCents/version/reason`。年度模式下抽成编辑仍针对所选月份，不把全年当一个抽成记录。

响应`year/month/shopId/totals/periods/shops/warnings`。金额字段包括`revenueCents/transferCents/refundCents/actualRevenueCents/costCents/grossProfitCents/adSpendCents/ledgerProfitCents/wagesCents/otherExpenseCents/otherIncomeCents/monthFeeCents/netProfitCents/legacyCalculatedNetCents`，另有`recordedDays/missingDays`。`components/finance/FinanceChart.tsx`承载五张ECharts：实际营收趋势、净利润趋势、经营成本与投流、门店营收与利润、工资与其他收支；复用periods/shops，不另请求图表API，无日流水的营收/成本数据点传null。

利润扣应发工资，不以登记付款代替。缺流水或工资未就绪时`netProfitCents=null`并显示“数据未齐，暂不形成完整净利润”；`legacyCalculatedNetCents`单列为“旧程序计算值（仅同份备份对账）”。月抽成逐店独立并全店合计，历史抽成修订单独确认原档不变。当前月/年口径由后端截至北京时间今日；未来记录保留旧账对账值，不在视图伪造未来收入。错误`FINANCE_CONFLICT`，缺失通常是warnings而非请求失败。

### `/employer/import`

| 动作 | 接口 | 主要请求 → 主要响应 |
| --- | --- | --- |
| 导入批次/预览 | `GET /imports`；`POST /imports/preview` multipart file；`GET /imports/{id}` | `batch/shops/employees/conflicts/canCommit`。 |
| 确认导入 | `POST /imports/{id}/commit` | `version/shops[legacyId,targetId,name?]/employees[legacyId,targetId,name?]/conflicts[key,action,version?]/reason` → `batch/importedCount/revisedCount/skippedCount/duplicate/accounts/warnings`。 |
| 原档下载 | `POST /imports/{id}/original` | CSRF；响应application/json原始字节attachment。只有originalAvailable=true时可用。 |
| 对账状态 | `GET /imports/{id}/reconciliation` | `status=not_run/passed/failed/comparedShifts/comparedEmployeeMonths/comparedShopMonths/differenceCount/message/details`。 |
| 七模块列表/详情 | 实际调用 `GET /manual-shifts?dateFrom&dateTo&shopId&employeeId&offset&limit=50`；`GET /manual-shifts/{id}` | `items/total`或`shift`；Hook按月份与筛选分页，切筛选重置offset。契约支持importId但当前列表不传，不限于选中批次。 |
| 补录/修订 | `POST /manual-shifts`；`PATCH /manual-shifts/{id}` | `importId?/shopId/employeeId/date/slot/modules/checkedModules/rateBp/adSpendCents/formulaExpr/note/reason`，修订加version。 |

实际Hook为`features/import/useEmployerImportData.ts`；调用`m5Api.imports/import/previewImport/commitImport/original/reconciliation/shifts/shift/saveShift`以及`m1Api.listShops/listUsers`。列表初始读取导入批次、门店、人员和所选月的七模块记录；选择批次后读取该批次与对账状态。JSON体检用FormData上传，前端限制4MiB；导入成功后跳至样本首个班次月份。原档下载使用Blob，保存文件名取批次name，手工来源无原档则禁用下载。新增账号CSV由当前响应在浏览器本地生成，无另一个下载接口；首次有密码响应默认遮罩，可由店长显示或下载，切批次清除本次结果。R4补充：Hook按非空`initialPassword`分出`accountsWithPasswords/accountsNeedingReset`；脱敏重试回执不显示伪密码圆点，不提供空密码CSV，明确提示账号已创建、需到人员管理重置，同时保留服务端warnings。

batch字段：`sourceKind=json/manual/originalAvailable/rawSha256?/normalizedSha256/sourceVersion?/status/version/counts/shiftRange/dailyRange/warnings/duplicateOf/createdAt/committedAt/publicationStatus/paymentStatus`。手工来源没有伪造JSON原档，rawSha/sourceVersion可为null。映射建议`create/link/resolve`；冲突`unchanged/revision/live_conflict/invalid/mapping`，选择`skip/revise`。新建账号返回`accounts[userId,name,initialPassword]`仅当前店长查看，不写明文日志。

七模块`commuteStart/commuteEnd/refund/transfer/commission/deposit/cost/afterSales`均为金额多格数组，`checkedModules`保存逐格布尔；旧commission语义对应usedDeposit。字段`calculatedCents/inputState(blank/partial/recorded)/completionStatus/isFuture/publicationStatus/paymentStatus/isHistorical/legacyLocked/history`分别表达计算值、输入状态与未知事实。改现行比例/公式不能重算冻结历史；修订留版本并对已公布新工资走补差。

错误`IMPORT_INVALID/IMPORT_CONFLICT/LEGACY_LOCKED`。同文件和跨备份逐记录防重复；不能把缺流水当零或自动完成/公布/发放。对账not_run不能展示为通过。

### `/employer/backups`

| 动作 | 接口 | 主要请求 → 主要响应 |
| --- | --- | --- |
| 状态/任务列表 | 实际页面轮询 `GET /backups` | `jobs/capacity/offsite/alerts/lastSuccessAt/recoverableAt/maintenance/snapshotRetentionDays/fullArchiveLimit`。契约另有`GET /backups/{id}`，当前Hook未单独调用。 |
| 手动备份 | `POST /backups` | `kind=snapshot或full/reason` → 202 `job`，之后查询实际状态。 |
| 完整包下载 | `POST /backups/{id}/download` | CSRF；application/zip字节附件；由downloadable决定可用。 |
| 恢复预检 | `POST /backups/restore/preview` | application/zip原始文件body，流式处理 → `id/version/status/snapshotAt/fileCount/sizeBytes/tableCounts/findings/canApply/requiresRelogin`。 |
| 维护切换恢复 | `POST /backups/restore/{id}/apply` | `version/reason` → `success/restoredAt/rollbackAvailable/requiresRelogin`。 |
| 只读诊断 | `POST /diagnostics` | CSRF、无业务body → `checkedAt/readOnly/ok/findings/tableCounts/fileCount`。 |

实际Hook为`features/backups/useEmployerBackupsData.ts`，调用`m5Api.backups/createBackup/downloadBackup/previewRestore/restore/diagnostics`；列表与Shell告警共用`useBackupStatus()`。job字段`kind/trigger/status(queued/running/succeeded/failed)/snapshotAt/completedAt/sizeBytes/downloadable/error/offsiteStatus/fileCount`；capacity有total/used/freeBytes与usedPercent、normal/warning/critical；offsite有configured、not_configured/not_synced/running/succeeded/failed、lastSuccessAt/error。恢复状态validated/invalid/applied。14天DB快照、最多1份完整包、75%/85%提示由后端返回。

ZIP覆盖数据库、图片、导入原档与manifest；手动/定时共用服务内写锁。下载Blob保存为`paydesk-backup-{job.id}.zip`。恢复File以前端8GiB上限作预检查后直接发送application/zip原始body，服务端再完成容量/路径/哈希/完整性校验；用户确认时提交预览version+reason。返回`success && requiresRelogin`后清除CSRF和查询缓存，按Vite BASE_URL跳转login。验证失败不能切换。错误`BACKUP_BUSY/BACKUP_INVALID/SERVICE_MAINTENANCE`。异地未配置或失败不能显示成功。诊断为只读，不加“自动修复账目”动作。

## 十一、非页面接口与离线入口

- `GET /health`用于进程存活，不等于数据库/业务就绪；当前不是独立页面。
- `GET /payroll/monthly?month&shopId`存在，但当前既有算薪页Hook未直接使用；是否被M5报表服务内部复用不等于新增页面HTTP请求。
- `POST /internal/backups`是定时任务内部入口：实际loopback连接、`X-Backup-Token`和`X-Request-Id`；不属于任何员工/店长页按钮，不用前端暴露内部令牌。
- portal数据库+proof-files兼容是离线迁移脚本，不另建未经路由的“页面”。
- 五页、上传/下载封装、Shell告警、历史工资/周表和历史奖惩修订映射均已按R2交付定点补齐。本稿仍不替代金额、迁移、备份恢复和浏览器验收证据。

## 十二、素材证据

- `contract-index.json`：本次读取的118个操作的精简参数、请求/响应模型与错误码索引。
- `hook-call-index.json`：52个现有页面/Hook/会话文件的API调用及feature import索引。
- `m5-final-call-index.json`：仅本次M5与受影响历史展示文件的补充调用索引，不重扫其余页面。
- 契约冻结说明：后续运行OpenAPI允许description/summary文案更新；结构比较应排除这两类文字，路径、方法、模型、安全声明和请求响应仍需一致，不为文案重导出m1～m5冻结快照。
- 本稿只读取源代码与契约，没有启动服务、没有运行测试、没有修改业务文件。
