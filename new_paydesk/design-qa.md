# 业务气泡间距与层级微调复验

> **历史设计验收**　下方为当时测试结果。截图通过本机相对路径定位，路径对应的文件可能不在 Git 中。当前桌面端测试请从[文档索引](docs/README.md)进入。

日期：2026-12-06。仅覆盖业务气泡外观及详情点击；下方较早紧凑气泡截图作为历史证据保留。

final result: passed

来源：用户指出拥挤的原卡片（`.local/m55-business-card-polish/reference/business-card-before.png`）。使用官方 CUA / 原独立 Chrome 已登录标签页，100% 缩放，在 1440×900、390×844 检查；原图与实际截图在同一次工具输入中比较。加宽、留白和类型标签为本次有意调整，未增加业务字段。

- 两视口卡片均为 220×88；64×64 截图使用 `contain` 完整显示，图文间距 12px。业务类型为淡紫标签、15px/600；姓名 14px/500。时间保留在外上方，12px，与卡片间隔 6px。只有截图、类型、姓名，金额/状态等没有重新放入气泡。
- 390px 卡片左右位置 110–330，页面没有横向溢出，文字、图片、时间均无裁切或重叠。证据：桌面（`.local/m55-business-card-polish/browser/business-card-after-1440.jpg`）、窄屏（`.local/m55-business-card-polish/browser/business-card-after-390.jpg`）、原生局部截图（`.local/m55-business-card-polish/browser/business-card-detail-after.jpg`）。
- 点击卡片仍打开原记录详情，保留 ¥23.00、备注 `12`、图片、版本历史和编辑入口；随后关闭，未保存。证据：详情（`.local/m55-business-card-polish/browser/business-detail-390.jpg`）。

没有本轮未解决的 P0/P1/P2。错误日志为空；未做上传、删除、提交或数据修改。本人右侧卡片已实际检查，当前未构造他人左侧记录，未把该方向列为浏览器实测。检查结束弹窗数量为 0，视口已恢复，保留独立复核页。

---

# 工作台卡片精简与记录分区复验

日期：2026-12-06。当前最终要求覆盖：凭证卡提示、业务气泡、本人记录分区、移除员工凭证/业务“添加截图”按钮，以及首页班数圆点。下方较早报告中的“添加截图按钮存在”属于已被本轮取代的历史状态。

final result: passed

来源为用户本轮截图，位于 .local/m55-work-card-simplify/reference（`.local/m55-work-card-simplify/reference`）。原图与实际界面在同一次工具输入中展示比较；删掉指定内容属于预期变化。官方 CUA / Chrome 新建独立标签页（原验收标签已不存在），沿用已登录会话；100% 缩放，1440×900 和 390×844。未操作用户原标签、未改动服务。

| 检查 | 结果与证据 |
| --- | --- |
| 凭证卡 | 保留上下班标题与状态，版本/“查看或修改凭证”/“点击提交凭证”消失。有图卡打开“修改上班凭证”，空卡打开“提交下班凭证”，原信息与取消入口正常。证据：桌面工作台（`.local/m55-work-card-simplify/browser/workspace-after-1440.jpg`）、已有凭证（`.local/m55-work-card-simplify/browser/proof-existing-after-1440.jpg`）。 |
| 业务气泡 | 气泡仅截图、业务类型“退款”、计薪人“小禾”；首次提交时间 `2026-12-06 17:08:13` 在气泡上方（时间底边 425.3、气泡顶边 429.3）。点击后仍有 ¥23.00、待核对、班次归属、备注 `12`、截图、v1/历史及编辑入口。证据：窄屏气泡（`.local/m55-work-card-simplify/browser/workspace-after-390.jpg`）、详情（`.local/m55-work-card-simplify/browser/business-detail-after-390.jpg`）、原编辑入口（`.local/m55-work-card-simplify/browser/business-edit-after-390.jpg`）。 |
| 本人记录分区 | 每班下增加独立淡紫色“上下班凭证”和“业务记录”区域，两区均有现有数据；原标题、说明、日期/门店筛选与班次信息保留，修改凭证/编辑业务入口仍在。390px 抽屉内容宽和滚动宽均 359，无横向溢出，可向下滚动查看记录。证据：1440（`.local/m55-work-card-simplify/browser/records-sections-after-1440.jpg`）、390（`.local/m55-work-card-simplify/browser/records-proof-after-390.jpg`）。 |
| 移除添加按钮 | 员工上下班凭证和业务新增/编辑输入框均无“添加截图”按钮，已有缩略图、预览/红 X 与说明框仍在；空凭证说明可直接输入，保存仍禁用，取消可达。测试文字已取消，未保存。证据：空凭证 390（`.local/m55-work-card-simplify/browser/proof-empty-input-after-390.jpg`），业务新增/编辑见上方截图。 |
| 首页班数 | 近期卡片仅显示“1 班”，装饰圆点消失；选择 12 月 8 日后 `aria-pressed=true`，对应日期与晚班详情正常。证据：首页 1440（`.local/m55-work-card-simplify/browser/home-shift-count-after-1440.jpg`）。 |

本轮未发现未解决的 P0/P1/P2；没有新增裁切、重叠或横向溢出。只出现 Zotero 扩展连接错误，未见应用错误。保留原字体、紫色主题、图片及点击交互；未上传、粘贴图片、删除、保存记录或修改用户业务数据。拖入/粘贴上传行为以相关自动化测试验证，不以本次只读浏览器检查代替实际提交测试。检查结束已关闭只读编辑弹层并恢复视口，保留独立复核标签。

---

# 最终计薪员工下拉复验

日期：2026-12-06。凭证输入框、业务图片红 X、工作区高度与计薪员工下拉均已完成本轮范围的浏览器验收；下方保留分项和历史证据。

final result: passed

来源：用户提供的下拉菜单样式（`.local/m55-proof-layout/reference/employee-select-target.png`）。使用独立 Chrome 标签页，刷新后连接已更新的本地前后端；100% 缩放、1440×900 和 390×844。参考图与实际菜单在同一次工具输入中比较。

| 检查 | 结果与证据 |
| --- | --- |
| 默认值与选项 | 新业务默认“小禾”，触发器和菜单均只显示姓名；白底下拉、选中背景与勾选符合参考样式。已移除编辑区原“计薪归属＋更改”和日期选择弹层。证据：云杉门店（`.local/m55-proof-layout/browser/payroll-yunshan-options-1440.jpg`）。记录卡和详情中的归属信息仍正常保留。 |
| 门店切换 | 切换云杉、青禾后均正常载入，当前真实数据两店都只有“小禾”可选，没有多余日期或班次文案。证据：青禾门店（`.local/m55-proof-layout/browser/payroll-qinghe-options-1440.jpg`）。 |
| 已有记录编辑 | 只读打开已有 23 元退款，进入编辑仍显示原计薪人“小禾”，金额、备注、图片保持。展开菜单、选择本人后关闭，没有保存。证据：编辑状态（`.local/m55-proof-layout/browser/payroll-edit-existing-1440.jpg`）。 |
| 窄屏 | 390px 视口菜单与提交区可达，菜单约 171×42，未越过左右边界或裁切姓名。证据：390 菜单（`.local/m55-proof-layout/browser/payroll-options-390.jpg`）。 |

没有本轮未解决的 P0/P1/P2。浏览器记录到两条 Zotero 扩展连接错误，未见应用本身错误。限定于实际可用数据：两店只有本人候选，因此未实测选取其他姓名，也不能仅凭界面证明“同店之前最近 3 班”的全部排除边界；该业务规则依赖后端与自动化测试验证。本次未新增排班或修改、保存任何业务记录。最后确认编辑弹窗数量为 0、员工仍为“小禾”，视口恢复并保留独立复核页。

随后以SQLite `mode=ro`核实当前预览库：两店源班之前只有12月5日夜班和晚班两条有效排班，员工均为小禾；去重并优先本人本班后只剩小禾，符合候选规则。未补造其他员工或排班来填充下拉框，此核对不是浏览器操作证据。

---

# 最终一体凭证输入框复验

日期：2026-12-06。此节取代下方大画布中间版的凭证布局结论；业务红 X 与工作区高度仍沿用已通过证据。计薪归属新下拉已完成，见顶部“最终计薪员工下拉复验”。

final result: passed

来源：用户最后的文字＋截图输入框（`.local/m55-proof-layout/reference/proof-composer-target.png`）。使用原独立 Chrome 标签页、100% 缩放，CSS 视口 1440×900 和 390×844；每组原图与实际截图均在同一次工具输入中展示比较。

| 检查 | 结果与最终证据 |
| --- | --- |
| 统一输入框 | 上下班均为同一白色框：上部直接输入说明，图片列表置于框内，右下“添加截图”。没有大主图画布、单独主/补图/备注区、Ctrl+V 徽章或数量行；界面字体与紫色主题保持现有设计。 |
| 直接输入 | 点击下班空框后 `document.activeElement` 为对应 `TEXTAREA`，可输入“界面验收文字（不保存）”，没有弹出文件选择器；没有图片时保存按钮保持禁用。已取消临时输入。证据：1440（`.local/m55-proof-layout/browser/composer-end-text-1440.jpg`）、390（`.local/m55-proof-layout/browser/composer-end-text-390.jpg`）。 |
| 既有截图和修订 | 只读打开上班已有记录，原备注和图片仍在同一框中，缩略图右上红 X；点击图片真实打开受保护原图预览。修改原因为空时保存禁用。证据：1440（`.local/m55-proof-layout/browser/composer-start-existing-1440.jpg`）、390（`.local/m55-proof-layout/browser/composer-start-existing-390.jpg`）。 |
| 窄屏 | 空态弹窗约 343×268，含既有图和修改原因的弹窗内容高 598，内容宽/滚动宽均 341；按钮完整可达，没有横向溢出、裁切或重叠。 |

本次最终凭证范围没有未解决的 P0/P1/P2。未上传、粘贴图片、删除、保存或改动既有备注；图片粘贴、拖入、首图删除后的映射由实施者自动化测试覆盖，本段不声称已做真实写入流程验收。只读弹窗已取消，视口已恢复。

---

# 凭证弹窗与工作区反馈复验（中间版，已被替代）

日期：2026-12-06。以下为已检查的中间版记录。用户最新要求已用“统一文字＋截图输入框”取代大主图画布方案；本节不能作为最新版凭证弹窗的通过结论。业务缩略图红 X 和工作区高度检查仍可复用，下方保留之前的全页验收记录。

历史状态：中间画布方案已被替代，不再作为最终通过或阻断依据。新统一文字＋截图框已完成实现与验收，见上方“最终一体凭证输入框复验”，最新来源：proof-composer-target.png（`.local/m55-proof-layout/reference/proof-composer-target.png`）。

## 本轮来源与环境

- 用户原图保存在 .local/m55-proof-layout/reference（`.local/m55-proof-layout/reference`）：`remove-shortcuts.png`、`proof-layout.png`、`business-composer-image.png`、`workspace-target.png` 等。手绘黑框仅作为布局示意，不当作边框颜色要求。
- 官方 CUA / Chrome 独立验收页，沿用已登录小禾会话；浏览器库存未提供可用 IAB。CSS 视口 1440×900、1920×1080、390×844，100% 缩放。原图与实际图在同一次工具输入中并列展示对照。
- 字体、紫色主题、业务标签与说明沿用现有实现；图片使用已有记录。截图原始 JPEG 位于 .local/m55-proof-layout/browser（`.local/m55-proof-layout/browser`），有滚动条时实际截图尺寸略小于 CSS 视口，尺寸判断以 DOM 几何为准。

## 本轮结果与证据

| 检查 | 结果与证据 |
| --- | --- |
| 上下班凭证大主图、底部补图和备注 | 两种空态结构一致，桌面弹窗宽 600，主图画布约 554×320；两处 Ctrl+V/⌘V 徽章已移除。保留主图必填与补图限制文案。对照：调整前（`.local/m55-proof-layout/browser/proof-before-1440.jpg`）、上班调整后（`.local/m55-proof-layout/browser/proof-start-empty-1440.jpg`）、下班调整后（`.local/m55-proof-layout/browser/proof-end-empty-1440.jpg`）。 |
| 已有主图及补充图 | 原图完整 `contain` 显示，提示处于画布独立底行，不覆盖图像；主图与补图右上均为红 X。“查看大图”实际打开原图预览。证据：已有凭证桌面（`.local/m55-proof-layout/browser/proof-existing-1440.jpg`）。本次既有主图为 8×8 合成图，未额外上传宽截图；宽图边界不冒充浏览器实测。 |
| 业务截图 | 编辑已有退款记录只读观察：截图计数行消失，原“移除”文字改为右上 26×26 红 X，保留可访问名称；备注与图片均未改。证据：已有业务图片（`.local/m55-proof-layout/browser/business-existing-image-1440.jpg`）。 |
| 工作区填充剩余高度 | 1440×900 时工作区高约 652、底边 884；1920×1080 时高约 817、底边 1049，业务表单留在底部，群聊输入区随容器到底部。证据：工作区调整前（`.local/m55-proof-layout/browser/work-before-1440.jpg`）、1440 调整后（`.local/m55-proof-layout/browser/work-after-1440.jpg`）、1920 业务（`.local/m55-proof-layout/browser/work-after-1920.jpg`）、1920 群聊（`.local/m55-proof-layout/browser/work-chat-1920.jpg`）。 |
| 390 窄屏 | 上下结构可用，无页面横向溢出；业务底部表单可滚动到达。下班空态完整适配；含已有图、修改原因和历史的长弹窗内部滚动，取消/保存按钮可达，弹窗内容宽度未溢出。证据：空态（`.local/m55-proof-layout/browser/proof-end-empty-390.jpg`）、已有图顶部（`.local/m55-proof-layout/browser/proof-existing-390-top.jpg`）、已有图底部（`.local/m55-proof-layout/browser/proof-existing-390-bottom.jpg`）、业务底部（`.local/m55-proof-layout/browser/work-business-390.jpg`）。 |

未发现本轮仍待处理的 P0/P1/P2 视觉问题。最后读取浏览器错误日志为空。窄屏群聊确认 DOM 无横向溢出；全页截图因浏览器截图超时未保存，未将其计为完整视觉实测。记录数量较少，未制造大量记录来验证长列表滚动。

本轮没有粘贴、上传、移除图片、保存记录、发送消息、打卡或修改用户数据；图片移除与粘贴行为由实施者的 DOM 测试另行覆盖。所有只读编辑弹窗已取消，视口已恢复，现有服务及用户原标签页保持不变。

---

# PayDesk 登录与员工端视觉验收

日期：2026-12-06。范围：登录四类页面、员工七页及可达关键弹层；这是本轮视觉与只读交互验收，不代表全部业务写入流程重新回归。

final result: passed

## 发现与修复记录

| 级别 | 差异与影响 | 修复及复验 |
| --- | --- | --- |
| P2，已修复 | 首页原主标题 24/600、辅助文字偏小，近期排班标题缺少原稿的淡紫图标底座，阅读层级不清。 | 恢复标题 30/700，卡片 20/700，正文 16、辅助 14、指标 36；恢复图标底座与原始 SVG 尺寸。之前：before-1440（`.local/m55-home-figma/browser/before-1440.png`）；之后：home-empty-1440（`.local/m55-all-figma/browser/home-empty-1440.png`）。与首页空态原稿同一工具输入对照；计算样式与图标尺寸复验通过。 |
| P2，已修复 | 调班“发起调班申请”“下一步：确认退班”等主要按钮仍是深藏青色，与原稿紫色主操作不一致。 | 员工调班主要操作使用 `pd-primary`；取消、危险操作保留原语义样式。相同 1440×900 表单状态：修复前（`.local/m55-all-figma/browser/schedules-form-primary-before-1440.png`）、修复后（`.local/m55-all-figma/browser/schedules-form-primary-after-1440.png`）。同一次输入显示前后图并复核；背景 `rgb(124, 46, 230)`、白字。换班表单也已与 Figma 原稿同次输入复验。 |

没有尚待处理的 P0/P1/P2 视觉问题。静态检查另发现的长原因确认层风险已加入最大高度、内部滚动与任意长串换行；浏览器使用 440 字中文原因检查 390×844 确认层，取消及确认按钮可达，未实际执行退班。

## 来源、环境与证据

- 登录来源：Figma `nizxMDUXxX65w8QrViyush`，原图与 React 上下文位于 .local/m55-all-figma/auth（`.local/m55-all-figma/auth`）。
- 员工来源：Figma `sv3H6YRLDMVkv5imeWRgVY`，首页 `314:2068`、工作台 `274:3402`，其余最终节点原图与 React 上下文位于 .local/m55-all-figma/employee（`.local/m55-all-figma/employee`）；有班首页原图 .local/m55-home-figma/figma-home-1440.png（`.local/m55-home-figma/figma-home-1440.png`）。
- 实际页面：`http://localhost:5173/`（独立合成账号验收公开入口）与 `http://127.0.0.1:5173/employee`（既有小禾会话）。现有服务未停用、未重启，未改数据库或凭据，未发送聊天、上传材料或提交排班操作。
- 工具：官方 CUA / Chrome；本轮未提供可用 IAB，使用可用 Chrome。桌面 100% 缩放，读取的 `devicePixelRatio=1`。所有主要页面将原图与实际截图在同一次工具输入中展示后判断。
- CSS 视口：登录展示 1440×1428，其余登录 1440×1000；员工主对照 1440×900；首页补充 1728×1100、1920×1080；窄屏 390×844。
- 原图像素：登录、员工与上述主对照尺寸相同；凭证弹窗原图是 548×441 的独立组件。实际工具截图通常等于 CSS 视口；有滚动条的抢班、工作台截图返回 1425×891，待审核窄屏返回 375×812，首页窄屏全页为 375×1498。此类截图按完整视图比例对照，精确尺寸以 DOM CSS 几何确认；没有进行图像缩放或拼接，也不据此声称逐像素一致。截图保留工具原始字节（JPEG 编码，文件沿用 `.png` 命名）。
- 全景之外，凭证独立组件原图、调班/退班/菜单实际弹层用于局部对照；表单与图标另读取计算字号、控件尺寸、自然尺寸，避免只看缩略全景。

## 页面与状态覆盖

下表原图均位于 `.local/m55-all-figma/`，实际截图均位于 `.local/m55-all-figma/browser/`。

| 页面类别 | 来源原图 | 实际截图 | 实测状态及结论 |
| --- | --- | --- | --- |
| 展示页 | `auth/landing.png` | `auth-landing-1440.png` | 标题、三幅原始插画、按钮与页尾；主几何一致。 |
| 登录 | `auth/login.png` | `auth-login-1440.png` | 表单宽 480，输入高 48，标题 40/700；真实合成账号登录可达。 |
| 注册及回执类别 | `auth/register.png` | `auth-register-1440.png`、`auth-register-390.png` | 注册页与 390 宽表单已测，无横向溢出；未提交注册，成功回执未实际进入。 |
| 账号状态 | `auth/{pending,rejected,disabled}.png` | `auth-{pending,rejected,disabled}-1440.png`、`auth-pending-390.png` | 三个既有合成账号分别登录；状态、退出、创建时间窄屏换行正常。 |
| 首页 | `employee/home-empty-figma.png` | `home-empty-1440.png`、`home-week-popover-1440.png`、`home-1728.png`、`home-1920.png`、`home-390.png` | 今日无班、真实下一班；日改为“日”；周显示 11月30日—12月6日，统计 12h/2班；日期列表可打开。大屏及窄屏无页面横向溢出。 |
| 当班工作台 | `employee/work-figma.png`、`employee/proof-figma.png` | `work-1440.png`、`work-proof-1440.png` | 从本人记录打开 12月5日既有晚班，查看两店已打卡状态、业务输入、上班凭证修订弹窗；取消退出。 |
| 排班与调班 | `employee/schedules-figma.png`、`schedules-{history,swap,withdraw}-figma.png` | `schedules-1440.png`、`schedules-history-1440.png`、`schedules-swap-form-1440.png`、`schedules-withdraw-1440.png`、`schedules-withdraw-long-390-top.png` | 本周/下周切换、本人/同事班次、调班表单、退班二次确认、变更记录。历史浮层 466×612，内容内部滚动；长原因确认层窄屏可操作。所有测试草稿均取消。 |
| 抢班中心 | `employee/grab-figma.png`、`employee/grab-menu-figma.png` | `grab-1440.png`、`grab-menu-1440.png` | 三轮剩余/限额、密集时间轴、四项班次菜单、选班后门店余位；没有提交抢班。 |
| 分店群聊 | `employee/chat-figma.png` | `chat-1440.png`、`chat-390.png` | 总群与云杉店切换、真实历史文字/图片、输入框与发送禁用状态；窄屏会话条及正文正常。没有发送消息。 |
| 我的工资 | `employee/wages-figma.png`、`employee/wages-month-figma.png` | `wages-1440.png`、`wages-month-1440.png` | 真实已公布工资、月度表格、右对齐月份菜单及选择；金额不改成示例数据。 |
| 个人账号 | `employee/account-figma.png` | `account-1440.png` | 账号资料与改密表单；三个字段实际 486×42，标签 16/500。未输入或修改密码。 |

## 五项保真检查

| 项目 | 结论 |
| --- | --- |
| 字体与层级 | 计算字体为 `Noto Sans SC, PingFang SC, Microsoft YaHei, sans-serif`；`document.fonts.status=loaded`，中文字串的 Noto 字体检查通过。员工标题 30/700、卡片 20/700，正文及辅助层级清楚；桌面按钮无截断。Windows 浏览器栅格化与 Figma 输出有细微抗锯齿差异。 |
| 间距与布局 | 深紫侧栏、浅灰页面、白卡、双栏/表格结构保留。账号输入与历史弹层尺寸实测匹配。密集排班允许内部横滚；390 宽首页近期日期内部横滑、统计控件换行，群聊及注册无页面水平溢出。 |
| 色彩与状态 | 紫色主要操作、淡紫选中、淡绿本人/已公布、危险退班红色、提示浅橙可辨识；调班主按钮色差已修复。 |
| 图片与图标 | 展示页使用原始插画；首页静态 SVG 加载完整，导航 18px、calendar/repeat/timer 20px、chevron 14/15px。既有凭证/群聊单色图片来自合成业务记录，不是替换设计插画。原资源哈希记录另见 `.local/m55-home-figma/asset-audit.json`。 |
| 文案与数据 | “日”标签与中文周区间符合请求；密码至少 8 位是用户授权差异。姓名、班次、门店、工资、历史记录和轮次时间来自真实接口；未为模拟设计而写入假业务数据。 |

## 接受差异与未覆盖项目

- 用户图二约为 Figma 1440 画板的 1.2 倍导出。此次按要求有意提高员工正文/辅助字号，并以实际 CSS 视口验收，不将整页强制缩放 1.2 倍。
- 当前小禾今日无班，采用对应浅紫空态稿；有班首页的深紫进度卡未在本轮真实浏览器状态触发。工作台用已有历史班次复核结构。工资条数、提醒数量、四班次密集抢班以及多计划选择与静态示例不同，为预期业务差异。
- 注册回执需要真实成功注册状态，本轮未制造注册；原图/代码存在但该状态没有浏览器截图。
- 周区间普通跨月显示已验证；CUA 对原生 `input[type=date]` 的填值不能稳定生效，后续键盘操作出现非预期导航，未把跨年日期声称为浏览器通过。此项自动化测试由主实施流程验证。失真抢班截图已弃用并覆盖为有效截图。
- 转班/换班最终确认、业务记录编辑详情、发送 Enter/中文输入法组合键、提交和上传结果未在本轮重复写入验证；本报告只确认已列出的视觉及只读交互范围。
- 控制台：员工最终读取无 error/warn；登录页只有 Zotero 扩展连接错误，来源为 `chrome-extension://...`，没有发现应用自身错误。

## 交付检查

- [x] 登录四类与员工七页可达主页面对照，相关菜单/弹层抽检。
- [x] 两项 P2 差异修复后重拍并复验，暂无待处理 P0/P1/P2。
- [x] 宽屏及窄屏抽检；保留真实业务内容并标明未实测状态。
- [x] 恢复浏览器视口；自有员工验收标签保留 handoff；合成登录会话退出。用户服务及原员工会话未退出。

final result: passed
