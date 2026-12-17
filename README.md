# PayDesk · 租号店管家

多门店租号团队的桌面 Web 工作台。员工交班时留下流水和凭证，店长逐笔核对，老板按员工、班次和门店查清每一笔工资。

[一键启动](#一键启动)　·　[环境与依赖](#环境与依赖)　·　[工资怎么算](#工资怎么算)　·　[开发指南](new_paydesk/README.md)　·　[文档索引](new_paydesk/docs/README.md)

## 一键启动

先装好 **Git、Python 3.12 和 Node.js 24（含 npm）**。首次安装依赖需要联网。克隆私有仓库时，请使用有访问权限的 GitHub 账号。

```sh
git clone https://github.com/dengbowen1030/paydesk.git
cd paydesk
```

| 系统 | 在仓库根目录启动 |
| --- | --- |
| **Windows** | 双击 **`start.cmd`**，或在 PowerShell 运行 `.\start.cmd` |
| **macOS / Linux** | 在终端运行 `sh start.sh`。Python 需包含 `venv` 和 `pip` |

1. **等安装完成**。脚本会创建独立 Python 环境、安装依赖、构建页面并初始化 SQLite。
2. **在启动窗口创建首位店长**。输入姓名（2～20 个字符，中间不含空格）和两遍密码（8～128 个字符）。输密码时屏幕不显示字符。
3. **在浏览器登录**。用刚创建的姓名和密码登录 [本机 PayDesk](http://127.0.0.1:8765/login)。窗口保持打开，按 `Ctrl+C` 停止。下次运行同一脚本即可。

> [!TIP]
> 首次登录看到空白周表是正常的。先到「门店与班次」建店，再到「人员管理」审核员工，配置「计算公式」后安排班次。每份克隆使用自己的本地数据，没有预设账号。

## 环境与依赖

| 组件 | Windows 实测版本 | 如何准备 |
| --- | --- | --- |
| Git | 2.51.2.windows.1 | 克隆和更新代码时使用 |
| Python | 3.12.10 | 推荐 3.12，含 `venv` 和 `pip`。SQLite 3.49.1 随本次测试的 Python 提供 |
| Node.js · npm | 24.19.0 · 11.17.0 | 推荐 Node.js 24，启动器也支持 22 系列 |
| FastAPI · Uvicorn · Pydantic | 0.165.0 · 0.55.0 · 2.14.4 | 启动器按 [requirements.txt](new_paydesk/backend/requirements.txt) 安装 |
| React · TypeScript · Vite | 18.3.1 · 5.9.3 · 6.4.6 | 启动器按 [package-lock.json](new_paydesk/frontend/package-lock.json) 执行 `npm ci` |

无需单独安装数据库。更多版本、端口参数、缓存和备份说明见[本地运行指南](new_paydesk/docs/本地运行指南.md)。

## 工资怎么算

![PayDesk 工资核算页面，示例员工四个班次的分项金额、提成、投流和周工资](doc/paydesk-payroll.png)

上图用演示数据展示了一周的四个班次。第一班计提业绩为 **444.00 元**，按 70% 提成得到 310.80 元，扣除 20.00 元投流费后，这班应得 **290.80 元**。四班提成合计 797.00 元，扣除 102.00 元投流费，周工资为 **695.00 元**。

| 谁在操作 | 在哪里看 | 可以做什么 |
| --- | --- | --- |
| 员工 | 当班工作台 | 逐店打卡、提交凭证。下班后仍可回到原班补录，或修订符合条件的记录。 |
| 店长 | 店长核对 → 分类业务 | 退回、编辑或通过业务，也可新建漏单。换号调薪整笔核对，双方金额同步变动。 |
| 老板 | 工资核算 → 班次明细 | 逐班查看上下班差额、退款、转账、佣金、存款、成本、售后和投流。展开班次可继续核对各店公式。 |

已核对且无发生额显示 `0.00`，待核对或无法确定的金额显示 `—`。换号调薪归入月度工资调整，周工资里不会重复计算。[了解计薪规则](new_paydesk/docs/10-项目导读与业务全景.md)

<details>
<summary>查看工作台首页</summary>

![门店排班、当班交接、流水核对和工资核算](doc/paydesk-home.jpg)

</details>

## 更新与维护

先按 `Ctrl+C` 停服，备份整个 `new_paydesk/.local/launcher/data/`，再在仓库根目录运行 `git pull --ff-only`，重新启动即可。依赖清单或前端源码变化时，启动器会按需重新安装或构建。

> [!IMPORTANT]
> 一键启动只监听本机。请勿提交账库、业务截图、备份或企业微信密钥。当前处于本地验收阶段，正式发薪和公网部署前请完成[上线验收](new_paydesk/docs/09-质量验收与上线路线图.md)。

**接手项目**　[开发与测试](new_paydesk/README.md) · [接口清单](new_paydesk/docs/04-全站每页接口数据清单.md) · [数据库迁移](new_paydesk/backend/migrations/README.md) · [企业微信](new_paydesk/docs/08-企业微信群通知.md) · [验收计划](new_paydesk/docs/M6-质量验收/00-四阶段验收计划.md)

当前应用在 `new_paydesk/`，交付材料在 `doc/`。`本地工资计算器/` 保留旧版计算逻辑供迁移核对，一键启动不会调用它。
