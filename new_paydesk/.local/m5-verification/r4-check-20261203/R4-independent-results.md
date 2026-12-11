# M5 R4 独立必要验证结果

任务日期：2026-12-03；基于 R3 归档 `3bf3281` 后本轮三项修复及前端回执显示修复。已等 legacy、frontend 明确停写后执行。业务代码与真实源只读，所有执行记录和隔离库位于本目录；未提交、未打标签。

结论：本轮必要独立验证通过。没有发现需要再改的产品失败；未重做 M4、未重跑未变前端整套。此结论不含 R5 真实浏览器双视口验收。

## 实际执行与证据

每个下列执行均由 `run_logged.py` 保存 `<名称>.command.json`（完整 argv、cwd、退出码、耗时）和 `<名称>.log`（原始 stdout/stderr），所有执行退出码均为 0。

| 名称 | 实际检查与结果 | 主要结果文件 |
| --- | --- | --- |
| backend-m5 | 指定 venv 一次运行六个 `test_m5*.py`，87 passed，66.04 秒；包括 R4 新增 11 个参数化检查 | `backend-m5.log`、`backend-m5.command.json` |
| real-reconciliation | 一次真实原档与旧 JS oracle 对账：733 班次、67 人月、16 店月，0 分差 | `real-reconciliation.json`、`real-reconciliation.log` |
| real-import-readonly | 对前项新库独立 SQLite `mode=ro` / `query_only` 检查，通过 | `real-import-readonly-result.json` |
| types-generate | 本地 Node/openapi-typescript 从冻结 m5 生成临时 TS，未改正式源码 | `generated-schema.d.ts`、`types-generate.log` |
| contracts | m1～m5 冻结 SHA 不变；运行 OpenAPI 排除 description/summary 后结构一致，103 路径/118 操作；临时 TS 与正式 TS 内容一致 | `contracts-result.json`、`runtime-openapi.json` |
| assets | 最后一次按 readonly-baseline.sha256 核 113 项，113 项全部未变；本轮仅执行一次，可供 R5 引用 | `assets-result.json`、`assets.log` |

后端命令（项目根目录执行）：

```text
backend/.venv/Scripts/python.exe -m pytest backend/tests/api/test_m5_backups.py backend/tests/api/test_m5_backup_trigger.py backend/tests/api/test_m5_contracts.py backend/tests/api/test_m5_finance_runtime.py backend/tests/api/test_m5_legacy_runtime.py backend/tests/api/test_m5_portal_migration.py -q -rA --basetemp .local/m5-verification/r4-check-20261203/pytest-tmp
```

| 用例文件 | 通过数 | 本轮相关覆盖 |
| --- | ---: | --- |
| test_m5_backups.py | 17 | 完整包/原档/manifest、会话剔除、并发图片、恢复校验与维护切换、只读诊断、异地增量/失败、容量和保留策略 |
| test_m5_backup_trigger.py | 6 | 固定意图等待完成、失败/超时非零、不输出内部令牌 |
| test_m5_contracts.py | 19 | 员工拒绝、敏感 POST CSRF、非精确/越界分拒绝、手工来源、内部真实连接校验与迁移约束 |
| test_m5_finance_runtime.py | 12 | 精确金额、业务去重、流水作废恢复、缺失非零、未来累计、应发工资扣一次、来源/镜像版本与原档 |
| test_m5_legacy_runtime.py | 19 | 原档/防重复、显式修订、空白未来、M4 补差不改已公布快照、R4 冲突/回执/精度 |
| test_m5_portal_migration.py | 14 | 真实旧初始化结构、库/图片迁移、只读源、原子失败、CLI 与 WAL/journal 拒绝 |

日志中 2 个 warning 为现有 TestClient/httpx 弃用提示和故意构造重复 manifest 的 ZIP 测试提示；异地失败用例的异常日志也是该拒绝路径预期输出，整组退出 0。没有为这些提示追加依赖更新或扩大测试。

## 三项修复与跨域关键结果

- 历史最终业务键：跨备份 A 移到 unchanged B，分别验证两种记录顺序；导入/手工修订移到新排班；财务来源移到已有历史/现行镜像，全部拒绝并整体回滚。用例同时比较来源、版本、镜像、审计、幂等与账号表状态，原档字节仍可原样下载。
- 初始密码：首次成功响应仍可用于登录；持久导入回执不保留密码。同 requestId 重试不重建账号；模拟旧版含密码回执后再回放，也返回并更新为脱敏回执，提示去人员管理重置。审计无初始密码。真实样本的 3 条幂等回执也独立检出 0 个非空初始密码值。
- 精度：共同 yuan helper 对不能无损转为旧浮点元的安全整数分拒绝；正常值继续通过。七模块新增/修订拒绝后库整体不变。奖惩 HTTP 接口先由 M4 较小金额上限拒绝；额外服务层用例验证即使此前执行了镜像 UPDATE，也被事务整体回滚。
- 备份一致性：真实红图已入库，压缩数据库时并发上传蓝图；第二备份请求返回忙。临时恢复内容只含快照时的一张图，引用/哈希一致；从恢复目录另开独立 TestClient 应用，真实只读诊断接口返回 ok、fileCount=1。原档覆盖由同组 full snapshot 与异地重组恢复用例验证，未另加并发压测。
- 同次小样本打印锁持有约 0.047 秒、恢复预检约 0.062 秒，仅是本机合成数据，不作为生产容量性能指标。

并发图片→临时恢复→新应用诊断的具体已运行用例是 `backend/tests/api/test_m5_backups.py::test_upload_during_backup_and_restore_are_consistent`。原档完整包证据是同文件的 `test_full_snapshot_originals_sessions_and_read_only_diagnostics`；异地原档重组恢复证据是 `test_offsite_incremental_objects_can_form_valid_recovery_package`。均包含在这次 87 项中，没有额外重跑。

M5 三个运行路由文件没有残留 501 字面状态，五页实际组件均在 App 路由接入；静态补充为 `runtime-wiring-static.json`，与上述实际运行用例结合使用，不冒充逐页面真实浏览器证据。

## 真实样本独立对账

已审读 `scripts/verify_legacy_json.py`：Node 在只读旧程序根目录读取 utils/schema/formula/store/calc 与 report.js，report 捕获点仅在内存替换，不改旧文件；新侧逐班取持久化 calculated_cents，人月/店月基于新库实际服务查询聚合。因此这不是双方共用新计算函数的自比。

独立目标库：

```text
.local/m5-verification/r4-check-20261203/legacy-verify-aa90211be00d47ee85cdec8bbf87a277/paydesk.sqlite3
```

原档/归档 SHA-256 均为 `59bfd50bd31f9cff7696aff68491052b9769e51a31c4a9305095911119b48936`，原件未变。库内 2 店、12 用户（隔离验证店长 + 导入 11 人）、1 批次；来源 733 班次、202 日流水、40 奖惩、10 收支、6 月抽成，共 991 条来源与 991 个初始版本。班次输入 193 不完整、540 有录入；这两种输入分类均不代表实际完成或付款。

独立只读核库另确认：0 个重复有效业务键，0 工资单，0 付款记录，11 月日流水 0，SQLite integrity_check 为 ok，外键异常 0。班次范围仍为 2026-05-16～12-06，流水范围仍为 2026-05-15～10-31。重复提交同份导入没有增账。

此对账仅证明“同份备份按旧程序计算”零分差，不证明缺失流水完整，也不证明文件未保存的实际历史发薪。

## 前端证据与范围边界

按总控最新指令及用户不重复检查偏好，本轮未再独立跑前端。作者 R4 两项真实组件用例通过，覆盖首次密码显隐/有效 CSV，以及同 requestId 的 500 重试脱敏回执不显示伪密码/空 CSV；已读取 `frontend/.local/m5-r4-receipt-tests.log`。作者本轮 TypeScript/生产构建通过，日志 `frontend/.local/m5-r4-receipt-build.log`。

原全站证据为 R2 整轮 130 通过、2 个旧固定日期用例失败，随后固定测试时钟后对应文件 23 通过；不表述为一次 132 全绿。未变前端不重复运行。页面清单素材已补回执密码重试行为。

R5 仍需真正 1440×900、390×844 浏览器验收；此处没有启动浏览器，也没有宣告 M5 最终通过或打 m5-verified。所有服务交互使用隔离 TestClient/独立临时库，无生产数据库或外部异地目标配置变更。
