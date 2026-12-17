# PayDesk · 租号店管家在线版

供多门店团队使用的桌面应用。员工查看排班、逐店打卡、提交凭证和分类业务，店长安排班次、核对流水、核算及公布工资，并查看经营报表。

**首次接手请先读[项目导读与业务全景](docs/10-项目导读与业务全景.md)。** 里面按一次交接和月结解释角色、权限、业务归属、计算示例和下一步任务。

## 一键启动

先安装 **Python 3.12（含 pip、venv）和 Node.js 24（含 npm）**。Windows 双击本目录的 **`start.cmd`** 或运行 `.\start.cmd`，macOS 和 Linux 运行 `sh start.sh`。完整仓库的根目录也有同名入口，任选一处即可。

首次启动需联网安装依赖。按启动窗口提示创建店长，再前往 [本机登录页](http://127.0.0.1:8765/login)。按 `Ctrl+C` 关停。下次运行时会沿用 `.local/launcher/data/` 中的数据。

[实测环境与依赖版本](docs/本地运行指南.md#环境版本)　·　[端口与启动参数](docs/本地运行指南.md#第一次运行)　·　[备份与更新](docs/本地运行指南.md#数据与更新)　·　[启动排查](docs/本地运行指南.md#排查启动问题)

## 当前功能

**2026-12-17 · 本地验收阶段 · 数据库 0016**　正式使用前还需跨店对账、并发测试和恢复演练。见[文档索引](docs/README.md)与[验收及上线路线图](docs/09-质量验收与上线路线图.md)。

| 本轮更新 | 操作和结果 |
| --- | --- |
| [企业微信](docs/08-企业微信群通知.md) | 店长在 `/employer/wecom` 按业务管理机器人，在 `/employer/wecom-records` 查看失败、筛选历史和重试。 |
| 员工工作台 `/employee/work` | 下班后可回到原班，补交退款、转账、顾客用存款、存款、成本或换号调薪。点击卡片可修订符合条件的原记录，保留凭证和历史。 |
| 换号调薪 | 从业务下拉菜单直接选同事，填金额和增减方向，附图发送。店长整笔核对后，两人工资等额反向变化。无需订单号或对方排班。 |
| 店长核对 `/employer/reviews` | 在分类业务中编辑、补录或退回，支持售后和换号调薪。店长代录须说明原因，保存后仍须核对。上下班凭证支持多笔自定义额外金额。 |
| 工资核算 `/employer/payroll` | 按员工、班次查看已核对的业务金额、提成和投流，展开班次查看各店计算依据。 |

## 手动开发模式

需要修改代码和热更新时再使用本节。开发模式分别启动两个服务，使用 `.local/dev/data/`，与一键启动的账号和数据相互独立。

以下命令适用于 Windows PowerShell，起点是包含 `backend`、`frontend` 和 `scripts` 的 `new_paydesk` 目录。若从完整 GitHub 仓库开始，先运行 `Set-Location new_paydesk`。请使用两个新终端，以免继承正在使用的账库或通知配置。

### 1. 准备开发环境

本项目使用 Python 3.12、Node.js 和 npm。首次安装或依赖发生变化时执行。若虚拟环境已存在，跳过第一行。

```powershell
py -3.12 -m venv backend/.venv
& .\backend\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
npm.cmd --prefix frontend ci
```

### 2. 选择独立数据目录

在后端终端执行。这里使用专用开发目录，保留上次本地开发数据。要从空库开始，改用新的目录名。请勿把路径指向真实账库。

```powershell
$env:PAYDESK_ENV = 'dev'
$env:PAYDESK_DATA_DIR = Join-Path $PWD '.local/dev/data'
$env:PAYDESK_DB_PATH = Join-Path $env:PAYDESK_DATA_DIR 'paydesk.sqlite3'
Remove-Item Env:PAYDESK_WECOM_WEBHOOK_URL, Env:PAYDESK_OFFSITE_DIR, Env:BACKUP_INTERNAL_TOKEN -ErrorAction SilentlyContinue
```

这些环境变量只对当前终端及其子进程生效。每次打开新终端启动后端前，重新选择相同的数据目录。

### 3. 空用户库预建首位店长

只对尚无用户的库执行一次。在交互终端输入姓名和 8～128 位密码。已有账号时直接登录，网页没有初始化页面。

```powershell
& .\backend\.venv\Scripts\python.exe scripts/create_first_manager.py
```

### 4. 分别启动前后端

在上面的后端终端运行 FastAPI。启动时自动执行未应用的数据库迁移。写事务、备份和通知任务依赖单进程协调，保持一个 worker。

```powershell
& .\backend\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000 --workers 1 --no-proxy-headers
```

在第二个终端的 `new_paydesk` 目录运行前端。

```powershell
npm.cmd --prefix frontend run dev -- --host 127.0.0.1
```

打开 [本地首页](http://127.0.0.1:5173/) 或 [登录页](http://127.0.0.1:5173/login)。开发服务器将 `/api` 请求代理到端口 8000。可用 [健康检查](http://127.0.0.1:8000/api/v1/health) 确认服务存活，用 [接口文档](http://127.0.0.1:8000/api/v1/docs) 查看当前服务契约。健康检查不验证业务正确性。

## 测试、构建与接口类型

在已隔离的开发环境中按需运行。独立完成一次 M6 验收还需验证跨店打卡、抢班、计薪、备份恢复和权限隔离，见[验收清单](docs/09-质量验收与上线路线图.md)。

```powershell
& .\backend\.venv\Scripts\python.exe -m pytest backend/tests
npm.cmd --prefix frontend test -- --maxWorkers=4
npm.cmd --prefix frontend run build
```

只有在**有意更新接口契约**时才运行下列命令。它们会重写 `backend/openapi/m55.json` 和 `frontend/src/api/schema.d.ts`。提交前检查生成差异，保留冻结的历史快照。

```powershell
& .\backend\.venv\Scripts\python.exe scripts/export_openapi.py
npm.cmd --prefix frontend run gen:api
```

## 配置与数据边界

| 环境变量 | 用途 |
| --- | --- |
| `PAYDESK_ENV` | 本地用 `dev`。`prod` 强制 Secure Cookie，开放真实账号前必须完成 HTTPS 验收。 |
| `PAYDESK_DATA_DIR` / `PAYDESK_DB_PATH` | 数据目录及可单独指定的数据库路径。显式数据库路径优先，凭证和导入原件位于数据库同级目录。 |
| `PAYDESK_SETUP_TOKEN` | 生产环境预建首位店长时的初始化保护。 |
| `BACKUP_INTERNAL_TOKEN` | 运行中服务与本地备份调度脚本共用的令牌。 |
| `PAYDESK_OFFSITE_DIR` | 异地备份目标。未配置时取消设置，不要传空路径。 |
| `PAYDESK_WECOM_WEBHOOK_URL` / `PAYDESK_WECOM_DAILY_SUMMARY_TIME` | 兼容原环境机器人，默认只开退款和日报。管理端显式路由优先。测试必须使用独立空库，不复制 `.wecom-keys`，并移除真实环境变量。 |
| `VITE_BASE_PATH` | 前端部署挂载前缀，默认 `/`。 |

部署前阅读[店长端升级与验收](docs/boss-v1-acceptance.md)、[迁移说明](backend/migrations/README.md)和[企业微信群通知](docs/08-企业微信群通知.md)。不要将真实账库、截图、备份、口令、密钥、旧账原件、测试产物及开发服务器暴露到公网。
