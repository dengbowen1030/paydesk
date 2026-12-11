# M5 R1 浏览器准备记录

日期：2026-12-03。此记录不是 M5 浏览器验收通过证据。

## 当前实测入口

- 已阅读浏览器和 Windows Computer Use 文档、M5浏览器任务卡、M4验收任务及最终报告。
- CUA 原生应用 inventory 可用，当前 browsers=[]，Chrome 被列为未运行。
- cua.getBrowser({id:"chrome"}) 返回 Browser is not available: chrome。
- cua.createBrowserTab("iab", "about:blank", {visible:false}) 返回 Browser is not available: iab。
- 按已观察的 Chrome 应用ID启动时，工具返回 Computer Use app approval timed out；未确认Chrome启动成功。
- 没有项目服务启动、账号登录、业务数据操作或业务代码修改。未要求用户接管，不重复空跑。
- 当前无法确认浏览器 DOM、设置真实视口或截图功能。1440×900 / 390×844 全部 NOT_RUN；不能沿用M4截图或尺寸冒充M5实测。

## R5 可复用步骤

1. 总控提供独立PAYDESK数据目录、实际本地服务地址和测试账号；确认当前可连接浏览器后读取其API文档。
2. 每个目标标签实际设定1440×900与390×844，并记录实际innerWidth/innerHeight和scrollWidth；不以截图缩放代替视口。
3. 桌面通过可见UI完成导入预检/映射/确认、历史日历/排班/工资/利润联查、重复导入、其他收支与月度抽成、新账接续、七模块修订、备份下载/诊断及设计允许的恢复流程。
4. 手机覆盖五页布局、筛选与主要编辑/确认流程、缺失和未知状态、错误反馈；检查主要按钮44px与无横向溢出。无需在手机重复桌面整套账本写入。
5. 员工角色不能进入经营、导入和运维页面；不重跑未受影响的M4完整链。
6. 保存真实步骤、截图、尺寸、下载文件及限制。对账0分差与并发上传备份一致性采用独立验证员证据，不冒称由UI复现。
7. 只关闭自建标签和服务；保留用户其他应用。不复制旧工具事实字段。

## 一次有界替代能力检查

- 当前ALL_TOOLS未找到Browser应用js、Playwright/Puppeteer/Chromium或其他真实浏览器控制入口。Remote Desktop Commander仅终端/文件工具，不提供真实浏览器UI操作；Node JS工具不是已连接浏览器。
- frontend/node_modules下playwright、playwright-core、@playwright/test、puppeteer、puppeteer-core均不存在。
- 既有M4报告记录的是Chrome extension（browser ID 1）经CUA实际操作，未发现可直接复用的独立headless验收运行时。
- 没有安装浏览器、绕过app审批或通过终端另启自动化规避当前工具限制。无演示站点和业务流程启动。
- 当前结论：没有已证实可用的替代入口。R5前需可连接的Chrome窗口；当前连接失败与M4曾通过并不矛盾。
