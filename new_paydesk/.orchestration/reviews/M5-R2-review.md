# M5 R2 隔离实现交付

日期：2026-12-03。R1基线`5766795`/`contract-m5`。结论：各域实现交付，进入R3独立只读审查；不是M5最终验收。

## 已实现

| 域 | 交付 |
| --- | --- |
| 经营 | 日流水增改/作废恢复、参考及手工标记、其他收支、逐店月抽成、月年利润。正式累计截至北京时间今日；缺已到日期流水或工资未就绪为null。按店扣应发工资一次，旧程序对账值独立。 |
| 历史 | v1～v6预览、映射建号、原字节归档/双SHA、文件和记录防重复、显式修订/版本、七模块无批次补录、周表/工资/利润投影。空白/未来/完成未知/公布未知/付款未知分开，不自动确认公布付款。 |
| 历史计算 | 同一安全AST增加JS Number历史入口，逐项累计和中间舍入；日常Decimal保留。历史修订进入M4来源及补差，过期对账结论清除。 |
| 备份 | 服务内统一锁快照、图片/原档/DB/manifest、锁外压缩增量、14天/1完整包、容量告警、恢复流式预检/维护排空/generation切换/重启激活、只读诊断。实际异地和外部通知未配置。 |
| portal | 独立离线库与图片迁移；精确核验旧0001后升级2～7，源只读、目标独立，保留旧表和全部图片，拒绝非空WAL/journal、未知schema或重叠目标。 |
| 前端 | 五页与独立Hook、流水四视图/排班联动、五张ECharts、导入映射及七模块、备份恢复诊断、CSRF下载/raw ZIP、店长顶栏告警；既有工资/周表/奖惩历史呈现及修订。 |

## 原始验证证据

| 范围 | 已执行结果 | 证据 |
| --- | --- | --- |
| 经营 | 首轮28通过；历史源/镜像版本1→2→3→4与原字节保护定点2通过；截至今日累计定点2通过 | `backend/.pytest_cache/m5-r2-finance/` |
| 历史及受影响M4/M2 | 217通过；后续异常新旧重叠按店去重定点2通过 | 历史工程师原始执行记录；真实对账报告见下行 |
| 真实旧账 | 733班次、67人月、16店月，0分差；旧JS oracle与新独立库持久化结果比较，原档SHA不变 | `.local/m5-legacy-reconciliation.json`；`.local/legacy-verify-905c4f2de9b74aa7b4cbffbfe781c580/paydesk.sqlite3` |
| 备份 | 75相关检查通过，含17专项；恢复后独立服务诊断定点1通过 | `backend/.pytest_cache/m5-r2-backups.log`、`m5-r2-backups-restored-diagnostics.log` |
| 定时触发CLI | 固定requestId轮询实际结果，失败/异地失败/超时非0；6定点检查通过 | `backend/.pytest_cache/m5-r2-backup-trigger.log` |
| portal | 首跑13/14通过，唯一CLI中文编码问题修正后2个受影响CLI用例通过，未重复其余通过逻辑 | `backend/.pytest_cache/m5-r2-portal-20261203T161846Z/`、`m5-r2-portal-cli-20261203T161951Z/` |
| 前端 | 整轮130通过，2项旧固定日期用例失败；仅固定该测试时钟后对应文件23通过。M5新增14项均通过；TS/build通过 | `frontend/.local/m5-r2-tests-final.log`、`m5-r2-date-regression.log`、`m5-r2-build-final.log` |

以上计数有定点重跑交集，不合并为虚构总数。真实对账仅证明同份备份计算一致，不证明缺失月份完整或实际发薪历史。备份锁与校验耗时为本机合成小样本，不作为生产容量压测。

历史217项的原始证据是子Agent终端结果块`602182`（退出0，32.34s），命令为指定venv执行`pytest tests/api/test_m5_legacy_runtime.py tests/api/test_m4_wages_runtime.py tests/api/test_m4_formula_engine.py tests/api/test_m2_schedules.py -q`；后补两项为结果块`9ebff9`（退出0，0.86s），选择`test_existing_live_history_overlap_keeps_each_shop_only_once`与`test_v1_normalization_and_frozen_backup_rate`。这两次未另存日志文件，未为补文件而重跑；R4独立验证将保存自己的原始证据。

## 总控差异审查与收口

总控审读财务、历史导入/来源/工资变更、备份路由/维护生命周期、前端路由/API/历史展示及原始测试日志。定点完善定时CLI等实际结果、新旧重叠工资按店去重；历史修订必须带原因与版本且原档不变。根`.gitignore`仅补前端备份源码例外，避免`backups/`旧规则漏提交Hook。总控未手写业务代码；实现均由独立Codex完成，子Agent未提交。

当前OpenAPI实现文案已更新；冻结m1～m5文件不改，后续比对剔除description/summary后的接口结构。ECharts产物较大提示和依赖注释提示不影响构建，不扩成优化/依赖升级任务。

待R3/R4：独立只读审查与必要独立验证。待R5：真实1440×900/390×844 UI、源资产最终核验、全站31页接口清单归档。Chrome尚未连接，已异步请用户打开原M4配置窗口；无真实浏览器证据前不打m5-verified。
