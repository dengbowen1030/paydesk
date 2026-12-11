# M4 R2 前端实施计划

基线：contract-m4 / f8dcb90；仅写 frontend，保持后端契约原字节。

- [x] 完整阅读任务、三份核心文档和既有前端惯例，核对六页契约。
- [x] 生成 M4 类型，加入接口客户端、安全整数边界与作用域隔离提交。
- [x] 实现核对、公式、算薪、奖惩、店长工资、员工工资六页及独立 Hook。
- [x] 激活导航和入口，保留角色硬隔离与同角色切号卸载保护。
- [x] 验证受控输入、版本冲突、旧请求乱序、幂等重试、stale 禁公布与隐私裁剪。
- [x] 全量 Vitest 和构建通过，日志保留在 .local/m4-r2-*。

约定：公式错误仅展示后端 message；M4 金额输入与响应均拒绝非安全整数，不展示失真数字。

## 完成记录

- `npx vitest run`：exit 0，14 files / 93 tests passed；M4 专项新增 23 项。
- `npm run build`：exit 0（包含 `tsc --noEmit` 和 Vite）；依赖纯注释提示及大块体积提示不影响构建。
- 日志：`.local/m4-r2-vitest.log`、`.local/m4-r2-build.log`。
- 关键验证：跨店草稿不丢、后台凭证更新不能盲确认、主动刷新跨班次乱序隔离、公式防抖旧结果丢弃、网络/5xx 原 body/version/requestId 重试、金额安全整数边界、stale 禁公布、归零只撤销、付款金额/未来日期拦截、员工隐私投影、同角色切号清工资和晚到响应、手机筛选唯一标签关联。
- M3 凭证/业务保存成功同步失效 M4 核对/算薪/月结缓存，既有 M3 工作流测试新增链路断言。
- m4.json SHA-256 仍为 `EB48AC5D65A017B489564A09ACC8E1D95354C9721F77C65ED0C8B7369DF4839F`，未修改后端契约。
- 本轮全部修改在 frontend；无安装新依赖、无提交/tag/push。真实前后端连通与双视口浏览器验收留给 R5。

## 修改文件分组

- 类型/API：`package.json`、`src/api/{schema.d.ts,client.ts,m4.ts}`。
- 路由与入口：`src/App.tsx`、`src/config/navigation.ts`、`src/layouts/EmployeeShell.tsx`、`src/pages/employee/EmployeeHomePage.tsx`、`src/pages/employer/EmployerOverviewPage.tsx`。
- 共享视图与逻辑：`src/components/pay/PayShared.tsx`、`src/features/pay/{shared.ts,useM4Mutation.ts}`。
- 数据 Hook：`src/features/reviews/useEmployerReviewsData.ts`、`src/features/formulas/useEmployerFormulasData.ts`、`src/features/payroll/useEmployerPayrollData.ts`、`src/features/adjustments/useEmployerAdjustmentsData.ts`、`src/features/wages/{useEmployerWagesData.ts,useEmployeeWagesData.ts}`。
- 六页：`src/pages/employer/{EmployerReviewsPage,EmployerFormulasPage,EmployerPayrollPage,EmployerAdjustmentsPage,EmployerWagesPage}.tsx`、`src/pages/employee/EmployeeWagesPage.tsx`。
- 反向失效联动：`src/features/handoff/{useEmployerHandoffData,useEmployeeWorkData,useBusinessEntryEditor}.ts`。
- 测试：`src/__tests__/{m4-hooks,m4-pages,m4-safety}.test.tsx`、`src/__tests__/m3-workflows.test.tsx`、`src/test/m4Fixtures.tsx`。
