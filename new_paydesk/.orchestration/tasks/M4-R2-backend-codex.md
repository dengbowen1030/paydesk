# M4 Round 2：后端完整实现（全部 Codex 接管）

> 最新执行方式：用户已明确批准因本机CLI运行时故障改用内置Codex子Agent。以下“本机Codex”均改为当前内置Codex执行，不再调用codex exec。禁止派生Agent，需拆分工作请通知总控安排空闲槽位。原有目录、权限、测试、禁止提交规则保持不变。

用户已批准 M4 R1→R5 连续推进。你是本机后端 Codex；总控只派单与审查，不写业务代码。项目 D:/Agent_project/chatgpt/PayDesk/new_paydesk。与前端 Codex 并行，严格只写 backend/ 与 scripts/。禁止 commit/tag/push、禁止改 frontend/docs/.orchestration、只读参考目录与旧备份样本；本地 main，不另建 worktree。不得修改 backend/legacy_harness、既有迁移 0001..0006 与 m1..m4.json 已锁契约；若发现契约阻塞先报告总控，不自行扩接口。只用 backend/.venv/Scripts/python.exe（3.12.10）。

## 阅读与工作方式

完整读 docs/01、02、03 三份核心文档（文档中旧 agy/Gemini/flash 分工由用户最新全 Codex 指令覆盖）、backend/openapi/m4.json、R1 任务卡与 backend/M4-R1-plan.md、40 项 backend/tests/api/test_m4_r2_skeleton.py。复用现有 services、core、M3 鉴权/版本/审计/幂等；参考旧 domain/review,payroll,settlement，保持 legacy 175 项回归。用 writing-plans、test-driven-development、systematic-debugging（需要时）、verification-before-completion；用户已批准不需再次停下等设计批准，不按技能默认创建分支/worktree。不得用无关云栈、eval/exec 或前端第二引擎。

先在 backend/M4-R2-plan.md 写简洁模块计划与 40 场景落点，再持续实现直到后端全部完成。不要只交计划。只在必要技术问题时用 Context7。你可通过本机 codex exec 派至多一个明确文件归属的 Codex 子 Agent（不能改 frontend，共享文件由你统一整合），不得使用其他模型服务；不需要分工时自己执行。每个阶段更新 backend/M4-R2-plan.md，便于总控读取。连接/权限/额度阻塞须如实报告，禁止伪造完成。

## 必交业务

**封板前补充的精度门槛**：共享Cents/SignedCents的结构范围仍为int64，不改已封板M1–M3类型。M4运行时必须把所有输入、精确计算结果、累计汇总、旧数据投影、嵌套历史和返回金额限制在JavaScript安全整数范围（有符号分±9007199254740991，非负分0..该值），任一越界明确422 VALIDATION_ERROR（公式计算可用FORMULA_INVALID），写事务整体回滚；禁止截断、钳位或先转float。增加边界值/越界1分/多项累计越界/历史嵌套越界测试。前端会拒绝不安全整数，但不能以此替代后端防护。错误位置由message清楚描述，保持details现有结构，不擅自新增位置字段契约。

1. 核对：按日门店就绪度；逐店草稿/确认；确认必须双凭证与金额齐全，读取最新 proofVersions 校验旧图；乐观版本锁内复验；逐笔业务确认/退回与审计；M3 修订自动 pending 的既有联动继续有效。核对历史旧元金额要投影为整数分，不能透传旧 JSON 浮点。
2. 公式：单一后端递归下降 AST，Decimal，全别名/运算/比较/ROUND/MIN/MAX/ABS/IF，除零返回0，禁 eval；限制长度、token/节点数量、深度、数值规模与 ROUND 精度，防长链/巨数绕过；日常 ROUND_HALF_UP，历史 LEGACY_JS_ROUND（-1.125→-1.12，日常→-1.13）；新建/复制不可变递增版本、默认切换、默认禁归档；试算与正式算薪共用引擎。试算只需 CSRF 无幂等头，且无业务写入。
3. 按 (shift_id,shop_id) 逐店计薪：全部店铺已核对且目标归属业务 confirmed 才能生成；默认继承员工→分店→全局，投流分店班次→全局；允许逐店覆盖/选公式；只追加冻结各店明细与版本，旧快照仅 latest 指针可变化。员工/店铺/默认公式变更不篡改、不误标已有冻结结果；凭证/业务修改及显式输入修改必须脏提示且禁止旧依据结算。真实周排班 wageDisplay 回显总额与 stale，保留原三字段。标准算例136000分，负工资保留，业务按目标班/店归集，不能把代录算两次。
4. 奖惩：完整新增/编辑/软作废、四类型两性质、正整数分、归属店员工日期、冻结姓名快照、历史铁锁、版本/审计；编辑换员工或月份必须同时正确影响旧/新月份的来源与脏状态。
5. 月结：同人同月未公布未撤销单最多1份。stale 是该待公布单的过期判定，仍占用部分唯一索引，不得把它作为脱离唯一约束的新队列。来源 hash 覆盖有效快照、奖惩及必要就绪依据；来源金额相同但记录变了也需判脏。首次 original，公布后本金与快照永久冻结；上游变更不能自动插单。刷新必须在同一 write_lock+BEGIN IMMEDIATE 事务中验证 sourceHash/latestRevision/expectedPendingId/version，撤销旧单，再按与最近公布 target 的 diff 新建唯一 pending；diff=0只撤旧不生成0元补差。未就绪/缺失/过期班次不得确认或公布。不要把累计差额单相加误当最新目标额。正差额、负差额、不同月份/跨夜归属、停用员工历史均正确。
6. 发放：仅已公布正数单、正金额、不得超过剩余额度，分次/单笔软作废都有版本、审计、幂等与并发保护；负补差待回收，禁负向或向负单发放；日期按北京时间。已公布冻结不能被发放操作重写工资金额。
7. 员工 GET /wages 只查本人已公布月汇总，每项仅 month/totalAmountCents/lastPublishedAt；未公布、他人记录、公式/比例/班次/奖惩/发放明细一概不出现，身份变化与停用按现有规则处理。

全部15个状态变更接口复用逻辑幂等、锁内会话复验、事务回滚；不要在锁内作昂贵解析/无界操作。保留 CSRF、角色、数据权限、整数金额和审计脱敏。旧 domain 与 diagnostics 兼容，已公布 wages 投影与总账一致。

## 测试与交账

将40项 R2 skip 骨架改成真正行为测试（可迁往专门文件并明确逐项映射，不能仅删 skip/删测试/改成空断言），覆盖缺图/旧版本、公式边界与两舍入、1360算例、快照冻结/脏状态、奖惩跨月改归属、完整1000→+100→改200旧单stale→刷新+200→作废归零无0单、并发双确认/超额发放、所有写重放/异意图拒绝、员工隐私。R1的501断言应升级为实现后的有效业务断言，保留角色/CSRF/传输契约边界，不用大范围跳过规避。

全量 backend/tests 必须实跑0失败，M4核心场景0跳过；可核对目录后并行api/legacy，日志存 backend/.pytest_cache/m4-r2-*.log。git diff --check、历史契约字节不变、只读113项零违规。无需重复跑已通过且没有相关变化的测试。最终报告真实命令、退出码与数量、关键用例、修改文件和残留风险；不 commit/tag。
