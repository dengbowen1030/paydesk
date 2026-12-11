# M5 R1 后端契约与增量迁移

先完整阅读 docs 下三份事实文档。仅可写 backend/ 与 scripts/export_openapi.py，不修改 frontend/、只读源程序/JSON、m1～m4契约；不提交。Python 仅 backend/.venv/Scripts/python.exe。不使用 agy/Gemini/flash。

检查现有 FastAPI 架构和 legacy 基础，完成 M5 增量表结构、请求响应模型、接口骨架、权限/CSRF/幂等约束与 m5.json 导出。尽快向总控报告拟定模块文件边界和 API 清单，便于分派 R2；R1 不包揽后续全部业务。建议 finance、legacy_import、backup_service 分域，避免共享文件并发写。与只读分析员的建议协调后冻结契约。保留历史未知/空白/缺失状态，历史与新账去重汇总，利润用应发工资而非付款。原档字节与规范化双哈希、跨备份记录防重复及版本；备份原档/图片/DB/manifest、统一锁与安全恢复状态须在契约中表达。

必要检查：新增迁移可应用，OpenAPI可导出，旧四份契约不变；只跑受影响的相关测试。报告修改清单、真实命令退出码、待 R2 实现项与接口使用说明。失败先说明根因，停止反复空跑。
