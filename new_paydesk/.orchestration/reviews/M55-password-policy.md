# 全员新密码最低8位与本地员工入口

日期：2026-12-06。用户要求店长和员工的密码至少8位，并提供一个员工账号和新的启动命令。

## 实现

- 新设密码统一8～128字符，原文处理、不裁剪；包含注册与确认、首位店长预建、店长手工创建两种角色、两角色本人改密及确认。
- 前端集中使用 `passwordSchema` 和最小/最大长度常量，提示同步；后端共用 `Password` schema，旧兼容注册与改密入口同步。
- 随机初始密码和重置密码继续使用既有长随机值；不批量修改已有账号密码。登录及原密码输入保留兼容。
- 当前 `backend/openapi/m55.json` 和前端生成类型同步；冻结 `m1`～`m5` 未改。

## 验证

- 后端目录：`.\.venv\Scripts\python.exe -m pytest tests/api/test_password_policy.py tests/api/test_contracts.py tests/api/test_m1_r2.py tests/api/test_registration_r4.py tests/api/test_openapi_export.py -q`，141项通过，退出码0；session76881，最终chunk `e41c08`，56.84秒。
- 后端目录：`.\.venv\Scripts\python.exe -m pytest tests/legacy/test_portal_accounts.py tests/legacy/test_portal_account_settings.py -q`，16项及2个子测试通过，退出码0；session82373，最终chunk `4acaac`，27.20秒。
- 前端目录：`npm.cmd run gen:api` 后执行 `npm.cmd test -- src/__tests__/password-policy.test.tsx src/__tests__/m55-entry-home.test.tsx src/pages/employer/__tests__/m1-r4b-controlled-forms.test.tsx`，3文件16项通过，退出码0，chunk `b2f8fc`。
- 前端目录：`npm.cmd run build`，包含TypeScript检查及Vite构建，退出码0；session42987，最终chunk `4d6701`。测试与构建原始输出保留在子代理工具历史，未另存文本日志。
- 7位拒绝、8位接受、128/129边界、两角色设置/修改、随机重置、原文及旧密码兼容有相关回归。独立只读差异审查通过；运行时OpenAPI与m55快照相等（chunk `5055ee`，退出码0）。

## 员工预览账号与启动数据

复用 `.local/m55-typography/data/paydesk.sqlite3` 中已审核员工“小禾”，该库及其来源均有 `synthetic=true` 标记。未创建重复账号，也未更改任何密码。凭据仅保存在已有忽略目录及向用户的本次回复，不写入Git。

独立验证明确指定该数据库，通过真实TestClient路由依次完成 `/setup/status`、携带匿名CSRF登录、`/auth/me`、携带会话CSRF退出，四步均200，角色employee、状态approved。测试会话已退出，无常驻服务。证据：`.local/m55-typography/employee-login-verification.json`；不将此记为浏览器验证。

启动时设置 `PAYDESK_ENV=dev`、`PAYDESK_DATA_DIR` 为上述data目录、`PAYDESK_DB_PATH` 为该sqlite文件；后端以单worker监听127.0.0.1:8000，前端 `VITE_BASE_PATH=/`、Vite监听127.0.0.1:5173。不得把这份合成预览库用作正式账库。
