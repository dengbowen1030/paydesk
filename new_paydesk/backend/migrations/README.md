# M1 schema migrations

`app.core.migrate.migrate(connection, migrations_dir=None, target_version=None)`
按数字版本执行，每个 SQL 文件和对应 `schema_migrations` 记录在同一个
`write_lock + BEGIN IMMEDIATE` 事务内提交。已执行版本重复调用跳过；校验和变化报错。
连接必须没有活动事务。调用方拥有连接并负责关闭；不要在请求处理期间执行迁移。

`0001_legacy_baseline.sql` 从旧 `server.initialize` 及 16 个具有建表逻辑的模块
抽取全部 60 张业务表、5 个显式索引和 `grab_seats.retired` 的 ALTER，其余两个
模块（backup、diagnostics）没有建表语句。SQL 保留原约束及隐式索引；不初始化
业务数据。测试逐表比较真实旧初始化结果的列、外键、索引和全部 sqlite_master
定义（仅忽略排版空白），共 115 个对象一致。旧初始化的运行期迁移标记与数据搬运
不属于 baseline DDL；已运行过的旧数据库不得直接当成空库套用 0001，后续离线
导入工具需先验证和登记其 baseline。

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

本轮旧 HTTP 回归夹具仍使用自己的旧初始化过程，不在 M1 schema 上运行。


## M2 schema migrations (`0003` & `0004`)

- `0003_m2_scheduling_grab_exchange.sql`：面向 M2 排班、三轮抢班、退转换班与 `work_entries` 分店真实打卡联表查询补齐 17 个专用唯一/复合查询索引（包括同人同日同班唯一 `active` 部分唯一索引、同班唯一 `pending` 调班申请约束、抢班占位与单元高频检索索引等）。
- `0004_m2_seat_claim_round.sql`：在 `grab_seats` 表新增 `claim_round_number INTEGER` 列及 `AFTER INSERT` 触发器，在插入抢班座位时自动捕获所属首次抢占轮次。即使后续发生 `grab_units` 单元复用或员工之间转/换班移交座位（`charge_quota = 0`），原抢班轮次归属依然精确可溯，同时保持与旧 `legacy_harness` 写入语句 100% 兼容。

## 企业微信群通知 (`0009`)

- `0009_wecom_notifications.sql` 为增量迁移，只新增 `wecom_outbox` 及到期任务索引，不修改既有 SQL、设置表或历史业务金额。事件类型仅包括 `refund`、`daily_summary`；没有通知设置 API、管理页面或数据库开关。
- outbox 保存唯一事件标识、消息快照及有序图片引用、发送进度、重试次数、下次重试时刻及最后错误。退款新建与 outbox 原子提交；每日汇总以日期唯一标识保证重复触发不重复入队。
- Webhook 仅从 `PAYDESK_WECOM_WEBHOOK_URL` 读取，不存入任何表；未配置时不入队。后台在锁外发送，数据库状态更新沿用 `write_lock + BEGIN IMMEDIATE`，重启后继续处理未完成记录。
- 图片只引用现有不可变 `proof_files`，完整备份已覆盖这些文件；不额外持久化压缩图片。恢复包继续按现有逻辑严格校验迁移集合及校验和，旧版本包不直接接受为当前版本包。
- `0009` 尚未发布，本轮可调整该迁移。如果本地开发库已应用本分支早期版本的 `0009`，会因校验和不同而拒绝启动；不要伪改已执行的 `schema_migrations` 记录。按未发布迁移的开发流程重建隔离开发库，本轮不自动处理任何现有库。

配置、汇总口径和发送限制见 [08-企业微信群通知](../../docs/08-企业微信群通知.md)。
