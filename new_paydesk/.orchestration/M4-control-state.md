> **交接快照（2026-12-03）**：M4已封板，m4-verified=bffa0c7，测试服务已关闭。下一阶段M5尚未启动。此文件下文保留历史执行过程，旧阻塞/待验证段落不代表当前状态；新窗口以docs/03的最新矩阵、M4总结及M5接管提示词为入口。后续纯文档提交不移动m4-verified，HEAD领先该标签是正常情况。
# M4 总控续跑状态

- 用户已明确批准 M4 Round 1→5 连续推进（本会话“开始”），每轮简报；完成M4后才等下一阶段批准。
- 全部改用Codex；总控禁止写业务代码，只派单、读diff、记录审查/验收、启动服务、本地commit/tag。具体编码/扫描/浏览器验收都交Codex子Agent。禁止远程push。
- 项目本地main，开局HEAD=9b0b7c1 m3-verified，但已存在R1未提交实现（原10修改+19未跟踪），不能reset/覆盖重做。
- 三份核心文档已按顺序完整阅读；总控已完整审查R1 SQL、全部schemas/routers、原有文件diff、新测试及40个R2骨架。暂未发现阻断缺陷，仍待独立审查及新复验。
- R1历史日志1391 passed/40 skipped不是本轮新证据。40skip只可在R1阶段保留，R2必须落实行为测试。
- 原两个CLI任务被Codex Desktop升级中断，旧exec会话77102/61563失效，api日志仅到22%、legacy无结果，不得算通过。已经resume原Codex会话，不是重复开工。

## R1原会话（现已停止，运行时恢复后再续跑）

1. 复验：Codex session 01a23b18-a25b-72e0-bd02-1a0377e0b7b1；恢复后的exec session 15002。任务卡 .orchestration/tasks/M4-R1-reverify-codex.md。日志 .orchestration/logs/M4-R1-reverify-resumed.log，最终 .orchestration/logs/M4-R1-reverify.final.md。
2. 只读审查：Codex session 01a23b19-18b5-7932-8fdf-55d2f8dde902；恢复后的exec session 16600。任务卡 .orchestration/tasks/M4-R1-readonly-review.md。日志 .orchestration/logs/M4-R1-readonly-review-resumed.log，最终 .orchestration/logs/M4-R1-readonly-review.final.md。

首次exec沙箱无法联网，已通过require_escalated自动审批按授权启动；子Agent仍分别workspace-write/read-only，不绕过内部沙箱。配置默认gpt-6-astra/ultra。WS超时后HTTPS可恢复，需看日志，不能把进程已启动说成测试已开始。

## 待处理

- R1复验检查发现m1/m2/m3磁盘hash与HEAD blob不同；git ls-files --eol显示i/lf w/crlf attr/text eol=lf，git diff HEAD为空。已让复验Agent二进制比较CRLF→LF内容与HEAD，另以执行前manifest核对原磁盘字节，不修改旧快照。该复验也被运行时故障阻断。
- 113只读基线本会话接管检查0违规；backend虚拟环境3.12.10，M3快照55paths/63operations，M4候选78/88。
- 审查与全量复验通过后写M4-R1-review.md，选择性提交R1业务/测试/任务卡/总控记录并打contract-m4；检查未跟踪文件也进入审查，不只看git diff。
- R2任务卡已写 .orchestration/tasks/M4-R2-backend-codex.md 与 M4-R2-frontend-codex.md，尚未派发。R1通过后并行本机codex exec，前后端隔离；每次用-o日志。后端卡允许至多一个明确文件归属的本机Codex助手。
- R3独立只读安全扫描+总控全量diff审查，R4修复与回归（同问题2轮熔断），R5独立临时数据与1440x900/390x844真实浏览器验收，日志截图/113hash通过才m4-verified。
- 桌面升级后mcp__cua_repl工具被移除。R5需重新核实可用浏览器工具，可由Codex子Agent驱动本地浏览器；不得声称存在旧flash/BROWSER_HOST_FACTS。旧computer-use skill路径已变为 C:/Users/19866/.codex/plugins/cache/openai-bundled/computer-use/26.1123.101703/skills/computer-use/SKILL.md（尚未读取/应用）。

## 最新阻塞与恢复依据

- mcp__cua_repl之后已恢复可见，R5仍未开始。新computer-use技能入口已只读查看，未做UI操作。
- 原resume任务15002/16600已停止；新探针独立终端/后台/no-daemon/桌面配套CLI均报 app runtime provisioning service is unavailable，连Get-Location都不能执行。不是额度耗尽或项目测试失败。
- npm CLI0.172.0，桌面CLI0.173.0-alpha.4.1。doctor提示Windows沙箱初始化不完整/过期；没有更改全局配置/安装/沙箱。不要关沙箱绕过，不照搬doctor输出中当前CLI不支持的旧setup命令。
- 调度脚本 .orchestration/run-codex-task.ps1 仅为任务卡stdin、日志、退出码/时间记录；调用保持-s read-only/workspace-write，无dangerous参数。它尚未验证可完成工作，不要假设launcher exit0就等于Agent任务成功，必须读final内容。
- 用户最新“你可以在终端里面调用codex”已确认，实际一直通过终端调用。需要先恢复本机运行时服务，才能继续授权范围内的Agent工作。
- 总控审查记录 .orchestration/reviews/M4-R1-review.md 状态未封板；R2两张任务卡已准备，尚未启动。没有业务代码修改，没有commit/tag/push。

## 用户重启后再次续跑

- 用户回复“继续”后，新终端Codex只读探针M4-terminal-probe-after-restart.final.md仍在Get-Location阶段返回相同运行时服务不可用错误；不能继续反复要求重启或计作测试通过。
- 已由内置Codex辅助诊断子Agent实际验证：项目目录Get-Location和backend/.venv/Scripts/python.exe --version均exit0（Python3.12.10）。未开展业务实施或测试。
- 已向用户请求将具体执行方式由本机CLI切换为内置Codex子Agent，理由是最初用户明确指定了本机终端调度。此确认仅关乎执行方式，原M4五轮范围已批准。用户回答前不启动依赖该切换的开发/测试/扫描。

## 最新授权：已切换内置 Codex 子 Agent

- 用户明确回复：允许切换内置 Codex 子 Agent，继续 M4（推荐）。不再调用故障CLI，全部工作仍为Codex，总控不写业务代码，前后端隔离，安全审查严格只读。
- 活跃任务 /root/m4_r1_verify：只验证、完整复跑api+legacy与契约/只读基线，日志m4-r1-native-*；/root/m4_r1_review：独立只读复审R1；/root/codex_cli_diagnostics：仅浏览器工具准备检查，无业务验收。
- 两张R2任务卡已顶部追加最新执行方式覆盖，不派生子Agent，由总控统一分配槽位。R1通过后依次收尾commit/tag，再派R2前后端。
- 内置只读复审已完成：无可确认P0/P1/P2，见M4-R1-independent-review.md。新验证日志前缀backend/.pytest_cache/m4-r1-native-20261203T092902Z-，api/legacy真实运行中。历史3契约CRLF归一化与HEAD一致、原磁盘hash与开局manifest一致；113只读文件零违规。全manifest中的docs02/03差异为总控已授权注记，已明确排除并让验证Agent追加允许路径复核日志。
- 浏览器准备检查已通过：Chrome独立空白标签实测1440x900与390x844准确，截图接口可用，已恢复并关闭测试标签；R5业务验收尚未开展。
- R1最新API1216passed/40skip、legacy175passed/12subtests，均exit0，总控已核对日志。准予contract-m4归档，未开始R2业务。40skip只属于R2骨架，不能计M4整体完成。
- 已移除本轮新建但不再使用的CLI探针任务卡与调度脚本；历史失败日志保留。后续统一内置Agent执行，不再研究CLI运行时故障。

## 当前执行状态：R1 已封板，R2 三路并行

- R1 已本地提交 `f8dcb90`，标签 `contract-m4`；派发 R2 前工作区干净，未远程推送。上述早期“待验证/待派发/尚无提交”文字均为历史记录，以本节为准。
- `/root/m4_r1_review` 转任后端主工程师：仅 backend/scripts，负责服务、路由、集成测试；不写公式助手独占文件。
- `/root/m4_frontend` 为前端工程师：仅 frontend，六页和对应数据 Hook、类型、测试与构建。
- `/root/m4_r1_verify` 转任公式工程师：仅 `backend/app/services/formula_engine.py` 与 `backend/tests/api/test_m4_formula_engine.py`。接口由后端主工程师约定，禁止改其他文件。
- 总控不写业务代码；各 Agent 不提交、不打标签、不派生、不再调用 CLI。R3 安全审查另由未参与实现的独立 Codex 执行。
- M4 运行时金额全路径限制在 JavaScript 安全整数分值范围 ±9007199254740991，前端同步拒绝非安全整数；旧契约结构保持冻结，禁止静默截断或丢分。
- R2 交付门槛：40 个骨架变为真实行为测试；全量后端/旧回归、前端测试/构建通过，契约与只读资产不变。完成后进入 R3，再按最多两次打回处理缺陷，最终进行真实双视口验收。
- 公式助手已交付：专属测试 195 passed/0 failed/0 skipped，实际旧 JS ROUND 与最终 round2 对照 2754 项零差异，两个只读 JS 原哈希不变。总控核读证据 `backend/.pytest_cache/m4-r2-formula-20261203T100243Z-{pytest,legacy-oracle,source-check}.log`。这不是 M5 全历史账本对账通过。
- `/root/m4_r1_verify` 当前转做 `.orchestration/tasks/M4-R5-fixtures.md`，仅独占 `scripts/seed_m4_browser.py` 与 `.local/m4-r5-*`。仅提前准备隔离的 M1–M3 前置，不启动浏览器、不预完成 M4 操作、不代表进入 R5。
- 总控过程审查记录在 `.orchestration/reviews/M4-R2-review-notes.md`；已向前后端反馈表单/凭证版本、异步跨对象、重复快照、移动筛选 ID、月结金额一致性等问题，待最终修复与测试证据。当前仍为 R2 开发与联测阶段。

## 最新：R2 已交付，准备提交与 R3 最终补审

- 前后端均已停止改动。前端 93 测试/build0、自动类型655317字节重生成完全一致；后端全API1484通过，随后最新M4集合739通过和最后月结/验收集合65通过（有重叠，不可相加）；legacy175通过/12子测试。证据已由总控读取，见 M4-R2-review.md。
- 稳定后端最后版本将在 R4 再做一次完整 API 回归，消除长跑中 M4 专属修订的版本疑问；旧 M1–M3/legacy 未再改变。
- 独立 /root/m4_security 已完成预审，仅确认 R3-P2-01 月结确认弹窗意图、R3-P2-02 跨标签纯查薪身份同步。完整记录 M4-R3-preaudit.md；待 R2 提交后补审最终差异再正式出 R3 报告。
- R4 前端第1次定点修复卡已准备 M4-R4-frontend.md，尚未派发，严格最多两次打回。
- R5 隔离目录：`.local/m4-r5-20261203T101124Z-54e202`，前置2026-12-02，合成凭据在 credentials.json；服务未启动，M4核心状态仍空。启动命令须带 --no-proxy-headers。

## 最新归档：R2 完成，R3 正式补审中

- R2 本地提交 `9d6d203`，提交后工作区干净。总控已向用户汇报 Round 2 完成；没有打 m4-verified。
- 独立安全 Agent 正对最终提交补审，仍严格只读。正式报告完成后派发 R4 修复卡，不重复申请许可。
- `/root/m4_final_verify` 正对固定后端版本跑完整 API，证据前缀 `backend/.pytest_cache/m4-r4-api-final-20261203T103303Z`。无后端写入并发；前端修复不影响本次后端基线。
- `/root/m4_browser` 已完成只读验收准备，未打开浏览器或执行业务。R4通过后由总控启动独立服务并正式派发。

## 最新：R3 完成，R4 第1次修复中

- 正式独立报告 `M4-R3.md` 绑定 `9d6d203`：确认P0=0/P1=0/P2=2，范围和限制已写明。
- `/root/m4_frontend` 已正式接收 R4 第1次两项定向修复，仅frontend；增加真实失败测试、修复、全vitest/build，再由独立安全Agent复审。额外要求同身份焦点核实不能清空未提交表单。
- 最终后端全API仍由 `/root/m4_final_verify` 运行；R5等待R4证据齐全，不提前业务验收。

## 最新：R4 完成，准备 R5 真机验收

- 后端固定版本1492 passed/0fail/0skip，legacy175/12子测试；前端第1次定点修复23项专项、全量116项与build/diffcheck均exit0。
- 独立安全最终复审已通过，两项原P2关闭，无新增实质阻塞；R4报告已归档。本轮没有第2次打回。
- R5任务卡已补充准确竞态触发限制：全局关闭焦点自动重取，不能把回焦点当月结详情自动刷新；真实双标签切号仍必须执行。服务尚未启动，总控将加载独立环境并启动自己拥有的两个服务，然后正式派browser Agent。

## R5 服务与验收已启动

- R4 本地提交 `be40606`，启动服务前工作区干净。
- 独立数据目录 `.local/m4-r5-20261203T101124Z-54e202`；UI127.0.0.1:5173，backend127.0.0.1:8000；dev、单worker、--no-proxy-headers。
- 本次拥有的进程：Python launcher30792、实际uvicorn13572（本次stderr启动日志与18:57:15时间印证，WMI不可用）、Vite32676。记录 `services.json`，启动命令exec会话10433。结束只关闭本次拥有的进程，不能杀无关服务。
- `/root/m4_browser` 已接正式验收，读取合成凭据，通过当前CUA操作，截图/记录只落隔离目录browser。不得用API/数据库写入代替核心UI操作；任何未执行精确竞态如实说明。
- R5尚未完成，不打m4-verified；总控仍只派单/读证据/控制本地服务，不写业务代码。

## R5 当前环境阻塞（未开展业务验收）

- `/root/m4_browser` 实际启动时发现 CUA browsers=[]；Chrome 启动后停在个人资料选择页，全屏 isaac-ng.exe 遮挡，工具明确拦截点击。一次 Raise 仍被遮挡。IAB不可用，没有可连接tab或takeover API。Agent已停止UI输入，没有执行M4业务操作。
- 总控已通过异步问题请用户暂时切离游戏全屏并打开Chrome常用个人资料，等待“浏览器已就绪”。这是当前浏览器连接前置，不是重新申请M4开发权限；不要重复请求CLI转派。
- R5核心项目均NOT_RUN，无验收截图，不得打m4-verified。R1~R4已本地提交保存，当前业务基线be40606。
- 两个隔离服务仍运行，待用户就绪可直接继续。如用户要求稍后/暂停，再关闭本次拥有的进程并记录恢复方式。

## 用户已恢复浏览器，R5 继续

用户明确回复“浏览器已就绪，继续验收”，已通知 `/root/m4_browser` 重新连接并继续实际验收。此前NOT_RUN记录是环境阻塞时的快照，最终结果待实际执行后更新。业务基线be40606，文档归档HEAD46d34d8，隔离服务未停。

## R5 首个实际缺陷与并行验收

- 核对、公式版本/试算、甲1360冻结与周表同步、丙1000冻结/公布已真实通过电脑端；截图01~18已留，尚不代表整个R5通过。
- R5-P2-01 同身份新标签首次初始化误报切号，实际截图19；前端第1次修复已派，先仅测试复现，不改产品以免HMR打断UI。浏览器重新连接继续补差流程，修好后必须回测。
- 详情见M4-R5-defects.md。R5总验收表待最终证据统一更新，不因部分通过打m4-verified。

## R5 新标签修复已过自动与独立复审，恢复浏览器

- R5-P2-01根因StrictMode重复初始化已确认；仅AuthContext合并在途初始化，client不变。前端31专项/118全量/build/diffcheck均通过，独立安全小差异复审放行。
- 浏览器当前安全点为“丙1000已公布、+100撤销、+200仍未公布、200奖金刚作废，待归零刷新”。恢复后先新标签/重载回测修复，再完成归零、发放、负差额、手机与真双标签切号。
- 实际HMR干扰已记入M4-R5-defects.md，不能混淆为产品缺陷或重复业务动作；目前无其他源码编辑任务运行。

## 最终状态：M4 五轮完成并收口

- 用户最新指示“不要过度审查检验，基本功能逻辑完成就好”，已停止追加非核心检查。M4核心链路、六页双视口、员工隐私及双标签只读切号已PASS。
- 原始浏览器简报/完整报告在隔离browser目录；57张原始截图留档，39/41无效缩略图明确排除；辅助×28px、精确竞态未人工控制、末次p→div仅自动验证均如实记录。正式报告M4-R5-acceptance.md已更新。
- R5新标签误报已真实回测关闭；最后DOM容器语义修复已由前端完成，118全量/build通过。backend两处只删EOF空行，无业务/测试语义变化。
- 浏览器仅关闭自建A/B验收标签并恢复临时视口，未动用户原有标签；总控核对本次启动时间后已关闭13572/30792/32676三个自有进程，services.json记录关闭时间。临时数据与截图保留用于追溯。
- 本地最终提交并打m4-verified，无远程推送。M5尚未开始，不自动扩展任务。总控未写业务代码。
