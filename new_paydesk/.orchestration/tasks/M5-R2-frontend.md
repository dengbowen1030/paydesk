# M5 R2 前端五页与独立Hook

R1契约冻结后执行，仅frontend/可写，三份docs为准，禁止提交。按m5.json生成类型并更新gen:api，新增五页API/Hook/UI，启用导航/路由，店长工作台备份容量失败告警，敏感下载复用CSRF和身份同步。既有M1～M4页面保留；接口数据不足及时与后端沟通，不用假数据凑成功。返回全站每页路由→角色→Hook→接口→字段/错误/状态映射给总控整理文档。

完成日流水四视图(日表/月/半年/年)与排班联动、CRUD/作废恢复/参考手工标记；其他收支CRUD；月年报表/月抽成/五张ECharts；JSON体检映射冲突确认/批次与原档下载/七模块多格新增修订历史；备份状态/生成下载/原始ZIP恢复预检确认/只读诊断。空白/缺失/未知据实，缺流水不能显示0利润；历史原算法对账值与正式汇总标清。员工权限和切号缓存隔离。

每次任务必须遵守的前端规范：
- React18/Tailwind/shadcn/ui/Lucide/ECharts，复用22个组件；禁止第二UI库、alert/confirm/prompt及裸select。
- 每页独立src/features/<domain>/useXxxData.ts，API/状态/CSRF/version/幂等在Hook，页面只视图。useSubmitIntent仅依赖稳定resetIntent和具体ID/版本，禁止整个对象加入useEffect依赖；网络/5xx重试复用requestId。
- 精确字符串/整数分，parseYuanToCents，禁止parseFloat*100，安全整数校验。全部金额数字tabular-nums，表头与内容数字列右对齐。
- Slate浅色财务风；emerald收入成功、rose支出危险、amber待处理告警、slate历史。写按钮loading+disabled；Skeleton、EmptyState、Sonner、ConfirmActionDialog。
- 手机<768单列无横向溢出，主按钮≥44px，筛选bottom Sheet；桌面≥1024保留240px导航和右侧Sheet/居中Dialog。Figma重构留M5.5。

只做直接相关测试和build：精确金额、缺失/零、预检确认、未知状态、防重复重试、Blob身份保护及实际核心表单。不要反复跑未受影响测试。报告命令输出/退出码、已实现与待接入项。
