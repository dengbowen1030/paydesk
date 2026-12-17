# PayDesk 数据库迁移

[文档索引](../../docs/README.md) · [店长端升级与回退](../../docs/boss-v1-acceptance.md) · [迁移器](../app/core/migrate.py)

## 当前版本与顺序

本仓库的迁移序列截至 `0016`。FastAPI 启动时在接收请求前自动执行待应用的版本。使用单 worker，先在隔离副本演练，再按升级说明切换。请勿手工逐条运行 SQL 或改写已登记的迁移。

| 版本 | 主要变化 |
|---|---|
| [0001](0001_legacy_baseline.sql) | 建立旧系统的空库结构，不导入业务数据。 |
| [0002](0002_m1_roles_auth.sql) | 迁移账号与角色，补充计薪设置、审计和幂等记录。 |
| [0003](0003_m2_scheduling_grab_exchange.sql) | 增加排班、抢班与调班约束和查询索引。 |
| [0004](0004_m2_seat_claim_round.sql) | 记录座位首次被抢到的轮次。 |
| [0005](0005_m3_handoff_proofs_business_chat.sql) | 增加打卡、凭证、业务和群聊索引。 |
| [0006](0006_m4_reviews_formulas_payroll_adjustments_wages.sql) | 保存公式版本、逐店核算输入与快照、奖惩及事件。 |
| [0007](0007_m5_finance_legacy_backups.sql) | 支持历史导入、日账修订、备份作业和恢复预检。 |
| [0008](0008_m55_public_weeks_conversations.sql) | 新增周排班公开记录和群聊会话，迁移聊天文件与消息。 |
| [0009](0009_wecom_notifications.sql) | 新增企业微信通知发件箱和到期任务索引。 |
| [0010](0010_manager_workflows.sql) | 新增逐店核对明细、业务退回原因、排班通知与日账关联。 |
| [0011](0011_work_checkout.sql) | 在 `work_entries` 增加 `exited_at`。保留原上班记录，缺少下班证据时留空，不推测下班时间。 |
| [0012](0012_business_changes.sql) | 保存业务撤回原因、调薪方向与成对计薪记录。已撤回业务退出核对和核算，换号调薪按发起班业务日计入双方工资。 |
| [0013](0013_review_extras.sql) | 保存上班、下班各自可正可负的额外金额。旧记录留空，按零计算。 |
| [0014](0014_salary_peer.sql) | 在 `business_entry_changes.salary_peer_id` 保存换号调薪的对方员工 ID。旧调薪按原目标班次回填，保留原班次、撤回记录、版本和已入账工资。新调薪的 `target_shift_id` 沿用发起班次，对方无需排班。 |
| [0015](0015_review_extra_items.sql) | 在 `review_shop_amounts` 的 `start_extra_items_json` 和 `end_extra_items_json` 分别按顺序保存上、下班额外项目。每笔包含类型名 `name` 和带符号的金额 `amountCents`（分）。旧记录的项目列表默认为 `[]`，原有额外金额和合计保持不变。 |
| [0016](0016_wecom_routing.sql) | 增加企业微信机器人、分类路由与版本，扩展发送记录。保留原发件箱顺序、消息游标和事件标识。只保存凭据引用。 |

## 执行与恢复

`app.core.migrate.migrate(connection, migrations_dir=None, target_version=None)`
按数字版本执行，每个 SQL 文件和对应 `schema_migrations` 记录在同一个
`write_lock + BEGIN IMMEDIATE` 事务内提交。已执行版本重复调用跳过；校验和变化报错。
连接必须没有活动事务。调用方负责关闭连接。单个版本失败时回滚该版本，之前已成功提交的版本仍会保留。`target_version` 只限制向前执行的上限，不能降级。

**旧 portal 数据库**先停旧服务，确认没有尚未合并的 WAL 或 journal，使用 [离线迁移工具](../../scripts/migrate_portal_db.py) 校验源库、登记基线并迁移副本。目标目录必须尚不存在且与源目录分离。工具不会切换运行中的服务。在应用目录 `new_paydesk/` 使用以下命令查看参数。

```powershell
backend/.venv/Scripts/python.exe scripts/migrate_portal_db.py --help
```

**备份包恢复**应使用版本匹配的服务。当前 `0016` 服务还可在暂存副本中升级通过严格校验的 `0010` 至 `0015` 包。恢复时关闭通知绑定、停用管理机器人、取消历史待发消息，核实后重新配置。直升现有库则保留配置与投递进度，详见[升级与回退](../../docs/boss-v1-acceptance.md)。切换前必须保全原库及关联文件。

## M1 历史设计（0001、0002）

`0001_legacy_baseline.sql` 从旧 `server.initialize` 及 16 个具有建表逻辑的模块
抽取全部 60 张业务表、5 个显式索引和 `grab_seats.retired` 的 ALTER，其余两个
模块（backup、diagnostics）没有建表语句。SQL 保留原约束及隐式索引；不初始化
业务数据。测试逐表比较真实旧初始化结果的列、外键、索引和全部 sqlite_master
定义（仅忽略排版空白），共 115 个对象一致。旧初始化的运行期迁移标记与数据搬运
不属于 baseline DDL；已运行过的旧数据库不得直接当成空库套用 0001，后续离线
导入由上述离线迁移工具处理。

`0002_m1_roles_auth.sql` 的取舍：

- 先建 `users_m1`、复制数据、删除原表、再改名；不先重命名原 users，避免 SQLite
  把所有子表外键改指临时表。原主键不变，唯一索引随表重建，子表及其索引不动。
  迁移器在锁内、事务外暂关 FK enforcement，提交前运行 `foreign_key_check`，
  任何错误回滚并恢复原 FK 设置。
- `boss` 转为 `manager`。姓名调用迁移器注册的 `paydesk_normalize_name`，执行
  `NFKC + strip`，检查 2~20 字符和内部无任何空白；`username=name`，按归一后的
  原文唯一（不额外大小写折叠）。非法姓名或重名会回滚，须由操作者明确修正或加后缀，
  不自动猜测账号身份。SQL 必须通过迁移器执行，不能直接交给 sqlite CLI。
- 员工 `rate_bp` 从 `payroll_rates` 复制；店长为 NULL。用户/店铺 `version` 从 1 起。
  身份体系变更后清空旧 `sessions`，要求重新登录。
- 删除仅含 `user_id,email` 的 `account_profiles` 和 `record_admins`；保留
  `history_employee_accounts`、工资/排班/历史姓名快照及旧 `audit`。旧邮箱不迁入新认证。
- 新建单行 `payroll_settings`，把旧 `payroll_defaults` 已存在的四班投流费用复制过来；
  原表保留供后续模块迁移。旧系统没有全局提成，初始 `rate_bp=NULL`，缺失投流也为
  NULL，不推测 70% 或零费用。初始设置 `version=0`，首次 PUT 后从 1 起递增。
- 新增 `shop_settings`，NULL 表示继承；尚无覆盖记录时 GET 对应 version=0。
  金额检查为整数且非负，比例检查为整数 0~10000；用户专属比例仅员工可设。
- 新 `audit_logs` 增加目标类别与 IP，保留筛选/游标索引；系统事件允许 actor/IP 为 NULL。
  旧审计无法可靠推导目标类别/IP，因此保留旧表而不伪造字段或改写历史事件。
- `idempotency_keys` 使用 `(user_id,request_id)` 复合主键，保存 endpoint、请求摘要与
  原响应；M2 起由业务事务一并写入。保存新表不会提前迁移旧业务模块的幂等逻辑。

旧 HTTP 回归夹具保留自己的初始化过程，不在 M1 schema 上运行。


## M2 历史设计（0003、0004）

- `0003_m2_scheduling_grab_exchange.sql`：面向 M2 排班、三轮抢班、退转换班与 `work_entries` 分店真实打卡联表查询补齐 17 个专用唯一/复合查询索引（包括同人同日同班唯一 `active` 部分唯一索引、同班唯一 `pending` 调班申请约束、抢班占位与单元高频检索索引等）。
- `0004_m2_seat_claim_round.sql`：在 `grab_seats` 表新增 `claim_round_number INTEGER` 列及 `AFTER INSERT` 触发器，在插入抢班座位时自动捕获所属首次抢占轮次。即使后续发生 `grab_units` 单元复用或员工之间转/换班移交座位（`charge_quota = 0`），原抢班轮次归属依然精确可溯，同时保持与旧 `legacy_harness` 写入语句 100% 兼容。

## 企业微信群通知 (`0009`、`0016`)

下列为 `0009` 初始行为。`0016` 已扩展事件类型、机器人和路由，并支持后台单独管理凭据。

- `0009_wecom_notifications.sql` 为增量迁移，只新增 `wecom_outbox` 及到期任务索引，不修改既有 SQL、设置表或历史业务金额。事件类型仅包括 `refund`、`daily_summary`；没有通知设置 API、管理页面或数据库开关。
- outbox 保存唯一事件标识、消息快照及有序图片引用、发送进度、重试次数、下次重试时刻及最后错误。退款新建与 outbox 原子提交；每日汇总以日期唯一标识保证重复触发不重复入队。
- 旧版 Webhook 仅从 `PAYDESK_WECOM_WEBHOOK_URL` 读取，不存入任何表；未配置时不入队。后台在锁外发送，数据库状态更新沿用 `write_lock + BEGIN IMMEDIATE`，重启后继续处理未完成记录。
- 图片引用不可变的 `proof_files`，完整备份覆盖这些文件，不额外保存压缩图片。
- 早期开发分支曾有不同内容的 `0009`。如已应用的版本校验和不同，先保留数据库并查明来源。仅在确认是可丢弃的开发数据时，才使用新的隔离目录重新建库。不要篡改 `schema_migrations` 记录。

配置、汇总口径和发送限制见 [08-企业微信群通知](../../docs/08-企业微信群通知.md)。
