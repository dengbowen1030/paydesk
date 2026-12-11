# M1 · Round 2 后端交付报告

日期：2026-11-30。运行环境：Windows PowerShell，backend/.venv/Scripts/python.exe（Python 3.12.10）。

## 1. 实现概要（任务卡 4.1～4.5）

- **4.1 生命周期**：构造应用不访问数据库；lifespan 创建数据库父目录并幂等应用 0001、0002。请求连接均设置 WAL、NORMAL、foreign_keys=ON、busy_timeout=15000，结束或异常时关闭。业务写入统一持有 write_lock 和 BEGIN IMMEDIATE。
- **4.2 认证安全**：完成初始化、注册、登录、本人信息、退出、改密；匿名 CSRF 和会话 CSRF 分离；会话仅存令牌 SHA-256；非 approved 账号仅允许认证后的 me/logout；生产 Cookie 强制 Secure。
- **4.3 人员、店铺、设置及审计**：实现筛选、审批/拒绝、启停、角色、专属提成、随机初始密码和重置密码；版本冲突与最后一位在职店长/最后一家在营店铺保护；员工店铺字段硬裁剪；全局/分店设置逐字段继承。所有写操作与脱敏审计同事务。审计分页签名并绑定筛选条件。实现 M2 可复用幂等 replay/remember。
- **4.4 pytest 兼容**：实际 mkdir/write 探测 backend/.pytest_cache；OSError/PermissionError 回退系统临时目录的唯一子目录；保留显式 --basetemp；删除 cache_dir 配置解决禁用 cacheprovider 时的 Unknown config option。
- **4.5 测试**：49 项 M1 验收全部替换为真实 HTTP/数据库断言；新增安全、人员、店铺、审计、幂等、Windows 临时目录回归。旧版测试、legacy_harness、domain 模块和 SQL 迁移未改动。

## 2. 安全和并发细节

- 新密码为 PBKDF2-HMAC-SHA256、600,000 次迭代、16 字节随机盐；编码含算法/迭代数/盐/摘要。兼容旧版 salt:digest；未知姓名也执行一次 600,000 次 dummy PBKDF2；统一错误提示为“姓名或密码错误”。
- 匿名凭证用实例随机 HMAC 密钥签名，绑定 CSRF 随机值及 15 分钟有效期；重启失效。已登录浏览器也可重新获取匿名凭证并访问公开写接口。所有比较均使用 compare_digest。
- 会话有效期 12 小时。退出仅删除当前会话；停用、角色调整、重置密码立即吊销目标用户全部会话；本人改密吊销全部旧会话并换发新会话。秘密只在需要的一次响应返回，相关响应 no-store。
- 限流计入失败尝试。登录按 IP；改密同时按用户和 IP。失败与审计提交后才返回 401；成功不清空失败预算，应用重启不能绕过；第六次返回 429 和精确 Retry-After。
- 只有直连对端 127.0.0.1/::1 才允许合法单值 X-Real-IP，其余忽略。**Uvicorn 必须使用 --no-proxy-headers**，避免其默认中间件提前根据 X-Forwarded-For 改写 request.client.host；真实冒烟已同时传入矛盾的两个头并检查数据库审计 IP。
- 两个并发初始化只有一个 201，另一个 SETUP_ALREADY_DONE；互相停用的两名店长只有一个成功，另一个 LAST_MANAGER_PROTECTED；停用最后两家店铺只有一个成功，另一个 LAST_ACTIVE_SHOP。互停测试用 Barrier 确保两个真实 HTTP 请求均已鉴权后竞争写事务，直接验证事务内保护；后续请求仍即时检查会话吊销。
- 员工专属提成、店铺参数变更均不回写历史工资、班次、凭证与快照；测试使用真实历史关联数据对比前后内容和外键完整性。

## 3. 验证记录

最终普通回归与覆盖率回归均通过。原始输出保存在 backend/.pytest_cache/m1-r2-final-tests.txt 和 m1-r2-coverage.txt，机器可读明细为 m1-r2-results.xml 和 m1-r2-coverage.json。

```powershell
backend\.venv\Scripts\python.exe -m pytest backend/tests -q
# 371 passed, 1 warning, 12 subtests passed in 279.17s (0:04:39)

$env:COVERAGE_FILE = 'backend/.pytest_cache/.coverage-m1-r2'
backend\.venv\Scripts\python.exe -m pytest backend/tests -q --cov=app --cov-report=term-missing --cov-report=json:backend/.pytest_cache/m1-r2-coverage.json --junitxml=backend/.pytest_cache/m1-r2-results.xml
# TOTAL 1078 statements, 11 missed, 99%
# 371 passed, 1 warning, 12 subtests passed in 293.56s (0:04:53)
```

两条命令退出码均为 0；JUnit 核对：**371 tests、175 legacy、49 m1_r2、0 failures、0 errors、0 skipped**。其余 147 项覆盖原契约、核心、迁移与新增边界/幂等测试。

| 模块 | 行覆盖率 |
| --- | ---: |
| M1 全部 API 路由及依赖 | 100% |
| main 生命周期 | 100% |
| core/security.py | 98% |
| core/audit.py、idempotency.py、locks.py、config.py | 100% |
| core/db.py | 86% |
| core/errors.py | 98% |
| core/migrate.py | 94% |
| `--cov=app` 汇总 | **99%（1067/1078 行）** |

上述为 M1 app/API/core/schema 的行覆盖率；旧版 legacy_harness 另以 175 项完整回归验证，不将 99% 宣称为后续全部业务模块的分支覆盖率。

五条交付完成标准的实际结果：

1. 全量测试与覆盖率命令如上，均 371 passed。定向认证/M1 验收组合 57 passed；人员独立组合 31 passed；店铺边界 16 passed；基础设施及迁移组合 26 passed。基础设施禁用 cacheprovider 并把 PytestConfigWarning 视为错误时 12 passed。
2. `backend\.venv\Scripts\python.exe scripts/export_openapi.py`：Exported 25 paths。解析导出文件与 `git show contract-m1:backend/openapi/m1.json`，仅去除允许修改的 info.description/info.version 后整体对象完全相同；29 个操作、email=0、Role=[manager,employee]。导出脚本未修改。
3. `Get-ChildItem -LiteralPath backend/app -Recurse -File -Filter '*.py' | Select-String -Pattern '\b(eval|exec)\s*\('`：命中 0。
4. `git diff --name-only` 的变更均为 backend；git status 中 frontend/ 为并行前端工作产生，本轮未读写该目录内容。docs、.orchestration、.gitignore、旧库目录及备份 JSON 未改动，未执行任何 git 提交/检出/重置/清理命令。
5. `backend\.venv\Scripts\python.exe backend/smoke_m1.py`：启动真实 Uvicorn，setup/status=200 → setup/manager=201 → auth/me=200；伪造 X-Forwarded-For 不影响可信 X-Real-IP 的审计记录；进程已终止，临时 SQLite 目录已删除。

TDD 过程：认证/初始化组先见 501/NotImplementedError 红灯；人员 17 项路由先见 501；店铺 13 项先见 501；基础设施先见 9 failed/1 passed。完成后分别跑绿。集成时修复 PowerShell 管道的中文编码损失，以及原 R1 测试对“全部业务 501/启动无数据库”的过期断言。全量首轮 370 passed/1 failed 的唯一失败是新测试夹具纳入 health 后错误要求 422，已按锁定 health 契约修正，相关 79 项通过。未改动旧版测试。

## 4. M2 衔接和运行注意

- 保持单 worker。开发启动示例：`backend\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8766 --no-proxy-headers`。生产需 HTTPS 网关、PAYDESK_ENV=prod、非空 PAYDESK_SETUP_TOKEN；Cookie Secure 无关闭配置。
- M2 接入方法见 M2-idempotency.md：在同一写事务内先 replay、再业务写入、后 remember。key 的 endpoint/摘要不匹配沿用锁定的 409 VERSION_CONFLICT；M2 再确定摘要字段、保留期及清理策略。
- 匿名 CSRF 和审计游标签名密钥为进程内密钥，重启后需要重新引导/从首页分页；已持久化登录会话和失败限流记录保留。
- 当前依赖组合存在一条 Starlette 对 httpx TestClient 的弃用告警；未增加 httpx2 或调整锁定依赖。cache_dir 未知配置告警已消除。
- 本轮没有对 M2 的 15 人抢班延迟或 M5 备份性能作未经实测的承诺。
