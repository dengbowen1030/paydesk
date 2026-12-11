# M4 Round 2：前端六页完整实现（Codex 专职，限定 frontend/）

> 最新执行方式：用户已明确批准因本机CLI运行时故障改用内置Codex子Agent。以下“本机Codex”改为当前内置Codex执行，不再调用codex exec；目录隔离、全部质量门槛与禁止提交规则不变。

用户已批准 M4 五轮连续推进，全部 Codex 接管，不调用 agy/Gemini/flash。你是本机前端 Codex，项目 D:/Agent_project/chatgpt/PayDesk/new_paydesk。与后端并行，严格只写 frontend/，可只读 backend/openapi/m4.json 和文档；不改 backend/scripts/docs/.orchestration，不 commit/tag/push，不创建 worktree。不触碰只读参考目录与旧备份样本。

完整阅读 docs/01、02、03 与 backend/openapi/m4.json、现有 src/api、src/features、src/layouts 和页面。按已批准方案直接实现，不重复要求设计批准。可使用 writing-plans、test-driven-development、verification-before-completion，故障用 systematic-debugging；实际技术问题再用 Context7。计划放 frontend/M4-R2-plan.md 并更新进度。不能只交计划，必须六页全部可操作并完成测试构建。不要派生其他 Agent。

## 任务与交互闭环

**封板前补充**：后端将在M4运行时对所有金额施加Number.MAX_SAFE_INTEGER范围限制，包含计算/汇总/历史投影。前端仍必须在请求与响应边界检查金额Number.isSafeInteger，越界明确报错且不展示/累计，不能对已失真的JSON数字继续处理；输入元先按十进制字符串精确转分。不要引入第二套大数金额JSON协议。公式错误只展示后端message（后端负责写明位置），不能猜details.position等未约定字段。针对安全整数边界加入有意义测试。

- 基于锁定 m4.json 用项目已有 openapi-typescript 方式生成类型，维护 typed API 客户端；所有金额/枚举/乐观锁/requestId严格按契约，不能猜后端新字段或自加接口。
- 六页正式路由：/employer/reviews、/employer/formulas、/employer/payroll、/employer/adjustments、/employer/wages、/employee/wages；激活导航/快捷入口，角色硬隔离与同角色切号卸载锁保留。
- 核对页：日期与门店筛选、班次就绪度、上下班鉴权凭证原图查看、起止金额录入、逐店保存草稿/确认、业务逐笔确认/退回与历史。提交proofVersions来自用户所看到的版本；冲突提示刷新重看，不能自动用新版本替换后盲提交。缺图未核提示清楚。
- 公式页：公式版本列表、新建/复制、默认切换、归档、变量/函数提示；表达式与测试参数输入后防抖调用 POST /formulas/evaluate，取消/忽略乱序旧请求。预览只由后端算，不自建解析器、不本地模仿运算；负值与错误定位清晰。默认公式不能归档，历史版本不能覆盖。
- 算薪页：日期/门店筛选、逐店源数据与未就绪原因、提成/投流继承来源、各店参数覆盖与选公式、预览/冻结快照/历史、总额/stale；生成提交sourceHash/latestRevision/shopInputVersions，版本过期必须刷新，冻结结果不能被默认变更覆盖。
- 奖惩页：月份/店/员工筛选，四类型、奖金/扣款、金额、日期、备注，新增/编辑/软作废/历史；版本和原因随提交；作废/历史铁锁限制如实反映。
- 店长工资页：月概览、员工明细、班次快照/奖惩、待公布/过期/公布/撤销记录；确认或刷新待公布单、公布、取消；stale硬禁公布且解释刷新；差额为0的结果要提示旧单已撤销不新增。已公布正单可分次发放、查看记录与单笔作废，超额/负单/未来日期禁止。刷新按expectedPendingId/version及sourceHash/latestRevision提交；员工月份切换后不得残留另一人的表单和提交意图。
- 员工工资页：只展示本人已公布月份、总额与公布时间；空态清楚，绝不展示店长明细、公式、提成、奖惩、支付流水。

## 每次前端任务卡强制内联规范

1. React18+TS+Vite+Tailwind+shadcn/ui+Lucide 固定栈，复用现有22组件，禁第二UI库、原生alert/confirm/prompt及小写裸select。
2. Light财务风：bg-slate-50；白卡 border-slate-200 shadow-sm rounded-lg；主按钮slate-900。emerald用于奖金/通过/核对/公布，rose用于扣款/负工资/stale/危险，amber待处理，slate历史/只读/撤销。不用大渐变霓虹。
3. 金额/比例/日期时间/版本数字均tabular-nums，金额表头和单元格text-right。元转分只用parseYuanToCents或精确字符串/整数工具，禁parseFloat*100。复用MoneyText/RateText。
4. 手机<768单列卡片，无页面横向滚动；主要按钮/底部Tab热区≥44px；筛选底部Sheet。电脑≥1024沿用240px导航与右侧Sheet/居中Dialog。六页都要手机可操作。
5. 加载Skeleton、空态EmptyState、Sonner反馈、危险操作ConfirmActionDialog。提交Loading+disabled，网络/5xx重试同一逻辑意图复用requestId；切对象/用户必须清旧意图，不能重放到另一对象。
6. useSubmitIntent表单的useEffect禁止依赖整个submitIntent对象；解构稳定resetIntent，仅依赖具体对象ID/版本等稳定值，防打字后输入被清空。
7. 每页独立 src/features/<domain>/useXxxData.ts；所有API/状态/提交/校准/防抖在Hook，页面tsx只组装视图。不把Hooks嵌在JSX或组件函数中，不把API请求藏进视图。

## 验证

测试必须覆盖有意义的表单输入不丢、金额转换、旧图冲突/旧请求乱序、逻辑幂等重试、stale禁公布、员工裁剪视图/角色切换、六页基本交互。基于既有测试习惯，不写只镜像实现的空测试。实跑 npx vitest run 与 npm run build（含tsc）0错误，日志放 frontend/.local/m4-r2-* 或现有忽略缓存目录。后端并行可能暂时501，测试应mock契约且最终由R5实网验收；不得据此省略功能。

最终中文报告实际修改文件、测试/构建命令退出码、关键交互覆盖、后端衔接问题；保持 m4.json 原字节，遇契约问题报告总控，不擅自改后端或伪造结果。不commit/tag。
