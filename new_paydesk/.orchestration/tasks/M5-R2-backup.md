# M5 R2 一致备份、恢复与诊断

R1冻结后执行；三份docs为准。可写backend/app/services/backup_service.py、api/v1/backups.py、schemas/backups.py必要增量、main.py、core/config.py、core/db.py、新core/maintenance.py、专用备份测试、scripts/trigger_backup.py。与R1负责人交接后独占共用生命周期文件。Python仅指定backend/.venv/Scripts/python.exe，不提交。不可改其他域业务代码；需要协作向总控说明。

手动与内部定时端点共用服务内write_lock；锁内sqlite backup与引用冻结清单，锁外压缩/增量同步并保护引用文件；只清副本会话。ZIP含DB、图片、导入原始字节、大小哈希行数清单。14天DB快照、最多1份完整图片包；过期清理保护业务原图、原档、运行中引用及唯一有效备份。75/85容量及失败告警；异地配置可用挂载目录增量，未配置/失败如实显示，不真实外发通知。

恢复上传需流式受限，不让大ZIP被middleware整包缓冲；其他路由原请求体限制保留。临时目录验证版本/路径/哈希/SQLite完整性/外键/行数/引用后，维护态拒新请求排空旧连接，切换独立generation与受限持久指针，保留回退，重启读取正确，强制重新登录。PAYDESK_DB_PATH和DATA_DIR可能不同，以原始DB父目录为控制根。失败不能覆盖运行库。diagnostics只读、适配当前表和历史原档。

必要测试：上传并发下触发备份→全新临时恢复→一致性，主库会话保留副本清空，篡改/路径拒绝、维护排空与恢复重启、保留策略/未配置状态。记录锁占用与恢复耗时，不另搞全量压力项目。script只能HTTP触发内部服务，不能另进程拷库。报告实际命令、退出码、边界。
