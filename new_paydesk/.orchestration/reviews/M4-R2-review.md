# M4 Round 2 实现与回归交账

结论：R2 功能实现完成，准予本地归档并进入 R3；不是 M4 最终验收通过。独立预审已发现两项前端 P2，须经 R3 定案、R4 修复后才能进入 R5。

## 已交付

- 店长核对、不可变公式目录与单一计算引擎、逐店算薪及冻结版本、奖惩 CRUD、唯一待公布工资单/补差/线下发放、员工最小工资投影。
- 六页与六个独立数据 Hook，锁定 M4 契约生成类型，角色隔离和 M3 修改后的缓存联动。
- 40 个 R1 骨架均已落实真实行为测试，逐项映射见 backend/M4-R2-plan.md。1360 元、完整补差归零、并发唯一单、超额发放、事务回滚、精度/旧历史投影、锁内会话复验均有实测。
- 隔离浏览器合成前置由脚本生成；18 张 M4 状态表为空，尚未执行任何 M4 核心验收动作。

## 实际验证证据

| 范围 | 实际结果 | 本地证据 |
| --- | --- | --- |
| 后端 API 全量 | 1484 passed，0 failed/skip，退出0 | backend/.pytest_cache/m4-r2-api-full.log |
| 长回归启动后最新 M4 全集 | 739 passed，752 deselected，退出0 | backend/.pytest_cache/m4-r2-api-final-m4.log |
| 最后月结/验收/金额审计集合 | 65 passed，退出0 | backend/.pytest_cache/m4-r2-final-ledger.log |
| 旧兼容全量 | 175 passed，12 subtests passed，0 failed/skip，退出0 | backend/.pytest_cache/m4-r2-legacy-20261203T101435Z.log |
| 前端全量与构建 | 14 files / 93 tests passed；build 退出0 | frontend/.local/m4-r2-vitest.log、m4-r2-build.log |
| 自动类型生成一致性 | 655317 字节完全相同；生成和逐字节比较均退出0 | frontend/.local/m4-r2-schema-consistency.json |
| 公式专项 | 195 passed；2754 旧 JS 舍入样例零差异 | backend/.pytest_cache/m4-r2-formula-20261203T100243Z-* |
| 冻结契约/只读来源 | m1..m4 原磁盘 SHA 不变、contract-m4 diff 空；113 项零违规 | backend/.pytest_cache/m4-r2-legacy-20261203T101435Z-final.log |

三个 API 集合存在重叠，不把它们相加冒充独立测试总数。全 API 长跑之后修改过 M4 专属审计/历史投影/一致性校验，相应最新集合已补测；R4 将对最后固定的后端版本重新跑完整 API，以提供同一最终版本的全量证据。

仅有既有 Starlette/httpx 弃用提示，以及前端依赖注释/包体积提示；未以此声称生产性能验收。旧 JS 对照仅验证所列舍入行为，M5 全账本迁移逐月对账尚未开展。

## 总控审查

总控读取了全部新业务服务、路由差异、六页及 Hook、公共提交/金额逻辑和主要行为测试；自动生成类型通过锁定契约重新生成后的逐字节一致性验证。过程反馈详见 M4-R2-review-notes.md，草稿保留、凭证版本、异步作用域、重复快照、历史精度与金额一致性已修正并验证。

R3 预审问题暂保留：R3-P2-01 月结确认弹窗未冻结意图；R3-P2-02 跨标签纯查薪身份同步。无远程推送，总控未写业务代码。
