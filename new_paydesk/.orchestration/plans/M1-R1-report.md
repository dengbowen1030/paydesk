# M1-R1 交付报告

## 1. 做了什么（4.1–4.4）

- **4.1 骨架**：FastAPI `create_app(settings)`、配置、四项 PRAGMA、进程级 RLock/BEGIN IMMEDIATE、统一错误处理；安全/审计/幂等接口保留显式 TODO；直接依赖精确锁版、运行说明与行尾规则。
- **4.2 搬迁**：18 个业务模块逐字节复制，旧 server 与三个最小静态夹具置于 `legacy_harness`；20 套 HTTP 测试迁入新位置，仅 2 文件的 3 处路径改动。
- **4.3 迁移**：0001 与真实旧初始化器的 60 张表及全部 115 个 schema 对象等价；0002 实现角色/身份/配置/审计/幂等结构。14 项实际迁移测试覆盖角色映射、关联保留、外键、重复执行、异常回滚、姓名冲突与整数约束。
- **4.4 契约**：25 路径、29 操作；health 200，其余 28 操作有效请求 501。完整 Pydantic 请求/响应、字段说明/示例、权限与安全语义、统一错误模型。49 条 R2 skip 骨架覆盖每接口和任务卡十条决策。

先读 PRD/系统设计 v1.2，使用 writing-plans、test-driven-development、verification-before-completion；临时目录权限与契约不一致按 systematic-debugging 定位。简短计划位于 `M1-R1-plan.md`。没有 Git 提交。

## 2. 关键设计取舍

- 删除仅有旧登录标识的 `account_profiles`，删除 `record_admins`；保留历史账号映射、姓名/工资快照与旧 audit，不伪造旧事件的 target_type/IP。
- 新建 `payroll_settings` 单例；从旧 `payroll_defaults` 复制已有班次投流，旧表保留对照。缺省配置为 NULL，不擅自填 70% 或零；分店 NULL 继承，全局未设时 effective 仍 NULL。首次配置版本 0，新人员/店铺版本 1。
- users 采用新表复制→删除旧表→重命名新表，保留 ID；事务外、锁内暂关 FK，每版本提交前检查 FK，异常回滚并恢复设置。已执行版本记录校验和，重复运行跳过。
- 旧姓名 NFKC+strip 后非法或重复就回滚；不擅自改身份。员工 rate 从旧比例表复制，身份迁移后清空旧会话。
- 全部公开 POST 也保留 CSRF 要求：R2 由 GET setup/status 响应头与短时签名匿名 Cookie 引导，登录后使用会话 CSRF。本轮只写契约，不假装已校验。
- 密码创建/修改沿用旧规则 10–128 字符；所有 ID 沿用字符串，店铺状态 active/inactive。店铺 PATCH 字段省略不修改，显式 null 拒绝，已修正 OpenAPI 与运行时的一致性。

## 3. 五项完成标准的实际输出

### 3.1 全套测试

```text
backend\.venv\Scripts\python.exe -m pytest backend/tests -q
268 passed, 49 skipped, 1 warning, 12 subtests passed in 232.14s (0:03:52)
```

退出码 0。268 = 175 legacy + 14 migrations + 67 contract + 9 core + 3 OpenAPI。
唯一警告是预装 Starlette 对 httpx TestClient 的弃用提示；按本轮依赖限制未安装 httpx2。

### 3.2 导出与契约检查

```text
backend\.venv\Scripts\python.exe scripts/export_openapi.py
Exported 25 paths to backend/openapi/m1.json

OpenAPI validated: 25 paths / 29 operations; email=0; role=manager|employee; 13 required error codes present
```

### 3.3 禁用调用扫描

当前 PowerShell 的 Select-String 没有 -Recurse 参数（实际参数检查返回 False），采用等价命令：

```powershell
Get-ChildItem -LiteralPath backend/app -Recurse -File -Filter '*.py' |
  Select-String -Pattern 'eval\(|exec\('
```

实际无输出，匹配数 0。

### 3.4 写入范围

```text
git status --short
?? .gitattributes
?? README.md
?? backend/
?? scripts/
```

对全部 untracked 路径另做白名单检查，通过。未改 docs、.orchestration 或 .gitignore。

### 3.5 启动冒烟

```text
backend\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --port 8765
INFO:     Application startup complete.
INFO:     Uvicorn running on http://127.0.0.1:8765
GET /api/v1/health -> 200 {"status":"ok"}
uvicorn process stopped: True
```

启动前检查端口空闲；只停止本次创建的进程。

## 4. 台账与旧测试对比

详细台账：`tests/legacy/CHANGES.md`。

| 执行位置 | 实际结果 |
| --- | --- |
| 旧目录原地（禁字节码/pytest cache） | 175 passed, 12 subtests passed in 270.78s |
| 新 legacy 目录单独运行 | 175 passed, 12 subtests passed in 265.31s |

测试使用系统临时目录；未在旧目录新增测试临时文件。逐文件仅 `test_portal_accounts.py` 两处定位、`test_portal_backup.py` 一处定位调整；未改任何断言、数据或业务口径。

最终独立校验：43/43 个相关源文件 SHA-256 未变，18/18 业务模块与来源字节相同。清单：`legacy_harness/source-sha256.json`。

## 5. 风险、未决问题与后续边界

- 本轮满足 R1，不代表完成 R2：认证/权限/CSRF 真实性校验、会话吊销、限流及业务写入仍待实现，49 条骨架不得当作已验证的安全行为。
- 已有未登记版本的真实 portal 数据库需要后续离线导入工具先备份、体检和采纳 baseline；不能直接按空库运行 0001。非法/重复旧姓名需在迁移副本中明确处理。
- 旧夹具继续保留旧业务口径，与新 API/新 schema 隔离；M5 结束移除。
- 无阻塞本轮交付的未决点。匿名 CSRF 引导、未配置默认值 NULL、密码长度沿用旧规则已写入契约，供总控审查；未触碰真实数据或新增依赖。

独立审查覆盖核心/迁移与接口契约。唯一发现的店铺 PATCH null 契约问题已补失败测试后修复，并重新导出和全套验证。
