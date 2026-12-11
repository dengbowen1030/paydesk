# M2 R1 Implementation Plan

> **For agentic workers:** Use the supplied task card and Superpowers writing-plans, test-driven-development and verification-before-completion. Execute independent tasks in parallel, then review the combined diff.

**Goal:** 交付 M2 SQL 迁移、角色隔离的 REST 契约、鉴权后的 501 占位路由、OpenAPI 快照及 R2 测试骨架。

**Architecture:** 复用 M1 的 ContractModel、会话/CSRF、错误信封和迁移执行器。三个模块分别定义 Schema 和路由；本轮不实现业务变更。迁移只新增查询索引，不改已有数据或表结构。

**Tech Stack:** 项目 Python 3.12.10、FastAPI、Pydantic v2、SQLite、pytest。

**Spec:** 用户任务卡 M2-R1-codex；docs/01-PRD产品需求文档.md、docs/02-系统设计方案与实施方法.md、docs/03-项目交接与续跑总控手册.md（v1.3）。

## Global Constraints

- 仅写 backend/ 和 scripts/；backend/legacy_harness/、backend/openapi/m1.json 不改；保护目录只读。
- 禁止 git commit/tag；所有 Python 命令使用 backend/.venv/Scripts/python.exe。
- JSON camelCase、数据库 snake_case、金额整数分、比例整数基点；app/ 禁止 eval/exec。
- 既有 427 测试零回退；仅 R2 骨架可跳过。
- 用户已明确要求执行本轮；计划直接执行，不另设批准关卡。计划存于 backend/ 以遵守写入限制。

## Review Focus

- 非法日期、倒序/过宽日期范围不得穿过 501：契约测试覆盖 422。
- 非 approved、角色越权、缺 CSRF 和请求头必须先于占位响应拒绝。
- 员工响应 Schema 不可通过嵌套对象泄露工资、历史摘要或抢班名单。
- 迁移含数据升级保持外键与唯一约束，索引方向必须准确。
- 同号异体保留 VERSION_CONFLICT；业务冲突使用独立 409 码。

## Tasks

### 1. 迁移与数据库保护

Files: migrations/0003_m2_scheduling_grab_exchange.sql、tests/api/test_migrations.py（均位于 backend/）。
Interface: migrate(connection) 按 0001→0002→0003 执行，重跑返回 []。
- [x] 先增加空库/含数据/外键/索引及排序方向断言，运行观察缺少 0003 失败。
- [x] 增加任务卡要求的 17 个索引，保留原 active 排班唯一约束。
- [x] 定向运行迁移测试并记录结果。

### 2. 三模块 Schema 与 501 路由

Files: backend/app/schemas/{schedules,grab_plans,shift_changes}.py、backend/app/api/v1/ 同名文件、backend/tests/api/test_m2_schedules_contract.py、backend/tests/api/test_m2_grab_shift_contract.py。
Interface: 使用公共 request_id_contract() -> str、manager_contract/employee_contract 角色依赖；所有响应继承 ContractModel，列表使用 role 判别联合。
- [x] 先写三模块公开输入/输出契约与鉴权测试，观察未注册路径/缺 Schema 失败。
- [x] 增加严格日期、版本、三轮/店铺唯一性与退转换班字段组合校验。
- [x] 增加 17 个操作，所有有效请求统一抛 NOT_IMPLEMENTED/501/“M2-R2 实现”。
- [x] 运行定向测试，覆盖真实会话、CSRF、角色与 X-Request-Id。

### 3. 公共依赖、错误码与发布契约

Files: backend/app/core/errors.py、backend/app/api/v1/dependencies.py、backend/app/api/v1/__init__.py、backend/app/main.py、scripts/export_openapi.py、backend/tests/api/test_openapi.py。
Interface: 必填 X-Request-Id 为 16..128 可见 ASCII；默认仅导出 backend/openapi/m2.json。
- [x] 先扩充 OpenAPI 路径/头部/错误码断言，观察失败。
- [x] 实现 9 个业务 409 错误码、公共依赖、挂载与 M2 元信息。
- [x] 更新导出脚本与 M2 幂等接入说明；实跑导出，保持 m1.json 不变。

### 4. R2 骨架与总验收

Files: backend/tests/api/test_m2_r2_skeleton.py。
- [x] 写至少 20 个带 @pytest.mark.skip(reason="M2-R2") 的场景骨架，记录安排/动作/预期结果。
- [x] 审阅合并 diff，必要问题先写复现测试后修复。
- [x] 全量 pytest backend/tests -q；导出 OpenAPI；扫描危险调用；SHA-256 基线；核对 git status 范围。
- [x] 中文报告包含真实输出、索引/端点汇总及 R2 衔接约定。

## Execution Notes

- 初始 git status 已有未跟踪 .orchestration/tasks/M2-R1-codex.md；保留原样，范围验收对比开始状态。
- TDD：迁移 20 failed → 33 passed；模块 A 45 failed → 45 passed；模块 B/C 8 failed → 8 passed；公共依赖与错误码 22 passed；导出脚本在隔离目录验证不覆盖 M1（1 failed → 1 passed）。
- 基线实跑：427 passed, 1 warning, 12 subtests passed in 302.49s。
- 合并首跑：523 passed, 30 skipped，唯一失败为 test_security_r2.py 的启动测试仍硬编码 2 条迁移。按 systematic-debugging 定向复现 3 != 2，将断言更新为明确版本 [1, 2, 3]，保留重复启动与外键检查；定向 34 passed。
- 最终全量：524 passed, 30 skipped, 1 warning, 12 subtests passed in 316.83s (0:05:16)。唯一 warning 为既有 Starlette/httpx 弃用提示。30 个 skip 全在 test_m2_r2_skeleton.py，reason="M2-R2"。
- 最终导出：Exported 39 paths to backend/openapi/m2.json；M1 snapshot diff: empty；Forbidden eval/exec matches: 0；Readonly checked: 113；Readonly violations: 0。
- 独立只读审查：17 个操作、7 个幂等写接口、17 个索引及角色隐私边界无阻断问题。未执行 commit/tag，未进行 R2 实际抢班或性能压测。
