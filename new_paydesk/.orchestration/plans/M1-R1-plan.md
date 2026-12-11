# M1-R1 Implementation Plan

**Goal:** 搬迁旧回归夹具，建立 FastAPI 骨架、可验证迁移及 M1 接口契约。
**Architecture:** 旧 HTTP 夹具与新 API 隔离。SQLite 单 worker、进程级 RLock、BEGIN IMMEDIATE；业务路由 R1 返回 501，health 返回 200。
**Tech Stack:** 指定 Python 3.12.10 venv、FastAPI、Pydantic v2、SQLite、pytest；不新增依赖。
**Spec:** docs/01-PRD产品需求文档.md v1.2；docs/02-系统设计方案与实施方法.md v1.2；用户任务卡（冲突时以任务卡为准）。
## Global Constraints
- 仅写 backend/、scripts/、根 README.md 与 .gitattributes；旧目录只读；不提交 Git。
- 先编写并运行失败测试，再实现；完成前实际执行全套测试、导出、源码扫描、路径检查、HTTP 冒烟。
- 金额整数分、比例整数基点、JSON camelCase；新角色仅 manager/employee，无邮箱。
- 按用户指定目录原地工作，计划/记录置于 backend/；不执行技能默认的 docs 写入、worktree、commit、发布或额外审批步骤。

## Review Focus
- 旧测试隐式路径或临时文件写回源目录：先静态检查，并验证源文件哈希不变。
- users 重建造成引用丢失：迁移含引用数据后 foreign_key_check 为空。
- 迁移半途失败留下版本标记：异常回滚与重跑测试。
- 校验错误泄露密码输入：422 统一结构且不回显原始输入。
- 公开写接口的 CSRF 引导：契约明确所有写接口均要求 token，记录 R2 引导方案。

## Tasks
### 1. 旧夹具搬迁
- [x] 读取 18 模块、server 与 20 测试；核实临时目录行为及原始用例数。
- [x] 复制测试并仅改路径，先运行观察缺失目标；再复制模块至 app/domain、server 至 legacy_harness。
- [x] 最小路径适配并生成 tests/legacy/CHANGES.md；新位置全套旧测试通过。
### 2. SQLite 迁移
- [x] tests/api/test_migrations.py 先覆盖空库、boss 映射、引用完整、幂等及失败回滚。
- [x] 抽取全部旧建表/索引为 0001；0002 重建 users、去邮箱/record_admins、补配置/审计/幂等表。
- [x] core/migrate.py 提供 migrate(connection, migrations_dir=None, target_version=None)；同一写锁中迁移并记录 schema_migrations。
### 3. 契约
- [x] app/schemas/* 定义全部请求/响应、字段说明/示例；tests/api/test_contracts.py 先覆盖关键校验。
- [x] app/api/v1/* 输出 router；引用 core.errors.AppError 与统一错误 responses；全部业务 501。
- [x] tests/api/test_m1_r2.py 给每接口及十条产品决策写 skip 骨架。
### 4. 核心与集成
- [x] tests/api/test_core.py 先测试 health、错误结构、PRAGMA、事务回滚、配置生产 Secure。
- [x] core/config.py Settings；db.py connect_db(path)；locks.py write_tx(connection)；errors.py AppError(code,http_status,message,details)。
- [x] main.py create_app(settings=None)；security/audit/idempotency 签名与 TODO；scripts/export_openapi.py 无运行数据副作用导出。
- [x] 精确直接依赖清单、README 与 .gitattributes；全量实测并独立审查。

## Execution notes
- 用户已授权完整实施；并行委派隔离文件集，以当前技能的 TDD/验证流程执行，不增加确认关卡。
