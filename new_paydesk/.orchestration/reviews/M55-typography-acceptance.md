# 中文排班 / 抢班字体排版：独立浏览器验收

2026-12-06 北京时间约15:40–15:50，`browser_acceptance` 独立验收。仅操作官方 Chrome CUA，不修改业务代码、原数据库、账号或排班。报告只列实际观察结果；自动测试和构建由总控另行记录。

## 环境与结论

最初5173连接被拒，确认原用户服务已退出后，由总控启动 `.local/m55-typography/` 下独立数据库副本及本轮自有服务。原演示数据库未动。总控仅在副本平移测试计划开放时段，以便查看可选/禁用状态；本验收没有抢班、退班或提交其他业务。

新建自己的 Chrome 标签，当前无已登录身份，使用本轮合成员工凭据登录；没有退出用户会话。进入页面前执行 Ctrl+0。四种视口实际测得 `devicePixelRatio=1`、`visualViewport.scale=1`。结束时已恢复视口、关闭自己创建的标签；服务由总控清理。

**结论：排班与抢班页面通过本轮只读字体排版验收。** 三种桌面及390窄屏均未观察到文字垂直裁切、按钮文字重叠、页面级横向溢出。表格保留可读字号并在内部横滚。班次浮层、门店选择和提交按钮的可用/禁用状态仍能正确显示。未发起业务提交，因此不声称验证了提交中的 loading 画面或业务结果。

首张成功取图前，新字体与CSS已应用，01/02明确命名为 intermediate，不伪造 before。后续03–13为最终实现实际截图。

## 字体真实加载与数字

- 排班页和抢班页均重新加载页面，避免将登录页曾使用的品牌字体混入观察。官方 `pageAssets.list()` 两次记录的字体资源均只有 `http://127.0.0.1:5173/fonts/NotoSansSC-VF.woff2`，来源为 `resource / css`；未观察到 Manrope、TTF或外部字体域名请求。
- `document.fonts.status` 实际为 `loaded`，Noto Sans SC 的400/500/600/700中文文本检查均为true。结合已观察到的WOFF2资源及computed font-family，确认本轮不是只凭CSS声明判断字体加载。
- 本地WOFF2实际大小7,783,292字节。浏览器只读沙箱不提供完整FontFaceSet迭代和performance资源接口；改用官方pageAssets资源清单，没有通过其他浏览器框架绕过。
- 员工标题、正文、侧栏品牌、提交按钮以及挂在body下的班次浮层，computed family均为 `"Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif`。品牌实际28px/600，不再使用Manrope。
- 倒计时、轮次时间、剩余额度、日期范围和时间轴刻度，实际 `font-variant-numeric: tabular-nums`。1920视口三轮时间行的y均260，三轮余量行y均288，排列一致。

对应证据：`font-inventory-schedules.json`、`font-inventory-grab.json`、`font-status.json`、`numeric-actual.json`、`tabular-numerals.json`、`portal-typography.json`。`numeric-and-card.json`最早查询的是不存在的utility类，numericMetrics为空；真正数字证据以上述后补的实际类量测为准。

## 实测文字层级与卡片几何

| 对象 | computed字号 / 字重 / 行高 |
|---|---|
| 页面主标题 | 24px / 600 / 32px |
| 抢班计划标题 | 18px / 600 / 26px |
| 可抢班次区标题 | 16px / 600 / 24px |
| 轮次名称 | 14px / 500 / 21px |
| 轮次时间、门店状态 | 12px / 400 / 18px |
| 倒计时、剩余额度 | 20px / 600 / 28px |
| 时间轴卡标题 | 13px / 500 / 18px |
| 时间轴卡第二行 | 12px / 400 / 17px |
| 班次浮层按钮 | 14px / 400 / 21px；右侧状态12px / 400 / 18px |
| 提交按钮 | 14px，实际高40px，scrollHeight=clientHeight=40px |

实际抢班选中卡片外高44px、clientHeight=scrollHeight=42px；两行文字分别高18/17px，未裁切。日期、加号及卡片之间有可见空间，未观察到挤压。源码定义普通行54px、抢班行52px、日期列136px；本报告不把文本节点自身33px宽误当日期列宽，`final-brand-rows.json`中该项只是日期文字自身的矩形，不用于列宽结论。

辅助文字加深为#6f5e7b、禁用按钮采用同紫灰系背景#ede8f3及深色字，实际截图可区分。总控已根据用户明确要求“调整文字颜色、提高浅紫/浅绿背景对比度、区分按钮状态”核实这些改动在授权范围内；主紫色、背景分区和业务结构保留。

## 四种视口

| 视口 | 排班document scrollWidth | 抢班document scrollWidth | 时间轴内部表现 |
|---|---:|---:|---|
| 1366×768 | 1351 | 1351 | 可用991px，内容1120px，表内横滚 |
| 1440×900 | 1440 | 1425 | 排班可用1080px、抢班1065px，内容1120px |
| 1920×1080 | 1920 | 1920 | 内容可完全展开，无需水平滚动 |
| 390×844 | 375 | 375 | 排班可用251px、抢班255px，内容1120px，表内横滚 |

少15px来自浏览器垂直滚动条。四种尺寸均保持相同字体尺寸策略，没有为塞满表格而缩小字号。DOM对main内可见文字叶节点的垂直溢出筛查结果均为空，另逐张查看实际截图，未发现竖向裁切或控件重叠。原有较长门店详情允许水平省略号，不等于竖向裁切；选中后下方详情仍可读。

窄屏轮次卡纵向排列、日期范围及图例自然换行。门店选择区纵向排列，按钮可达，业务说明换行显示；没有整页横向滚动。桌面三轮名称、时间和额度基线一致。

## 只读交互与状态

- 点日期旁“+”打开原班次浮层，四种班次时间/余位可读，浮层继承员工字体tokens。
- 选中早班后，下方显示两家门店及各自余位、同事占位说明。
- 未选门店时“提交抢班”disabled；勾选云杉/青禾后enabled；取消勾选后恢复disabled。只改页面草稿状态，没有点击提交。
- 手机视口下复核一次勾选，页面自动滚到门店区；标题、两店状态、已选提示和提交按钮完整可见。
- 禁用按钮实际背景rgb(237,232,243)、文字rgb(111,94,123)，按钮没有降低整体opacity到难读状态。
- 刷新后临时勾选清空，原已抢数据和轮次额度未被本次验收更改。未发起 loading 提交来制造只读验收之外的业务写入。

## 截图、日志与边界

证据目录：`D:/Agent_project/chatgpt/PayDesk/new_paydesk/.local/m55-typography/browser/`。

| 文件 | 内容 |
|---|---|
| 01-grab-intermediate-1440.jpg、02-schedules-intermediate-1440.jpg | 已应用新样式的中间态，非改前 |
| 03 / 04 / 05 / 06-schedules-*.jpg | 排班1440 / 1366 / 1920 / 390 |
| 07 / 08 / 09 / 10-grab-*.jpg | 抢班390 / 1366 / 1440 / 1920 |
| 11-grab-popup-1920.jpg | portal班次浮层 |
| 12-grab-selection-enabled-1920.jpg | 桌面选中门店、可用提交按钮 |
| 13-grab-selection-mobile.jpg | 手机门店选择区及按钮 |

各视口的`grab-*.json`、`schedules-*.json`包含实际字体、按钮、宽度和溢出检测数据。`console-warn-error.json`记录4条来自Zotero扩展`chrome-extension://.../zotero.js`及`inject/inject.js`的连接错误；没有观察到PayDesk源的console warn/error。没有把扩展错误隐藏成“日志为0”，也不将其判作应用错误。

本轮不重复业务、安全、并发、工资或权限验收，不把实现者测试自报当成本报告浏览器证据。没有修改原库或停止用户进程；总控在本次浏览器结束后按身份核验清理自有服务。

## 自动回归记录（总控提供，非本验收者重跑）

- frontend下 `npm.cmd test -- src/__tests__/m2-workflows.test.tsx src/components/schedules/schedules.test.tsx`：原始工具chunk `9f1742`，exit0，2个文件/10项测试，15:45:07，3.64s。
- `npm.cmd run build`：初始chunk `e9aeaa`、session28161，最终write_stdin chunk `30df61`，exit0，2537modules/6.22s；build内包含`tsc --noEmit`并通过。
- 原始日志保留在子代理工具历史，未另存txt；以上独立于本报告实际浏览器结论。
