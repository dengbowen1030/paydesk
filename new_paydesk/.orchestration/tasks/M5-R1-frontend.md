# M5 R1 前端接入分析（只读）

阅读三份 docs 事实文档，检查现有路由、API、Hook与UI结构，为 daily-ledgers、expenses、profit-reports、import、backups 五页提出最小完整接口需求与实施文件清单，发给总控和 backend_contract。此阶段只读，不写文件、不提交；不要提前大改页面。

后续前端仅 frontend/ 可写。必须保留 React18/Tailwind/shadcn/ui/Lucide/ECharts，复用22个组件，不引入第二UI库，不用 alert/confirm/prompt 或裸 select。每页独立 useXxxData.ts，API、CSRF、幂等和状态在Hook，视图只组装。金额精确字符串/整数分工具，禁 parseFloat*100；安全整数校验。useSubmitIntent只依赖稳定resetIntent和具体ID/版本，不能将整个对象放useEffect依赖。写按钮loading+disabled，Skeleton/EmptyState/Sonner/ConfirmActionDialog。slate浅色财务风；emerald成功、rose支出危险、amber待处理、slate历史。金额数字tabular-nums，表格数字表头与内容右对齐。手机<768单列无横向溢出、主按钮≥44px、筛选底部Sheet；桌面≥1024保留240px导航与右侧Sheet/居中Dialog。角色及用户切换清状态。M5.5才做Figma重设计。

业务边界：缺流水非零、空白非已完成、历史公布付款未知；利润扣应发；导入体检确认、冲突/修订与原档下载；备份/恢复/诊断分入口，异地未配置如实展示。不要虚构成功状态。
