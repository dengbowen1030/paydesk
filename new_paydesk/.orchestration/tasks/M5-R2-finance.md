# M5 R2 经营后端

R1契约冻结后执行，先读三份docs。仅可写 backend/app/services/finance.py、backend/app/api/v1/finance.py、本域专用backend/tests/文件；共用schema/迁移如有必要修改先向总控说明，不并发覆盖其他域。Python仅backend/.venv/Scripts/python.exe。无提交/标签/push。

按m5.json实现按店按日唯一流水CRUD/作废恢复、核对退款/转账参考与手工标记、其他收支CRUD、月抽成、月年/全店分店利润及五图所需数据、缺失覆盖与工资质量提示。租号分成只参考；利润用应发，不能用付款。历史金额统一消费legacy工程师helper，不能另算或重复汇总；缺失流水不是0，历史计算口径字段与正式不完整报表区分。复用进程write_lock、BEGIN IMMEDIATE、version、X-Request-Id、审计及安全整数分。员工403。

必要测试关注金额公式、跨店工资分摊/合计不重扣、缺失与零值、CRUD幂等/版本、角色隔离。只跑相关测试，不复跑未受影响M4。报告命令退出码和实际交付；与legacy、frontend主动沟通边界。
