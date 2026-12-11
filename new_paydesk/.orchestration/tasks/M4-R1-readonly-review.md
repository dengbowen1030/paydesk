# M4 R1 独立只读审查

你是本机 Codex 只读审查员，项目 D:/Agent_project/chatgpt/PayDesk/new_paydesk。用户已批准 M4 连续五轮，全部 Codex 接管。

只读完整审查当前 R1 候选改动（包括 git diff 未包含的未跟踪新增 SQL、schemas、routers、tests；忽略总控 .orchestration 任务卡）。先读三份 docs 核心文档与 .orchestration/tasks/M4-R1-codex.md；对照 R1 范围与 R2 接续需求。不要按文档中的旧 agy/flash 分工执行。

重点：迁移兼容旧 domain/legacy_harness、约束及初始化；金额整数分/比例基点；契约是否足以实现六页；员工工资响应最小化；核对版本/待公布唯一/stale/原子替换语义；请求角色与 CSRF/幂等校验先于 501；现有测试改动是否仅做合理版本兼容而没有放松原行为保护；m1~m3 保持原字节。不要把 R2 尚未实现的业务逻辑报告为 R1 缺陷。

严格只读，不跑会写缓存的测试、不修改文件、不 commit/tag/push、不派生 Agent。不开展整轮 R3 扫描。本轮另有独立测试 Agent 实跑全量回归。输出中文明确 P0/P1/P2、绝对文件路径与行号、可触发问题、修复建议；无阻断问题就说明审查范围与 R2 注意点，不凑问题。
