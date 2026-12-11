# `.orchestration/` 总控调度归档目录说明

本目录归档 PayDesk 五轮交付的任务卡、计划、审查与验收证据。当前全员 Codex；本机终端为标准入口，CLI 运行时故障沿用用户已授权的内置 Codex 子 Agent。总控不手写业务代码，前后端目录隔离，安全审查只读，测试与真实浏览器验收独立执行。历史文件名中的 agy 等仅表示早期过程，不是当前调度要求。

- `readonly-baseline.sha256`：只读参考程序及真实备份样本共 **113 个文件**的 SHA-256 基线。M5 在最终验收核验一次；只有新改动或明确异常才追加检查，不机械重复未受影响验证。
- `tasks/`：总控派发给本机子 Agent 的分轮次任务卡：
  - **M1**：`M1-R1-codex.md`、`M1-R2-codex.md`、`M1-R2-agy.md`、`M1-R3-security.md`、`M1-R4-codex.md`、`M1-R4-agy.md`、`M1-R4b-agy.md`
  - **M2**：`M2-R1-codex.md`、`M2-R2-codex.md`、`M2-R2-agy.md`、`M2-R2b-agy.md`、`M2-R3-security.md`、`M2-R4-codex.md`、`M2-R4-agy.md`
  - **M3**：`M3-R1-codex.md`、`M3-R2-codex.md`、`M3-R2-agy.md`、`M3-R2b-codex-frontend.md`、`M3-R3-security.md`、`M3-R4-codex.md`、`M3-R4-frontend.md`
- `plans/`：子 Agent 在各轮次生成的实施计划与阶段子报告归档（`M1-R1-plan.md`、`M1-R1-report.md`、`M1-R2-plan.md`、`M1-R2-report.md`、`M2-R1-plan.md`、`M2-R2-plan.md`、`M3-R1-plan.md`、`M3-R2-plan.md`）。
- `reviews/`：每个 Milestone 各轮次的总控审查报告、Codex Security 安全扫描综合报告与真机浏览器双视口验收记录：
  - **M1**：`M1-R1-review.md`、`M1-R3.md`、`M1-R5-acceptance.md`
  - **M2**：`M2-R1-review.md`、`M2-R3.md`、`M2-R4-review.md`、`M2-R5-acceptance.md`
  - **M3**：`M3-R3.md`、`M3-R5-acceptance.md`
- `logs/`（已在 `.gitignore` 忽略）：子 Agent 执行时的原始终端流日志、最终回复副本与本机实测压测报告（如 `M2-bench-report.md`）。

> 新窗口续跑请优先完整阅读 `docs/03-项目交接与续跑总控手册.md`。

M5 用户已于2026-12-03批准连续推进。当前进度见 `M5-control-state.md`，任务卡为 `tasks/M5-*.md`。只由总控本地 commit/tag，不推送远程。
