# M1 · Round 1 总控审查结论（通过并锁定契约 `contract-m1`）

- **审查人**：项目总控大脑（Gemini 4 Carbon High）
- **审查对象**：Codex M1-R1 交付物（FastAPI 骨架、旧版 18 模块与 20 套测试搬迁、`0001/0002` SQL 迁移、M1 OpenAPI 接口契约与 49 条 R2 测试骨架）
- **审查结论**：**PASS（无 P0/P1 阻断项，准予锁定契约 `contract-m1` 并进入 Round 2）**

## 1. 独立复核实测记录

1. **只读目录防篡改核验**：对比开局记录的 113 个只读文件（`本地工资计算器/` + 真实备份 JSON）SHA-256 基线，`violations = 0`；18 个 `backend/app/domain/*.py` 与原模块逐字节一致。
2. **测试套件独立复跑**：
   - 旧版 HTTP 回归夹具：`175 passed, 12 subtests passed`（仅 2 个测试文件共 3 处路径机械调整，已核对 `CHANGES.md`）。
   - 新核心/契约/迁移测试：`93 passed, 49 skipped`（覆盖 4 条 SQLite PRAGMA、写锁与 `BEGIN IMMEDIATE`、`0001/0002` 双向完整性与外键校验、姓名冲突回滚、全部 25 个路径契约模型）。
3. **7 条红线与安全基线检查**：
   - `backend/openapi/m1.json` 共 25 个路径 / 29 个操作，`email` 出现次数 = `0`，`Role` 枚举严格仅 `manager | employee`；
   - 金额全部采用整数分（`Cents`），提成全部采用整数基点（`RateBp` `0..10000`），JSON 全部 `camelCase`；
   - `RequestValidationError` 已剥离原始输入回显，杜绝校验失败响应回传明文密码；
   - 公开写接口（初始化店长/注册/登录）已明确采用 `GET /api/v1/setup/status` 签发 `paydesk_preauth` HttpOnly Cookie + `X-CSRF-Token` 响应头的匿名 CSRF 引导机制；
   - `backend/app/` 下 `eval(` / `exec(` 扫描命中数 = `0`；`requirements.txt` 无任何禁用云栈依赖。

## 2. 交接给 Round 2 的注意事项（非阻断工程项）
- **R2 后端（Codex）**：`backend/tests/conftest.py` 当前默认将 `basetemp` 指向 `backend/.pytest_cache/tmp-*`，在跨沙箱/宿主用户直接执行 `pytest` 时可能因 Windows 目录 ACL 报 `PermissionError`。要求在 R2 中增加目录可写探测，不可写时自动回退至 `tempfile.gettempdir()`。同时密码校验需兼容旧版 `portal/server.py` 的 `salt:digest`（PBKDF2-SHA256, 600,000 次迭代）格式，确保后续离线导入旧 `.db` 时原密码无缝可用。
- **R2 前端（AGY Gemini Carbon）**：严格从锁定的 `backend/openapi/m1.json` 生成 TypeScript 类型，并在 `api/client.ts` 中完整对接 `GET /api/v1/setup/status` 的匿名 `X-CSRF-Token` 引导头与登录后的会话 `csrfToken`。
