# 旧 HTTP 回归夹具

此目录只供 `backend/tests/legacy/` 验证旧代码搬迁，不接入 FastAPI 的 `/api/v1`。旧角色、邮箱、权限与金额响应口径保持原状；M1 新契约位于 `app/schemas/`。

- `server.py` 来自旧 `portal/server.py`，仅调整模块与静态夹具的文件定位。
- 18 个业务模块位于 `app/domain/`，本轮逐字节复制。
- `index.html`、`legacy_static/index.html`、`legacy_static/assets/js/app.js` 为原测试实际请求的三个静态文件，逐字节复制；没有搬迁完整旧前端。
- `source-sha256.json` 记录搬迁前 43 个相关源文件的 SHA-256，用于确认旧参考目录未变。
- 旧测试启动随机回环端口，数据库、图片和备份位于系统 `TemporaryDirectory`，测试结束即清理。

每个 Milestone 按需将相应模块接入新 API 并补齐对应测试。M5 保留 `legacy_harness/` 与旧兼容资产；后续范围以根目录 `docs/` 三份事实文档为准，不因 M5 完成自动删除。

```powershell
backend\.venv\Scripts\python.exe -m pytest backend/tests/legacy -q
```

逐文件测试变更与基线对照见 `../tests/legacy/CHANGES.md`。
