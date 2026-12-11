# 本地字体

## Noto Sans SC

`NotoSansSC-VF.woff2` 由项目原有 `NotoSansSC-VF.ttf` 无损压缩得到，使用相同的 `NotoSansSC-LICENSE.txt`（SIL Open Font License）。原字体可从本地 Git 提交 `d963910` 的 `frontend/public/fonts/NotoSansSC-VF.ttf` 取得。

- 中文、Latin 和数字共用 `Noto Sans SC`，无外部字体服务依赖。
- 保留原有全部 30,890 个 Unicode 字符映射、31,036 个字形与水平字宽，未按当前页面文案删减中文。新录入的人名和门店名继续使用原字体覆盖；超出字体原有范围时由系统字体回退。
- 保留 `wght` 100–900 可变轴；员工页面只使用所需的 400、500、600、700 等字重，同一字体文件复用。其余范围用于兼容原有入口页面样式。
- `font-display: swap`；回退为 `PingFang SC`、`Microsoft YaHei`、`sans-serif`。
- 源 TTF 为 17,773,244 字节，WOFF2 为 7,783,292 字节，减少 56.21%。以一个完整可变字体替换原 TTF，不重复下载两种格式，也不按字重重复请求。

转换使用 fontTools 4.69.1 的 [`fontTools.ttLib.woff2.compress`](https://fonttools.readthedocs.io/en/latest/ttLib/woff2.html) 与 Brotli 1.2.1。转换工具仅安装于忽略目录 `.local/font-build-tools/`，不是应用运行时依赖。转换后重新读取 WOFF2 并核对 cmap、字形顺序、水平字宽和可变轴均与源文件相同。

源文件 SHA-256：`763146584cf0710223441356b4395e279021b0806c196614377a7a0174ae074a`

WOFF2 SHA-256：`f60542cafb96753ececde6befb4a4dece0da4fc3e457be997c6241d3d947d544`

## 既有入口品牌字体

`Manrope-VF.ttf` 和 `Manrope-LICENSE.txt` 保留给原有登录/展示入口品牌使用。员工后台（包括侧栏品牌）统一为 Noto Sans SC，因此进入员工后台不需要请求 Manrope。
