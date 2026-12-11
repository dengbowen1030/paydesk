# M5 R4 定点修复与独立验证

本轮于2026-12-03启动，基于R3 `3bf3281`。总控只整理任务卡、审差异和证据；legacy/frontend独立实现，security只读复查，verification执行必要独立验证。沿用用户授权的内置Codex接续入口，不声称故障CLI恢复。子Agent未提交，所有提交由总控本地完成。

## 结论

R4完成：R3三项发现已修复并定点复查通过，M5后端87项独立检查通过，真实原档733班次/67人月/16店月与旧程序零分差。前端本次回执专项2项及生产构建通过。没有扩大为M4重验或新一轮全域安全扫描。

R5真实1440×900/390×844尚未完成；此报告不等于M5最终验收，不建立m5-verified。

## 三项修复

| R3发现 | 最终实现与验证 |
| --- | --- |
| P1 历史修订可能移到其他记录已占用位置 | `services/legacy_import.py`统一来源写入处检查最终业务键、排除自身，检查历史/新排班及经营镜像。跨备份移动到未变B记录的两种顺序、手工/导入移动到新排班、财务来源移动占用均拒绝，事务整体回滚。 |
| P2 初始密码进入幂等回执与备份 | `api/v1/legacy_import.py`首次响应可交付密码，持久回执置空；同requestId重试返回脱敏账号与重置提示，不重复开户。前端只对非空密码提供显隐/CSV，空回执不展示假密码或生成空清单。 |
| P2 极大手工整数分转历史浮点元丢分 | `legacy_calculation.yuan()`用Decimal往返检查，不能无损转换就拒绝；七模块和历史来源修订均覆盖。旧JSON本身的JS Number兼容计算保持不变。奖惩公开API的M4较小限额本已挡住极值，此次同时补服务层回滚保护。 |

独立security复查仅看上述三项差异及调用链，未修改代码、未执行写入测试；结论均解决。密码边界：修复前旧回执仅在重放时清理，既有隔离测试库和测试备份未批量改写。R2/R4均为独立测试目标，没有在正式库导入真实账号，因此不新增正式数据处置任务。

## 原始证据索引

| 范围 | 结果 | 本机原始证据 |
| --- | --- | --- |
| legacy作者定点 | 首轮13通过/1测试预期失败，修正M4奖惩上限预期后只重跑该项1通过；未隐去初次失败 | `backend/.pytest_cache/m5-r4-legacy/`的targeted与pinpoint命令、输出、退出码 |
| 独立M5整合 | 一次87 passed，66.04秒，退出0 | `.local/m5-verification/r4-check-20261203/backend-m5.log`与`backend-m5.command.json` |
| 独立真实对账 | 733班次、67人月、16店月全部0分差，退出0 | 同目录`real-reconciliation.json/.log/.command.json` |
| 独立只读核库 | 991来源/991初始版本，0重复有效业务键、0工资单/付款，11月日流水0，integrity/FK正常，持久回执无初始密码 | 同目录`real-import-readonly-result.json` |
| 契约/类型 | m1～m5 SHA不变；运行结构除description/summary外一致；103路径/118操作；临时生成TS内容一致 | 同目录`contracts-result.json`和`types-generate.*` |
| 只读资产 | 113项全部不变，仅执行一次供后续引用 | 同目录`assets-result.json/.log` |
| 前端R4 | 2项专项组件测试、TypeScript/Vite生产构建通过 | `frontend/.local/m5-r4-receipt-tests.log`、`m5-r4-receipt-build.log` |

完整独立报告：`.local/m5-verification/r4-check-20261203/R4-independent-results.md`。真实账目、账户及原始证据位于忽略目录，不提交Git。

87项由17备份、6定时CLI、19契约、12经营、19历史、14portal迁移组成。两项warning分别是TestClient/httpx弃用提示和故意构造重复manifest的ZIP提示，非测试失败；不为此追加依赖更新。

并发恢复用例为`test_m5_backups.py::test_upload_during_backup_and_restore_are_consistent`：红图已入库，压缩快照时并发上传蓝图，恢复包保持快照时的一图一致性，另一独立TestClient应用对恢复目录调用诊断返回ok、fileCount=1。完整原档包及异地对象重组恢复亦在本组覆盖。R4合成样本锁持有约0.047秒、恢复预检约0.062秒，不作为生产性能结论。

真实原档与归档SHA均为`59bfd50bd31f9cff7696aff68491052b9769e51a31c4a9305095911119b48936`。733输入中193 incomplete、540 recorded，均不等同实际完成或公布付款。oracle读取旧程序utils/schema/formula/store/calc及report.js，新侧取持久化新库来源和服务聚合，不是双方调用新函数的自比。

前端R2证据沿用：整轮130通过、2个旧固定日期用例因跨日失败，固定测试时钟后受影响文件23通过；不写成“一次132全绿”。R4未重复跑未变前端整套或M4全套。

## R5接续

31个实际路由接口索引已交付`docs/04-全站每页接口数据清单.md`并补R4回执语义。Chrome工具当前无可用浏览器，启动本机Chrome审批超时，已请用户打开M4使用的Chrome普通窗口，尚待回复。未安装替代浏览器运行时、未绕过工具限制、未启动R5测试服务。待入口恢复后由独立browser执行既定UI任务卡，必要缺陷定点修复；通过才归档m5-verified。

实际异地目标与外部通知未配置，不能声称已上线；Figma属于M5.5，正式部署/系统定时器属于M6。
