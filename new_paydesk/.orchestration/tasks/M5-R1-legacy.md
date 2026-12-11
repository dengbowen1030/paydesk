# M5 R1 历史接入分析（只读）

阅读 docs 三份事实来源，重点手册6.1～6.4。只读检查 backend/app/domain/{legacy,history,manual_shifts}.py、现行工资/排班服务、旧程序 assets/js/core/{calc,utils,store}.js 与真实 JSON 原件。不要改原件、源程序或项目文件，不提交。Python 仅 backend/.venv/Scripts/python.exe。

输出：现有可复用点、JS数值/累计/舍入真实兼容方案、逐班/人月/店月对账方法、跨备份去重/修订与新账冲突方案、历史主视图和M4补差接入点、portal离线迁移入口；向 backend_contract 及时提供 schema/API需求。用最小必要读取，避免全库审查；真实原件仅在后续独立忽略目标环境使用，不把个人数据写入可提交文档。
