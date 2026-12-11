# M5 R2 portal数据库与图片离线兼容迁移

独立后端Codex，仅可写scripts/migrate_portal_db.py、backend/tests/api/test_m5_portal_migration.py。先完整读三份docs，尤其手册6.2与R1现行迁移。可读services/legacy*，不可写其他工程师文件。Python仅backend/.venv/Scripts/python.exe；真实参考程序/旧库/图片只读，目标必须独立新目录；不提交。

完成已有portal SQLite.db及proof-files迁移入口：只读打开源DB、sqlite backup到独立目标、验证SQLite/外键/必要旧基线表列与图片引用，准确接纳0001旧schema后应用当前0002～0007，boss→manager、图片完整，原库与原目录不变。不能对未验证旧库直接插schema_migrations当基线。使用既有迁移机制与合理错误提示；拒绝目标复用/嵌套污染源、源目标相同或覆盖运行数据库。不得通过特殊表名或路径绕过限制。

准备最小合成旧portal库+真实图片迁移测试，验证目标可用、源SHA不变、缺图/错误schema/已有目标拒绝；不跑无关M4。报告CLI用法、具体支持旧基线、命令/退出码/限制，给总控写交付文档。不要接入生产部署，不承诺原库不存在的数据。
