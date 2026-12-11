# M4 Round 1 总控接管审查记录（审查与新回归通过）

## 范围与结论

2026-12-03，用户已批准M4五轮连续推进，全部Codex接管，并追加批准使用内置Codex子Agent。总控已逐项读取现有R1的SQL迁移、五组路由、六个schemas、全部已跟踪文件diff、新增契约/模型测试与40项R2骨架。独立只读复审无可确认P0/P1/P2，本轮全量回归已完成，准予本地提交并锁定contract-m4。

新增迁移保持旧表定义，新建6表/16命名索引。501占位路由属于R1预期。旧测试修改核对了M4版本/迁移版本更新与旧契约对照，新增错误码之外继续逐字段比对旧operation/schema/security。公开金额整数分，员工工资项目仅month/totalAmountCents/lastPublishedAt；40项skip明确属于R2待实现行为，不得带到最终封板。

## 已有证据与限制

- 接管时HEAD=main/9b0b7c1/m3-verified，工作树含10个已跟踪修改、19个未跟踪文件（不含本轮总控新增任务卡）。
- 历史R1报告1391 passed/40 skipped并非本次复验结果。
- 本次复验Codex已开始api/legacy全量，但桌面更新中断：api仅到22%，legacy未产出完成结果，不能计通过。
- git ls-files --eol：历史m1/m2/m3是i/lf w/crlf attr/text eol=lf，git diff HEAD为空。原字节hash与Git blob差异符合换行差异，最终二进制归一化及开局manifest对照仍待复验Agent完成；不改写历史契约来消除hash差异。
- 接管时113项只读文件hash零违规，Python3.12.10；实时M4 OpenAPI与m4.json结构一致是中断前复验日志中的已完成检查。

## 执行环境阻塞（不是业务测试失败）

更新后恢复原会话、新建终端会话、独立后台、--no-daemon以及已安装桌面配套CLI只读探针，均无法执行Get-Location，返回：

`Failed to create unified exec process: app runtime provisioning service is unavailable; refusing helper fallback`

默认npm CLI为0.172.0，桌面配套CLI为0.173.0-alpha.4.1。官方doctor报告sandbox provisioning incomplete/outdated；其建议的旧sandbox setup命令不在当前桌面CLI帮助中，不应照搬执行，更不能关闭沙箱或尝试未支持的helper回退。只读探针报告在.orchestration/logs/M4-terminal-probe-*.final.md，脱敏doctor报告为M4-codex-doctor.json。

## 恢复后顺序

先用codex exec -s read-only确认终端可执行，再恢复R1复验和独立审查；读取完整新日志、修正真实问题后本地提交/tag。随后按已写R2前后端任务卡并行执行，继续R3→R5，不重复请求M4范围批准。

## 最新执行结果（覆盖上述中断时状态）

本机CLI仍故障，用户明确批准改用内置Codex子Agent，已成功完成新验证。总控已读取完整测试汇总和退出码。

- API全量：1216 passed、40 skipped、1既有Starlette/httpx弃用警告，exit0，422.65秒。
- legacy全量：175 passed、12 subtests passed、0 skipped，exit0，316.54秒。
- 合计1391 passed、40个仅M4-R2骨架skip、0失败。日志分别backend/.pytest_cache/m4-r1-native-20261203T092902Z-api.log与-legacy.log。
- 实时OpenAPI与m4.json结构一致，78路径/88操作；历史m1/m2/m3的工作树原SHA256匹配开局manifest，CRLF转LF后bytes与HEAD完全一致，git diff HEAD为空。
- 113项受保护文件0违规；git diff --check通过。
- 开局292项manifest仅docs02/03有总控获授权的分工注记，其他290项原字节一致。保留最初报告此差异的exit1日志，追加manifest-authorized.log记录允许路径复核exit0，没有覆盖失败证据。
- 独立复审见M4-R1-independent-review.md。R2必须将40项skip全部落实真实行为测试，业务接口目前501是R1预期，不能视为M4整体完成。
- 前端接续检查提出int64超JS安全整数的精度风险：在R2实行完整M4金额运行时安全边界和前端拒绝策略，已同步后端/前端/R3任务卡及设计文档；不修改已封板M1–M3共享类型，不把未来校验宣称已实现。公式错误位置由message表达，前端不猜details字段。此为R2明确交付门槛，不阻断R1结构契约锁定。
