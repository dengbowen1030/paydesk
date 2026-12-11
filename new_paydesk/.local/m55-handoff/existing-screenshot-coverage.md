# M5.5 既有截图覆盖表

本轮新增截图 **0**。以下只读整理 M4/M5 旧验收图，全部未编辑；不是31页新截图交付。主包是否采用仍待用户/总控决定。

候选 **28张**，覆盖 **14/31路由**，缺图 **17路由**；M4 16张，M5 12张。合成可见画面 17张，内部限制 11张。

| 路由 | 页面 | 状态 | 桌面图 | 手机图 |
|---|---|---|---:|---:|
| /setup | 首次初始化 | missing | 0 | 0 |
| /login | 账号登录 | missing | 0 | 0 |
| /register | 新员工注册 | missing | 0 | 0 |
| /account-status | 账号审核状态 | missing | 0 | 0 |
| /employee | 员工首页 | existing-only | 0 | 1 |
| /employee/grab | 三轮抢班中心 | missing | 0 | 0 |
| /employee/schedules | 我的排班与调班 | missing | 0 | 0 |
| /employee/work | 当班工作台 | missing | 0 | 0 |
| /employee/chat | 分店业务群聊 | missing | 0 | 0 |
| /employee/wages | 我的月度工资 | existing-only | 1 | 1 |
| /employee/account | 员工账号设置 | missing | 0 | 0 |
| /employer | 老板总览首页 | missing | 0 | 0 |
| /employer/schedules | 实时查班与排班周表 | existing-only | 1 | 0 |
| /employer/grab-plans | 三轮抢班管理 | missing | 0 | 0 |
| /employer/shift-changes | 退转换班记录 | missing | 0 | 0 |
| /employer/handoff | 当班记录全店查阅 | missing | 0 | 0 |
| /employer/chat | 店长分店群聊 | missing | 0 | 0 |
| /employer/reviews | 店长核对工作台 | existing-only | 1 | 1 |
| /employer/formulas | 自定义计算公式 | existing-only | 1 | 1 |
| /employer/payroll | 工资核算草稿 | existing-only | 1 | 1 |
| /employer/adjustments | 奖惩记录 | existing-only | 1 | 3 |
| /employer/wages | 月度工资结算发放 | existing-only | 1 | 1 |
| /employer/daily-ledgers | 每日经营流水 | existing-only | 1 | 1 |
| /employer/expenses | 其他收支 | existing-only | 1 | 1 |
| /employer/profit-reports | 月度年度利润报表 | existing-only | 1 | 1 |
| /employer/shops | 店铺与班次管理 | missing | 0 | 0 |
| /employer/staff | 员工与店长管理 | existing-only | 1 | 0 |
| /employer/account | 店长账号设置 | missing | 0 | 0 |
| /employer/import | 旧版迁移与手工补录 | existing-only | 1 | 1 |
| /employer/backups | 数据备份与完整性诊断 | existing-only | 2 | 1 |
| /employer/audit-logs | 操作审计日志 | missing | 0 | 0 |

## 候选索引

| ID | 路由 | 阶段 | 数据类型 | DOM视口 | JPEG像素 | 状态 |
|---|---|---|---|---|---|---|
| m4-05-cross-shop-reviews-complete | /employer/reviews | M4 | synthetic | 1440×900 | 1425×2426 | 合成两店核对就绪，长页 |
| m4-42-mobile-proof | /employer/reviews | M4 | synthetic | 390×844 | 375×812 | 凭证放大层 |
| m4-13-formula-versions | /employer/formulas | M4 | synthetic | 1440×900 | 1425×1422 | 合成公式版本列表，长页 |
| m4-43-mobile-formulas | /employer/formulas | M4 | synthetic | 390×844 | 375×812 | 公式列表与操作入口 |
| m4-14-payroll-1360-frozen | /employer/payroll | M4 | synthetic | 1440×900 | 1425×2351 | 合成跨店1360冻结结果，长页 |
| m4-46-mobile-payroll | /employer/payroll | M4 | synthetic | 390×844 | 375×812 | 合成班次工资与冻结状态 |
| m4-16-weekly-wage-display | /employer/schedules | M4 | synthetic | 1440×900 | 1425×891 | 合成排班、打卡与工资投影 |
| m4-25-adjustment-voided | /employer/adjustments | M4 | synthetic | 1440×900 | 1425×891 | 合成200奖金作废记录 |
| m4-36-mobile-adjustments | /employer/adjustments | M4 | synthetic | 390×844 | 375×1360 | 合成奖惩记录，长页 |
| m4-37-mobile-continuous-form | /employer/adjustments | M4 | synthetic | 390×844 | 375×812 | 未提交表单，金额和原因输入保留 |
| m4-38-mobile-manager-navigation | /employer/adjustments | M4 | synthetic | 390×844 | 375×812 | 奖惩页打开导航；M5在当时尚为导航占位标签 |
| m4-18-original-1000-published | /employer/wages | M4 | synthetic | 1440×900 | 1425×1518 | 合成1000首单已公布，长页 |
| m4-40-mobile-frozen-confirmation | /employer/wages | M4 | synthetic | 390×844 | 375×812 | 固定金额确认弹窗，仅查看后取消 |
| m4-48-mobile-employee-950 | /employee/wages | M4 | synthetic | 390×844 | 390×844 | 合成950已公布工资汇总 |
| m4-50-desktop-employee-950 | /employee/wages | M4 | synthetic | 1440×900 | 1440×900 | 合成950已公布工资汇总 |
| m4-49-employee-manager-route-blocked | /employee | M4 | synthetic | 390×844 | 375×812 | 员工首页，开放计划和调班待办空态 |
| m5-06-october-historical-calendar | /employer/daily-ledgers | M5 | real-history | 1440×900 | 1425×891 | 真实旧账10月日历及金额卡片 |
| m5-12-mobile-ledger-year-calendar | /employer/daily-ledgers | M5 | real-history | 390×844 | 375×812 | 全年日历顶部未录月份；本图不是全年的完整画面 |
| m5-08-other-expense-created | /employer/expenses | M5 | mixed | 1440×900 | 1425×891 | 真实店名下的12.34合成测试支出 |
| m5-13-mobile-other-expense | /employer/expenses | M5 | mixed | 390×844 | 390×844 | 12.34测试支出卡片 |
| m5-22-restored-new-accounting-values | /employer/profit-reports | M5 | mixed | 1440×900 | 1425×891 | 合成新账与旧历史工资混合；恢复后任务状态告警 |
| m5-14-mobile-profit | /employer/profit-reports | M5 | mixed | 390×844 | 375×812 | 缺失数据及历史工资未知提示 |
| m5-23-restored-import-committed | /employer/import | M5 | real-history | 1440×900 | 1425×891 | 真实旧JSON批次已导入，无密码回执 |
| m5-15-mobile-seven-module-form | /employer/import | M5 | real-history | 390×844 | 375×812 | 七模块修订表单顶部，未再次提交 |
| m5-17-backup-created-diagnostic-passed | /employer/backups | M5 | mixed | 1440×900 | 1425×891 | 备份创建卡片、大小和未配置异地状态；页面中段 |
| m5-16-mobile-backup-unconfigured | /employer/backups | M5 | mixed | 390×844 | 375×812 | 异地及通知未配置、容量正常 |
| m5-19-restore-preflight-passed | /employer/backups | M5 | mixed | 1440×900 | 1425×891 | 已校验快照与正式恢复入口，未进入恢复 |
| m5-25-restored-snapshot-after-account-absent | /employer/staff | M5 | synthetic | 1440×900 | 1425×891 | 合成测试员工搜索无结果；恢复后备份任务告警 |

## 使用边界

- `existing-screenshots.json` 包含所有原图仓库相对路径、来源、文件时间依据、视口/像素、缺图和排除原因。
- M4合成数据图可能有当时M5占位导航标记；这些是旧版本状态，不应误当成M5最终导航。
- M5真实历史/混合数据标 `internalOnly=true`，其中手机历史修订图含真实姓名；内部资料不上传Figma。
- M5登录截图经本地读图发现自动填充的姓名/掩码密码，已排除；登录页仍列missing。账号密码回执、故障图、缩略图也不采用。
- 未复制或修改原图、未打开浏览器、未操作数据库、未启动服务。
