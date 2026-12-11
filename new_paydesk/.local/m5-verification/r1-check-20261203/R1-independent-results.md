# M5 R1 独立验证结果

日期：2026-12-03。结论：本轮增量迁移、契约与授权骨架通过；业务仍待R2实现。

## 实际执行

| 检查 | 结果 | 原始证据 |
| --- | --- | --- |
| `test_m5_contracts.py`、`test_openapi.py`、`test_openapi_export.py`、`test_migrations.py` | 157 passed；50.18s；退出0 | `pytest.log`、`pytest-result.json` |
| 29个店长操作的真实会话/员工/匿名及必要CSRF检查，内部备份有效/错误本地token | 107次请求通过；匿名401、员工403、有效店长501；缺CSRF403；内部正确token501、错误token403 | `skeleton.log`、`skeleton-results.json`、`skeleton-command.json` |
| 新OpenAPI授权声明 | 30个新操作检查通过；29个有会话安全声明，全部店长写操作和敏感导出有必填CSRF；内部入口声明独立token | `skeleton-results.json` |
| 手工来源最后调整的定点验证 | 7项通过；manual空原档元数据可入库、伪造原档拒绝、JSON缺原档元数据拒绝；外键、nullable响应、导出一致 | `manual-origin.log`、`manual-origin-results.json`、`manual-origin-command.json` |
| 最后描述文字变更后的契约定版核对 | 当前OpenAPI与m5.json相同；103路径/118操作；旧m1～m4 SHA均不变；退出0 | `final-contract.json` |

使用的唯一Python解释器是 `backend/.venv/Scripts/python.exe`。pytest从 `backend/` 工作目录执行：

```powershell
.\.venv\Scripts\python.exe -m pytest tests/api/test_m5_contracts.py tests/api/test_openapi.py tests/api/test_openapi_export.py tests/api/test_migrations.py -q --basetemp <本记录目录>/pytest-temp -o cache_dir=<本记录目录>/pytest-cache
```

一次性探针脚本在上级目录 `check_r1_skeleton.py` 和 `check_r1_manual_origin.py`，只供本次R1证据，不加入永久业务测试。原始日志中只有依赖自身的Starlette/httpx弃用提示，不影响通过结果，也未据此扩展依赖升级工作。

## 授权与边界核对

- finance和legacy路由在router级实施session+manager依赖，backups逐端点实施同样依赖；实际探针覆盖所有29个店长操作，而非只观察页面入口。
- JSON原档与完整ZIP下载使用POST+CSRF；diagnostics虽只读，同样校验CSRF。
- JSON预览用真实multipart文件字段进入501；恢复预览用application/zip原始请求体进入501。未用空JSON冒充两类上传。
- internal/backups不依赖登录Cookie，按实际连接loopback和内部令牌授权；选择测试已确认伪造代理IP头不获准。
- 未启动网络服务，TestClient与SQLite均位于本记录目录中的独立合成数据目录。没有导入真实JSON，没有操作生产数据，没有修改业务文件，没有提交。
- 原始107次骨架检查之后只做了已明确发生变化的manual来源约束和最终导出一致性检查，未重复157项。

## 冻结契约

最终 `m5.json` SHA-256：`1916116634CA968F093758C7C3DB4F89C3496F232213E68A7EEA411025628B41`。

旧四份哈希与R1开始记录完全一致，详见 `final-contract.json` 和上级 `r1-baseline.json`。

## 尚未验证且不能宣称完成

经营/历史/备份业务当前是501骨架；真实样本零分差、防重复业务、备份恢复一致性和双视口UI属于后续轮次。上传专用限额和恢复流式落盘在R2接入，本轮实际仍受现行1MiB限制，不把这一点当成流式恢复已完成。

验证执行员按总控指令在此结束R1，不自动进入R2验证。
