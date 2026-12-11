# M4 R1 接管复验（用户已批准 M4 五轮连续推进）

你是本机 Codex 验证工程师。工作目录 D:/Agent_project/chatgpt/PayDesk/new_paydesk。
总控不写业务代码；你只验证当前已有 R1，不实现 R2，不提交/打标签，不修改产品代码或测试。

先读 docs/03-项目交接与续跑总控手册.md 的红线、环境与第七节，以及 .orchestration/tasks/M4-R1-codex.md 和 backend/M4-R1-plan.md。当前 HEAD 是 m3-verified，工作树有完整 R1 候选成果。用户已授权全部用 Codex，不使用 agy/Gemini/flash；不创建 worktree，沿用本地 main；不推送。

使用 superpowers:verification-before-completion（失败时 systematic-debugging）。Python 只用 backend/.venv/Scripts/python.exe 3.12。完整实跑 backend/tests；允许先确认测试目录完整性后将 api 与 legacy 两组并行，各自独立 tmp_path，并保存明确命令、退出码、通过/跳过/失败计数与完整输出到 backend/.pytest_cache/m4-r1-reverify-*.log。不要修改旧测试、降低断言或清理别人文件。确认跳过项仅为 M4-R2 骨架，并列出数量。

额外复验：OpenAPI 实时生成与现有 m4.json 一致（通过契约/导出测试或内存比较，不覆盖旧快照）；m1/m2/m3 与 HEAD 零改动；迁移空库/带数据/重复执行/外键；113 项只读基线；git diff --check。不能把旧日志当本次结果。任何失败报告证据，不自行修复。

可写临时测试数据、缓存及上述验证日志。严禁写 frontend、docs、只读参考目录、旧备份样本。总控可能并行新增 .orchestration 任务卡，不要当成你的越界。最终中文汇报真实结果与需处理问题。不要派生 Agent。
