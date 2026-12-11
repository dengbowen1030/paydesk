# M2 后端 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** 完成锁定 M2 契约的真实后端、旧回归保护及 15 人真实 HTTP 并发压测。

**Architecture:** 保持旧 domain 调用和 OpenAPI 不变，在 services 中适配新契约。路由持有请求数据库连接、全局写锁和原子事务；事务内复核身份、幂等重放、执行业务与审计、校验并保存响应。

**Tech Stack:** Python 3.12.10、FastAPI、SQLite WAL、单进程 Uvicorn、pytest、httpx。

**Spec:** 用户任务卡 M2-R2-codex；docs/01-PRD产品需求文档.md、docs/02-系统设计方案与实施方法.md、docs/03-项目交接与续跑总控手册.md；backend/openapi/m2.json。

## Global Constraints

- 仅 backend/、scripts/ 和 .orchestration/logs/M2-bench-report.md 可写；openapi、legacy_harness、docs、frontend 不可修改。
- 不操作 Git 索引、不提交、不重置；Python 固定 backend/.venv/Scripts/python.exe。
- 旧 175 项测试继续全绿；七个幂等端点在同一事务记录副作用和响应。
- 员工响应显式安全模型裁剪；真实打卡只来自 work_entries；无 eval/exec。

## Review Focus

- 写锁等待期间撤销会话或变更角色，必须拒绝且无副作用。
- 旧快照缺字段及旧工资表结构，查询可兼容并安全裁剪。
- 同日同班补抢、手工改派、部分退班、转班后的名额与额度精确解耦。
- 同意申请时原/目标排班已失效，提交 invalid 200 并准确重放。
- 真实端口 18 线程竞争和跨店失败，无超售、部分写入或重复扣额。

## Task 1: 排班及历史投影

**Files:** app/api/v1/schedules.py、app/services/schedules.py、tests/api/test_m2_schedules*.py。
**Interfaces:** schedule_items(connection, rows, *, manager=False)、schedule_item(connection,row,*,manager=False) 返回契约字典；write_history(connection, actor_id, action, before, after, reason, now) 写快照。

- [x] 先添加/运行 HTTP 测试，确认占位 501 失败。
- [x] 实现日/周/历史查询、批量打卡、历史工资投影和三种店长写入。
- [x] 测试员工隔离、版本/锁定/门店状态、占位退休、历史/审计和会话复核。

## Task 2: 三轮抢班

**Files:** app/api/v1/grab_plans.py、app/services/grab_plans.py、tests/api/test_m2_grab*.py。
**Interfaces:** 使用 Task 1 排班序列化；单 JOIN 得到有效 seats，并由 seats 推导 live units。

- [x] 先添加/运行计划、轮次、额度和跨店失败测试，确认 501 失败。
- [x] 实现计划创建/修改/关闭/查询和原子抢班，七端点之一的幂等重放。
- [x] 测试全部三轮边界、人工排班不占位、补抢不重复扣额、关闭仍禁止重叠。

## Task 3: 退转换班

**Files:** app/api/v1/shift_changes.py、app/services/shift_changes.py、tests/api/test_m2_shift*.py。
**Interfaces:** 使用 Task 1 排班安全快照；事务内 revalidate 重新检查双方排班，accept 捕获业务失效原因并持久化 invalid。

- [x] 先添加/运行 withdraw/transfer/swap 和失效确认测试，确认 501 失败。
- [x] 实现查询、候选班次、发起/撤回/同意/拒绝和占位移动。
- [x] 测试双方 pending 排他、版本/开班/停用失效、同日换店终态、五次准确重放。

## Task 4: 验收与真实压测

**Files:** tests/api/test_m2_r2_skeleton.py、tests/api/m2_helpers.py、app/services/m2_common.py、scripts/bench_m2_grab.py、指定报告。

- [x] 将全部骨架条目变为真实断言；补锁内撤权、幂等异体/跨端点和多线程测试，先观察失败。
- [x] 实现共享规范化 SHA-256 辅助和临时库/真实认证测试工具。
- [x] 启动临时库单进程 Uvicorn（no-proxy-headers），运行 10 轮最后一席、跨店回滚和断网重试三场景。
- [x] 输出 min/P50/P95/P99/max、内存、超售和重复扣额，P95 >= 300ms 或超售时非零退出。
- [x] 全量 pytest 无失败无跳过；核对导出 OpenAPI 等价、eval/exec 零匹配、只读 SHA-256 零违规。

不执行技能模板中的提交步骤：用户明确禁止 git commit。已按用户完整任务授权直接实施。

## Review 修正与实测记录

- 保持旧领域模块不变；由三个模块实现者交叉审查其他模块，另审查真实端口压测脚本。
- 新增两个镜像红测后修复同日同班选择双方共同门店的错误码：422 VALIDATION_ERROR。
- 新增跨轮补店、全部转出后复用 unit 两项红测；新增兼容迁移 0004 冻结 seat 首次抢班轮次。额度仍使用 unit 当前轮次，旧 INSERT 由触发器兼容补齐；回填及旧字段无损已有迁移测试。
- 幂等 endpoint 统一完整实际 API 路径；退转换班指纹计算也放在事务内身份复核之后。
- 33 组写锁等待期间改角色、停用、撤销会话用例通过；幂等响应存储异常时四类写入的业务/历史/审计完全回滚。
- Windows venv 启动器与实际 worker PID 分离；压测由 worker 自报 PID 测内存，并在正常/启动异常路径清理真实进程。
- 最终压测：171 次抢班请求；P50 96.80ms、P95 155.53ms、P99 163.84ms；超售 0、多扣 0；实际 worker 采样最大 79.36MB、峰值 81.26MB；退出码 0。
- 最终全量命令：`.\backend\.venv\Scripts\python.exe -m pytest backend/tests -q` → `642 passed, 1 warning, 12 subtests passed in 405.76s (0:06:45)`；0 failed、0 skipped。唯一警告为已有 Starlette/httpx 弃用提示。
- 最终完整导出与锁定 m2.json 精确相等；m1.json/m2.json Git diff 为空；app 下 eval/exec 匹配 0；113 项只读 SHA-256 检查 `Readonly violations: 0`；`git diff --check -- backend scripts` 通过。
