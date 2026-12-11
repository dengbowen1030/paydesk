# PayDesk 店长端 Canva 素材核验记录

日期：2026-12-07（Asia/Shanghai）

## 结论

Canva 已生成 3 张初稿，并对首页纹样进行 1 次引用素材修正，但 4 张均未通过 brief。它们是包含英文文字和项目计划结构的整张信息图，并非已批准的无字轻纹样或空状态插画。不得作为正式素材导入 Figma，也不得把 200 × 200 的预览用作原图。

当前交付为源资源与失败记录。没有保存合格的 PNG/SVG 原图，没有做 Figma 放置。

## 已批准的素材 brief

| 用途 | 预期展示尺寸 | 内容 |
| --- | --- | --- |
| 店长首页局部轻纹样 | 400 × 120 | 低对比柔和弧线、小几何形，左侧留白 |
| 暂无排班空状态 | 240 × 140 | 无字日历卡片、简洁时钟、小片抽象植物 |
| 暂无待审核空状态 | 240 × 140 | 空托盘、无字卡片、小勾形标记 |

统一紫色 #7c2ee6、深紫 #290052、浅灰紫 #f7f6f8。简洁平面风格，透明背景优先，无文字、数字、按钮，不做整页 UI。

## Canva 源资源

| 请求 | Job ID | MEDIA ID | 核验 |
| --- | --- | --- | --- |
| 首页纹样 | AaJQwuLvQgy2fgY5flVrmQ | MAHdDYQu6RE | 不通过：英文项目计划信息图，包含多卡片及多色图案 |
| 暂无排班 | AaJQwyazt-WxFGPbuvjUzw | MAHdDfyKW4U | 不通过：带文字的项目路线图照片式构图 |
| 暂无待审核 | AaJQwzysvWugrG_2HevXcA | MAHdDYvjJ08 | 不通过：英文项目执行计划信息图 |
| 首页纹样引用编辑修正 | AaJQxVoDyBS7ozlmEcbcRw | MAHdDeAZmPU | 不通过：原项目计划与文字仍保留，仅新增外围图案 |

- 首页初稿：[Open generated image](https://www.canva.com/M/MAHdDYQu6RE?utm_source=OC-AaBlKrqBJJNF&utm_campaign=agent_connector_create_image_asset_opened)
- 暂无排班初稿：[Open generated image](https://www.canva.com/M/MAHdDfyKW4U?utm_source=OC-AaBlKrqBJJNF&utm_campaign=agent_connector_create_image_asset_opened)
- 暂无待审核初稿：[Open generated image](https://www.canva.com/M/MAHdDYvjJ08?utm_source=OC-AaBlKrqBJJNF&utm_campaign=agent_connector_create_image_asset_opened)
- 首页引用编辑结果：[Open generated image](https://www.canva.com/M/MAHdDeAZmPU?utm_source=OC-AaBlKrqBJJNF&utm_campaign=agent_connector_create_image_asset_opened)

## 工具与原图限制

所有 generate_image 调用遵循连接器要求，在 prompt 中保留用户原话：

> 给出计划方案，然后我要求[@Canva](plugin://canva@openai-curated-remote) 用来补充部分图形图案

已批准的各素材细化要求写入 user_intent。引用编辑修正使用首张 MEDIA 作为 imageReferences，并在 user_intent 明确移除英文、数字、卡片和 UI 结构，仍未得到符合 brief 的结果。

get_assets 返回前三项源图尺寸为 2048 × 2048，源文件名扩展名为 .jpg；仅公开 200 × 200 的缩略图 URL，未返回原图下载 URL。未把缩略图下载或提升分辨率冒充原图，也没有公开托管文件。

edit_design 仅操作已有 Canva DOCUMENT 设计事务；当前结果为 MEDIA。image_to_design 需要图像的本地原图路径或可访问原图 URL，明确不支持把 server_img_id 或 MEDIA ID 作为图像源。remove_background 仅删除背景，不可重写或去掉主体文字。当前连接器未发现独立的原图导出/下载工具。

后续可在 Canva 源链接内重做或编辑三种图形，再导出符合上述尺寸的透明 PNG 或 SVG，由主设计流程核验后放置。
