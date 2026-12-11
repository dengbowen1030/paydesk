# PayDesk 店长端 20 页简版交付

日期：2026-12-07（Asia/Shanghai）。用户已确认 Sidebar 并要求先完成20页简版，每个业务页面一个 Figma Page。

已完成 **20个业务 Page + 4个基础 Page**。每页一个1440×1000可编辑主稿，保留所属分组与当前页高亮，统一紫色视觉、字体、间距和组件。基础 Page 为设计说明、基础规范、Sidebar、图形素材。未修改应用代码、业务数据库或部署。

## 页面索引

| Figma Page | 主稿 | 路由 |
| --- | --- | --- |
| 10 首页 | [打开页面](https://www.figma.com/design/cAZJHgCV7JFfG4FYjllAv0/Untitled?node-id=35-2) | `/employer` |
| 11 排班管理 | [打开页面](https://www.figma.com/design/cAZJHgCV7JFfG4FYjllAv0/Untitled?node-id=37-2) | `/employer/schedules` |
| 12 三轮抢班 | [打开页面](https://www.figma.com/design/cAZJHgCV7JFfG4FYjllAv0/Untitled?node-id=37-475) | `/employer/grab-plans` |
| 13 调班记录 | [打开页面](https://www.figma.com/design/cAZJHgCV7JFfG4FYjllAv0/Untitled?node-id=38-2) | `/employer/shift-changes` |
| 14 当班记录 | [打开页面](https://www.figma.com/design/cAZJHgCV7JFfG4FYjllAv0/Untitled?node-id=38-424) | `/employer/handoff` |
| 15 群聊 | [打开页面](https://www.figma.com/design/cAZJHgCV7JFfG4FYjllAv0/Untitled?node-id=38-704) | `/employer/chat` |
| 16 店长核对 | [打开页面](https://www.figma.com/design/cAZJHgCV7JFfG4FYjllAv0/Untitled?node-id=39-2) | `/employer/reviews` |
| 17 工资核算 | [打开页面](https://www.figma.com/design/cAZJHgCV7JFfG4FYjllAv0/Untitled?node-id=39-441) | `/employer/payroll` |
| 18 奖惩记录 | [打开页面](https://www.figma.com/design/cAZJHgCV7JFfG4FYjllAv0/Untitled?node-id=40-2) | `/employer/adjustments` |
| 19 月度工资 | [打开页面](https://www.figma.com/design/cAZJHgCV7JFfG4FYjllAv0/Untitled?node-id=40-435) | `/employer/wages` |
| 20 计算公式 | [打开页面](https://www.figma.com/design/cAZJHgCV7JFfG4FYjllAv0/Untitled?node-id=40-731) | `/employer/formulas` |
| 21 经营流水 | [打开页面](https://www.figma.com/design/cAZJHgCV7JFfG4FYjllAv0/Untitled?node-id=41-2) | `/employer/daily-ledgers` |
| 22 其他收支 | [打开页面](https://www.figma.com/design/cAZJHgCV7JFfG4FYjllAv0/Untitled?node-id=41-421) | `/employer/expenses` |
| 23 利润报表 | [打开页面](https://www.figma.com/design/cAZJHgCV7JFfG4FYjllAv0/Untitled?node-id=41-681) | `/employer/profit-reports` |
| 24 人员管理 | [打开页面](https://www.figma.com/design/cAZJHgCV7JFfG4FYjllAv0/Untitled?node-id=41-979) | `/employer/staff` |
| 25 门店与班次 | [打开页面](https://www.figma.com/design/cAZJHgCV7JFfG4FYjllAv0/Untitled?node-id=41-1320) | `/employer/shops` |
| 26 旧账迁移 | [打开页面](https://www.figma.com/design/cAZJHgCV7JFfG4FYjllAv0/Untitled?node-id=41-1580) | `/employer/import` |
| 27 备份与诊断 | [打开页面](https://www.figma.com/design/cAZJHgCV7JFfG4FYjllAv0/Untitled?node-id=41-1916) | `/employer/backups` |
| 28 审计日志 | [打开页面](https://www.figma.com/design/cAZJHgCV7JFfG4FYjllAv0/Untitled?node-id=41-2180) | `/employer/audit-logs` |
| 29 个人账号 | [打开页面](https://www.figma.com/design/cAZJHgCV7JFfG4FYjllAv0/Untitled?node-id=41-2451) | `/employer/account` |

## 设计与验证

- 所有业务页面均实际检查截图；额外进行结构验收，20页内容均在画框范围内，无明显裁切或重叠。
- 每页40—81个原生文字层、34—55个组件实例；业务页面没有整页位图或图片填充来替代界面。
- Sidebar当前页逐一核验：20/20正确。沿用之前制作的展开、收起和分组浮层组件。
- 校正了标准工资公式、周宁28%两店试算（524.40+210.80=735.20）、工资公布与发放、奖惩枚举、凭证核对和业务逐笔确认的区别。
- 统一财务样例：13/14店日已录、营收128460、净利润数据未齐。七日柱值合计128460，与12.06及12.07流水样例一致。
- 所有数值、姓名和记录为合成示例，仅用于布局与流程讨论。

## 本次验证边界

本轮是20页可编辑静态简稿，已安排主要信息、筛选、关键动作与业务边界。没有声称所有筛选、表单、上传、跨Page导航和业务提交均已接通；完整弹窗、全状态与窄屏原型需在后续页面深化中补齐。原1440×900首屏与滚动行为也在深化时复核。

## Canva

已生成3张初稿并尝试1次引用修正，但包含无关英文与项目计划结构，不符合无字图形brief。合格素材为0，未放入业务页面。Figma的03图形素材Page已写明来源和待重做状态。

详细来源、4个Canva链接、目标尺寸与工具限制见 [Canva核验记录](assets/canva-assets-report.md)。不把200px缩略图冒充2048px原图。

## 资料

- [最终Figma状态](figma-state.json)
- [运营九页规格](ops-specs.md)
- [财务与系统十一页规格](finance-specs.md)
- [20页布局数据](screen-specs.json)
- [PayDesk设计skill](../skills/paydesk-design/SKILL.md)

