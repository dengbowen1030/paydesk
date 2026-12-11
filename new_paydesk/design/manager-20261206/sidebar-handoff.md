# PayDesk 店长端 · Sidebar 阶段交付

日期：2026-12-06。状态：Sidebar 待用户确认；首页和 Canva 素材尚未开始。

## 查看设计

- [Sidebar 确认稿](https://www.figma.com/design/cAZJHgCV7JFfG4FYjllAv0/Untitled?node-id=18-687)
- [Sidebar 点击演示画板](https://www.figma.com/design/cAZJHgCV7JFfG4FYjllAv0/Untitled?node-id=18-984)
- [原型入口](https://www.figma.com/proto/cAZJHgCV7JFfG4FYjllAv0/Untitled?node-id=18-984&starting-point-node-id=18%3A984)
- [20 页导航映射](https://www.figma.com/design/cAZJHgCV7JFfG4FYjllAv0/Untitled?node-id=20-2)

## 已交付

5 个独立 Figma Page：设计说明与导航、基础规范与组件、Sidebar、图形素材、首页。后两页仅创建页面结构，不计作已设计。

Sidebar 为共享组件，共 12 个状态：展开/收起 × 5 个业务组及首页默认态。展开宽 240px，收起宽 72px；20 个业务页面保持既有路由。首页独立入口，5 个手风琴业务组，底部个人账号与退出。

建立 43 个颜色/语义/间距/尺寸变量、6 个文字样式、13 个来源于项目 Lucide 的图标组件，以及一级/二级/收起导航项目状态组件。原生文字、组件实例和自动布局，无整页截图替代 UI。

已写入 82 个点击热点和 5 个 Esc 关闭浮层状态。原型只演示 Sidebar 收缩与分组；二级页面仅保留路由映射，尚未设计的业务页面不作虚假跳转。焦点组件与键盘交互要求已记录，未声称完整键盘导航已在原型实现。

专用 skill 项目源位于 ../skills/paydesk-design，已安装到 C:/Users/19866/.codex/skills/paydesk-design。主文件、UI 元数据和 4 份参考资料通过 quick_validate；独立检查覆盖用户覆盖旧规则、财务空值和跨月付款、历史方案变更三个场景。

## 验证

- 已查看展开态和三态对照截图，未见截断、重叠或裁切缺陷。
- 结构核对：12 个 Sidebar 状态、正确宽高、5 个业务组、20 个页面入口，使用 Noto Sans SC / Manrope。
- 原型连线写入成功；浏览器嵌入画布只暴露 iframe，未能实测点击，因此浏览器交互验收未完成。
- 已报告 Figma API 文档与运行环境的方法差异；未将工具故障写成 PayDesk 的永久规则。

## 继续条件与后续工作

按用户“先确定 Sidebar 再设计”的要求，请先确认分组、名称、顺序及收缩方式。确认后继续首页：运营与财务四卡并重，独立首页 Page；先确定素材槽位，再使用 Canva 制作页头轻纹样、暂无排班和暂无待审核三项图形，随后进行首页与素材验收。

本批未修改应用代码、业务数据库、账号或部署。

精确 Figma 节点及组件 ID 见 figma-state.json，可据此继续，不需要重建已完成内容。

