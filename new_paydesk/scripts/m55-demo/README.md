# M5.5 截图用合成环境

本目录仅生成独立、虚构的界面设计样例，不是生产迁移脚本或新增业务功能。没有读取真实旧 JSON、既有 M5 验收数据库或用户业务数据库。

2026-12-04 续拍样例已生成到 `.local/m55-handoff/demo-20261204T112241Z/`；`demo-location.txt` 指向该成功目录。旧样例 `demo-20261204T070809Z/` 保留原样；因续跑时已过旧抢班计划的最后开放时段，本轮使用现有脚本新建当天合成数据。

本轮于北京时间 19:28 隐藏启动四个本机服务，四个入口均返回 HTTP 200。主库 `/api/v1/setup/status` 返回 `initialized=true`，独立空库返回 `initialized=false`，初始化表单未提交。截图由独立浏览器 Agent 执行；完成数量以 `.local/m55-handoff/screenshots.json` 为准，不由环境启动成功推断截图完成。未重跑 M4/M5 业务验收。

本轮截图完成后，已按总控指令关闭全部四个服务。收尾逐一核对 PID 与 Windows 精确创建时间，清理本轮 12 个父子进程；四个端口均无监听，残余自有进程为 0。此前初始化前端修复时的 3 个旧进程也已清理，两次启动命令会话均正常退出。证据为当前样例目录 `runtime/cleanup-evidence.json`；最终 HTML 的离线浏览验收在 PayDesk 服务关闭后进行。

## 生成与边界

在项目根运行：

```powershell
& backend/.venv/Scripts/python.exe scripts/m55-demo/seed.py
```

每次使用新的 UTC 时间目录，目录已存在则拒绝；不会覆盖已有数据。脚本复用现有 M2/M3/M4 服务 fixture，再通过现有服务生成少量 M5 数据。仅在 fixture 进程内调整 M3 时间到当天晨班以准备材料，结束后恢复；正式服务不会使用模拟时钟。

样例包含虚构店长、已通过/待审核/停用员工，门店、当天晨班和未来排班、抢班计划、待处理转班、群聊、核对/计薪快照/已公布工资、日流水、其他收支、月抽成及手工历史样例。凭证是测试用纯色小图，不是真实业务凭证。手工历史的完成/公布/付款仍为未知。

`fixture-summary.json` 不含密码，可供资料核对。`credentials.json` 含仅供本机登录的随机密码，不得嵌入 HTML、截图、Figma 或提交；代码本身没有固定凭据。未完成的生成目录不用于截图，以 `demo-location.txt` 为准。

## 后续恢复截图

先确认 8000、8001、5173、5174 无其他任务使用。不要停止不属于本任务的进程。

主后端应通过本地终端用 `backend/.venv/Scripts/python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000 --workers 1 --no-proxy-headers` 单 worker 启动，并显式把 `PAYDESK_ENV=dev`、`PAYDESK_DATA_DIR`、`PAYDESK_DB_PATH` 指向成功样例目录的 `data` 和 `data/paydesk.sqlite3`。不要继承其他任务的 `PAYDESK_OFFSITE_DIR`、`PAYDESK_SETUP_TOKEN` 或 `BACKUP_INTERNAL_TOKEN`。主前端在 `frontend/` 使用既有 `npm.cmd run dev -- --host 127.0.0.1 --port 5173`。本轮隐藏启动直接调用同一 npm dev 入口对应的 `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5173 --strictPort`，并显式设置 `VITE_BASE_PATH=/`。

初始化页另用全新的空 `setup-data/` 目录和 8001 后端，前端在项目根运行 `node scripts/m55-demo/start-setup-frontend.mjs`，代理到 8001、监听 5174。只拍初始化表单，不提交初始化；不会修改前端源码和原 Vite 配置。本轮已经验证该入口成功启动；主页面为 `http://127.0.0.1:5173`，初始化表单为 `http://127.0.0.1:5174/setup`。

该入口会先把进程工作目录切换到 `frontend/`，以便 Tailwind 从现有配置解析颜色与内容路径。本轮首次浏览器检查发现根目录启动导致 `border-border` 样式编译错误，已仅修正该演示入口并重启自身初始化前端；`/src/index.css` 返回 200 且无错误覆盖层。重启前后的 PID 和日志分别保留在 `runtime/`。

背景服务必须以隐藏窗口启动，并记录真实启动 PID、端口和输出日志；收到总控收尾指令后，只停止本轮进程。

本轮记录位于成功样例目录的 `runtime/`：`services.json` 保存启动器 PID、启动时间及日志路径；`process-tree.json` 保存实际父子进程、精确创建时间及回环监听；`health-check.json` 保存健康与初始化状态结果；各服务的 `*.stdout.log`、`*.stderr.log` 保存输出。本机 CIM 查询不可用，进程树使用 Windows Toolhelp API 只读取得。收尾前核对 PID 与创建时间，防止误停后来复用该 PID 的其他进程；关闭后追加收尾结果。

此前浏览器连接中断、未启动服务及新截图 0 张属于上次中断记录；不再作为本轮服务状态。

登录账户按角色读取本地凭据文件的 `manager`、`employee`、`pending`；待审核账户用于 `/account-status`。日期相关页面优先筛选 `fixture-summary.json` 的 `date/month`。若跨天续跑，或当日抢班开放时段已结束，需要重新生成当天虚构数据或如实说明旧日期/结束状态，不能把旧图标成最新截图。

当前生成器准备的是当天晨班已打卡记录和材料，不保证截图时处于可点击上班时段；只有已公布首张工资单，没有工资过期/补差状态；没有备份任务或恢复预检卡片。页面空态据实记录，未出现的卡片不能标成已截图。异地目录不配置，不显示已接通异地。
