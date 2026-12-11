# M5 R4 历史域三项定点修复

依据reviews/M5-R3-security.md，仅修已确认3项。允许写backend/app/services/legacy_import.py、legacy_calculation.py、api/v1/legacy_import.py及本域test_m5_legacy_runtime.py；必要现有历史相关测试可增量调整。保持frontend/、backup域及冻结schema/契约不变；若确需其他文件先说明。Python仅指定venv，源JSON/参考程序只读，不提交。

1. 所有历史来源写入统一校验最终业务键，排除自身、检查另一历史记录与新排班。覆盖跨备份A改到unchanged B、手工修订及财务归属修订相关入口；冲突整个事务回滚，源版本、镜像与原档不变。不能仅靠同批seen_business，不能靠读端隐藏重复记录。
2. 初次正常响应仍返回随机初始密码，但持久幂等回执不含任何初始密码；同requestId重试不重复开户、返回已创建信息并明确密码不保留/可到人员管理重置。仅限定本轮导入回执处理，审计继续递归脱敏。既有该端点回执若被回放也须脱敏，勿误改其他业务幂等语义或重新生成账号密码。如前端需显示重试提示，通知总控交前端，不自己修改frontend。
3. legacy_calculation.yuan对手工整数分→JS浮点元执行精度往返检查，不能无声丢分；七模块和历史奖惩写入超出可无损转换范围明确报错并回滚。日常Decimal及原JSON旧程序兼容口径不变。

只跑3项对应必要测试，保留原始日志/命令/退出码到backend/.pytest_cache/m5-r4-legacy/。实现后先停写交独立审查员复核；真实样本0分差由独立验证员统一跑，不再自行重复。不要借修复扩展功能或大清理。
