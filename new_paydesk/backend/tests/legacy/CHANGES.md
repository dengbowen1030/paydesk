# M1-R1 旧测试机械搬迁台账

来源：`D:/Agent_project/chatgpt/PayDesk/本地工资计算器/tests/test_portal_*.py`。
目标：`backend/tests/legacy/`。本轮共 20 个测试文件、175 个测试函数；未修改任何断言、业务数据、权限或财务口径。

依据：PRD v1.2 §1.1、§4 M1；系统设计 v1.2 §1.1、§7 M1；任务卡 §4.2 要求保留真实 HTTP 集成测试并仅机械调整路径。以下每一行均适用该依据。

| 文件 | 用例数 | 类型 | 每一处改动 |
| --- | ---: | --- | --- |
| `test_portal_account_settings.py` | 6 | 机械 | 原文件逐字节复制，无内容改动。 |
| `test_portal_accounts.py` | 8 | 机械 | 第 13 行 `sys.path`：`parents[1] / 'portal'` → `parents[2] / 'app' / 'domain'`；第 14 行 server 定位：`parents[1] / 'portal' / 'server.py'` → `parents[2] / 'legacy_harness' / 'server.py'`。 |
| `test_portal_backup.py` | 5 | 机械 | 第 11 行 `sys.path`：`parents[1] / 'portal'` → `parents[2] / 'app' / 'domain'`。 |
| `test_portal_backup_http.py` | 4 | 机械 | 原文件逐字节复制，无内容改动。 |
| `test_portal_business.py` | 8 | 机械 | 原文件逐字节复制，无内容改动。 |
| `test_portal_chat.py` | 11 | 机械 | 原文件逐字节复制，无内容改动。 |
| `test_portal_diagnostics.py` | 7 | 机械 | 原文件逐字节复制，无内容改动。 |
| `test_portal_exchanges.py` | 15 | 机械 | 原文件逐字节复制，无内容改动。 |
| `test_portal_finance.py` | 19 | 机械 | 原文件逐字节复制，无内容改动。 |
| `test_portal_grabbing.py` | 12 | 机械 | 原文件逐字节复制，无内容改动。 |
| `test_portal_handoff.py` | 7 | 机械 | 原文件逐字节复制，无内容改动。 |
| `test_portal_history.py` | 6 | 机械 | 原文件逐字节复制，无内容改动。 |
| `test_portal_history_roster.py` | 6 | 机械 | 原文件逐字节复制，无内容改动。 |
| `test_portal_legacy.py` | 7 | 机械 | 原文件逐字节复制，无内容改动。 |
| `test_portal_manual_shifts.py` | 6 | 机械 | 原文件逐字节复制，无内容改动。 |
| `test_portal_payroll.py` | 14 | 机械 | 原文件逐字节复制，无内容改动。 |
| `test_portal_proofs.py` | 6 | 机械 | 原文件逐字节复制，无内容改动。 |
| `test_portal_review.py` | 7 | 机械 | 原文件逐字节复制，无内容改动。 |
| `test_portal_scheduling.py` | 9 | 机械 | 原文件逐字节复制，无内容改动。 |
| `test_portal_settlement.py` | 12 | 机械 | 原文件逐字节复制，无内容改动。 |
| **合计** | **175** | **只有机械改动** | **2 个测试文件，共 3 处路径替换。** |

## 夹具配套路径调整

- `legacy_harness/server.py`：将 `Path` 导入移到旧业务模块导入之前，添加 `sys.path` 指向 `app/domain/`；原有 3 处 `ROOT.parent` 静态根定位改为 `ROOT / 'legacy_static'`。业务逻辑与 SQL 未改。
- `app/domain/*.py`：18 个模块逐字节复制，内容未改。
- `legacy_harness/index.html` ← 旧 `portal/index.html`，供 `/portal/` 测试。
- `legacy_harness/legacy_static/index.html` ← 旧根 `index.html`，供 `/legacy/` 测试。
- `legacy_harness/legacy_static/assets/js/app.js` ← 旧 `assets/js/app.js`，供 `/legacy/assets/js/app.js` 测试。
- 上述三个静态文件逐字节复制；完整旧前端不属于本轮迁移范围。

## 验证方法

旧测试不强制写 `.test-tmp`，数据库、图片和备份均使用系统临时目录，因此可在旧位置安全运行。原地基线禁用字节码与 pytest 缓存，不在旧目录生成文件：

```powershell
$env:PYTHONDONTWRITEBYTECODE = '1'
backend/.venv/Scripts/python.exe -B -m pytest 'D:/Agent_project/chatgpt/PayDesk/本地工资计算器/tests' -q -p no:cacheprovider --confcutdir='D:/Agent_project/chatgpt/PayDesk/本地工资计算器/tests'
```

先只复制测试并调整路径，运行 `test_portal_accounts.py`，实际观察到新 `legacy_harness/server.py` 尚不存在导致 `FileNotFoundError`；再复制夹具并运行全套。

实际运行结果（两次均退出码 0）：

```text
原位置：175 passed, 12 subtests passed in 270.78s (0:04:30)
新位置：175 passed, 12 subtests passed in 265.31s (0:04:25)
```

新位置命令：`backend/.venv/Scripts/python.exe -B -m pytest backend/tests/legacy -q`。

20 文件的静态测试函数计数、原位置实际用例数、新位置实际用例数均为 **175**；pytest 另统计的 **12 subtests** 也一致。
独立比对确认 18 个业务模块和 18 个未改测试保持逐字节相同；20 个测试去除上述 3 处定位语句后 AST 完全相同。
原地基线完成后再次校验，43 个相关源文件 SHA-256 无变化；清单位于 `../../legacy_harness/source-sha256.json`。


## M2-R4 跨月自然日滚动时钟固定补充（2026-12-01）

| 文件 | 用例 | 类型 | 改动说明 |
| --- | --- | --- | --- |
| `test_portal_finance.py` | `test_annual_monthly_equivalence_no_double_count_and_incomplete_year` | 时钟固定（非业务改动） | 原用例编写于 2026-11，依赖实时自然日使 2026-12 处于 `future=True`；进入 2026-12-01 后实时时钟跨入 12 月。通过 `@patch.object(finance.scheduling, 'today_beijing', return_value='2026-11-30')` 固定原断言时钟，并额外补充 `2026-12-01` 跨月边界断言，未修改任何财务计算或接口口径。 |
