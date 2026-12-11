# M5 R2 历史导入、计算与手工补录

R1冻结后执行，三份docs为事实源。可写 backend/app/services/legacy_import.py、legacy_calculation.py、formula_engine.py的历史入口、wages.py与schedules.py必要历史接入、api/v1/legacy_import.py、历史专属测试、scripts/verify_legacy_json.py、scripts/migrate_portal_db.py。不可碰finance/backup/frontend；共用schema/迁移需先协调总控。Python仅backend/.venv/Scripts/python.exe。原JSON和参考程序只读；真实数据在.local独立库，不进Git。无提交。

完成v1～v6体检/原始字节归档+SHA/规范化SHA/映射建档建号/事务提交、同文件及跨备份记录防重复、变更显式修订/冲突、主视图历史投影、七模块多格输入核对标记及版本操作人原因、原档下载。旧commission映射usedDeposit。姓名+随机密码清单，不能入日志/Git或给员工泄露。现有portal DB/proof-files提供离线独立目标迁移并验证。

历史计算复刻旧JS逐项Number累加、中间舍入及round2，复用安全AST不可eval；日常Decimal模式保持。提供finance统一历史金额helper，禁止重复汇总。逐班/人月/店月与同份真实备份旧程序结果0分差，报告实际差异。历史计算结果、输入空白、完成未知、公布付款未知分别表达，不自动确认/公布/付款；无流水正式净利润null可附旧计算对账值。历史比例/公式/姓名只从备份推导并记来源冻结；历史修订刷新有效快照且沿用M4 sourceHash/stale/补差，不覆盖已公布单。

只跑本域必要测试及真实对账；报告命令/退出码/样本SHA/分项计数、缺陷与限制，不能以旧M4舍入测试替代真实账本。与finance/frontend沟通接口。
