# PayDesk（租号店管家在线版）

> 2026-12-06：已获准实施登录四类页面、员工七页及必要后端。当前规则与进度见 [M5.5 登录员工重构](docs/07-M55-登录员工重构.md)，其明确替代下文历史阶段中关于最近4人权限、公开排班、前台初始化及视觉的旧约定。正式部署仍属M6。

面向自营多门店的在线排班、抢班、当班核对、工资核算与经营管理系统。

## 事实来源与当前阶段

按顺序阅读 `docs/01-PRD产品需求文档.md`、`docs/02-系统设计方案与实施方法.md`、`docs/03-项目交接与续跑总控手册.md`。M5.5 本轮增量业务、实现及验收以 `docs/07-M55-登录员工重构.md` 为准；历史任务卡仅保存过程。

- M1～M4 已完成。M4 业务验收基线为 `m4-verified` → `bffa0c7`；后续文档提交领先标签正常。
- M5五轮已于2026-12-04完成，本地验收标签`m5-verified`。经营、历史迁移/补录、备份恢复已交付；真实733/67/16零分差、M5专项87项及真实1440×900/390×844通过。报告见`.orchestration/reviews/M5-R5-acceptance.md`；未部署或推送远程。
- M5.5 本轮登录四类页面、员工七页及必要后端已按最终 Figma 完成，自动验证和主要浏览器流程通过，具体边界见 `docs/07-M55-登录员工重构.md`。旧 `docs/05-M5.5界面设计交接包.md` 与截图包保留为设计准备历史；M6 正式部署尚未开始。

## 团队与边界

全员 Codex。本机终端是标准入口；CLI 运行时故障沿用用户已授权的内置独立 Codex 子 Agent，不将故障写成已恢复、不反复空跑。

| 角色 | 范围 |
| --- | --- |
| 总控 | 需求、任务卡、差异审查、文档、验收协调与本地 commit/tag；不手写业务代码 |
| 后端、迁移、备份 | `backend/` 与明确约定的 `scripts/`；Python 只用 `backend/.venv/Scripts/python.exe` |
| 前端 | 仅 `frontend/`；保留 shadcn/ui、独立数据 Hook 与页面分离、精确金额及角色隔离 |
| 独立安全审查 | 标准 `codex exec -s read-only`；只审本轮直接相关问题，发现交实现者修复 |
| 独立验证与浏览器验收 | 必要测试和真实 1440×900 / 390×844 核心操作，保存实际证据 |

子 Agent 不自行提交；只由总控本地 commit/tag，不推送远程。保留用户改动、旧兼容资产、只读参考程序及真实 JSON 原件。基本功能闭环完成即收口，不重复未受影响的检查。

## 本地运行

后端单 worker，指定独立测试数据目录，避免使用真实账库。生产账号对外开放须完成 HTTPS，属于 M6。

```powershell
# 从项目根目录运行后端，按需要先配置独立 PAYDESK_DATA_DIR / PAYDESK_DB_PATH
backend/.venv/Scripts/python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000 --no-proxy-headers

# 前端目录
npm.cmd run dev -- --host 127.0.0.1 --port 5173

# 仅按实际改动选择必要测试；前端构建
npm.cmd run build
```

后端测试在 `backend/tests/api/`，旧兼容测试在 `backend/tests/legacy/`；契约快照位于 `backend/openapi/`，已冻结旧快照不覆盖。后台服务隐藏启动并记录自有 PID，结束只关闭自有服务。

## 配置

| 配置项 | 用途 |
| --- | --- |
| `PAYDESK_ENV` | `dev` / `prod`，生产强制 Secure Cookie |
| `PAYDESK_DATA_DIR` / `PAYDESK_DB_PATH` | 数据目录与数据库路径，验收使用独立目标 |
| `PAYDESK_SETUP_TOKEN` | 生产首次初始化保护 |
| `BACKUP_INTERNAL_TOKEN` | M5 服务内定时备份入口的本地令牌 |
| `VITE_BASE_PATH` | 前端挂载前缀，默认 `/` |

M5脚本与恢复约定见交接手册6.5；异地目录为`PAYDESK_OFFSITE_DIR`，当前实际目标及外部通知未配置。本地备份成功与异地状态分别报告，未配置不得显示异地成功。全站31路由索引见`docs/04-全站每页接口数据清单.md`。真实旧账、密码清单、运行数据库、图片、下载包和本机证据不提交Git。
