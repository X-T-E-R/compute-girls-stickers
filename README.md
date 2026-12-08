# 算力少女 · 动态表情包馆（Compute Girls Animated Sticker Gallery）

在线浏览与免费下载：**[https://x-t-e-r.github.io/compute-girls-stickers/](https://x-t-e-r.github.io/compute-girls-stickers/)**

由 **XTer（XTerStudio）** 维护制作的「**算力少女**」系列开源动态表情包馆——一个 **100% 零硬编码、纯静态零后端** 的动态表情包浏览、检索与跨套自选打包站，内置 **37 套、592 枚透明循环动图**（微信 `240px GIF` / 社媒与飞书高清 `400px GIF` / Telegram `512px WebM`），所有动图均经光流稳色去斑纹与双底色零白边零鬼影验收。

---

## 核心特性

- **双栏 App-Shell 沉浸浏览**：
  - **左侧视觉专辑目录**：支持 `/` 与 `⌘K` 即时中文/拼音检索、首屏常驻 **8 位角色多选网格**（URL 同步 `?chars=`）、单人/双人/全明星/带字无字/情绪标签筛选，以及「全部表情 / 我的收藏 / 手气不错 16（含换一批）」快捷视图；专辑目录按角色自动分组并支持键盘 `↑`/`↓` 切套。
  - **右侧主舞台与列数滑条**：桌面默认 **一行 6 列**，顶部提供 `3–8 列` 滑条与 `4 / 6 / 8` 一键预设，以及 `浅灰 #EDEDED` / `深黑 #111111` / `棋盘格` 实时底色预览；自适应平板与移动端抽屉布局。
- **100% 数据驱动、零前端硬编码**：站点标题、角色头像、专辑封面、情绪标签、版权署名全部运行时由 `./data/catalog.json` 驱动；增删专辑仅需重新运行 `scripts/build_catalog.py`，无需改写前端代码。
- **浏览器端零压缩流式打包**：单套整包下载与跨套「自选表情篮」均通过懒加载 `client-zip` 在本地零压缩秒出 ZIP（自动写入 `CREDITS.txt` 完整署名与协议声明），支持免登录 `localStorage` 持久化与 `#bag=` 链接分享。
- **高频便捷操作**：卡片悬停支持一键下载（可读中文文件名）、首帧 PNG 剪贴板复制、Markdown 复制、入篮与星标收藏；详情灯箱提供 `400px` 高清预览、`112px` 微信浅/深双底对照、GitHub `128px` 缩略图 HTML 复制与手机长按保存。

---

## 仓库分支与目录结构

- **`main` 分支**：纯源码、构建脚本、验收工具与开源许可声明（轻量克隆，不含大体积媒体二进制）。
- **`gh-pages` 分支**：GitHub Pages 静态发布产物（`index.html`、`assets/`、`data/catalog.json` 与 `media/{posters,wechat,hd,tg}/`）。

```text
compute-girls-stickers/
├── LICENSE                     # GNU AGPL-3.0（站点源码、构建脚本与 Schema）
├── ASSETS_LICENSE.md           # 严格素材许可（CC BY-NC-ND 4.0 + 上游 CC BY-NC-SA 4.0 兼容）与完整原设署名
├── README.md
├── .github/workflows/ci.yml    # typecheck + vite build + catalog 校验
├── scripts/
│   ├── build_catalog.py        # 确定性白名单投影、首帧 WebP 提取与 --check 门禁
│   └── verify_site.py          # Chromium 端到端验收脚本
└── site/
    ├── package.json            # Vite + TypeScript + Preact + client-zip
    └── src/                    # 纯静态前端源码（不打包 catalog.json）
```

---

## 本地构建与自定义部署

```bash
# 1. 从规格表编译 catalog.json 与多规格媒体（加 --no-pack-zips 可省去重复预构 ZIP，前端即时打包）
python scripts/build_catalog.py \
  --spec <path/to/packs_spec_master.json> \
  --blitz-root <path/to/compiled_series_root> \
  --out-dir site/public \
  --audience ai-girls \
  --media-base-url ../media/ \
  --no-pack-zips \
  --skip-missing-dist \
  --check

# 2. 类型检查与生产构建
cd site
npm ci
npm run typecheck
npm run build
npm run preview
```

---

## 多端导入说明

- **微信个人自定义表情（≤ 1 MB）**：使用 `微信 240 GIF`（均重 ~210 KB），手机点开大图长按保存或在电脑端整套下载 ZIP 解压后拖入文件传输助手添加。
- **飞书 / QQ / Discord**：直接使用 `高清 400 GIF`（400×400 透明循环，≤ 750 KB）。
- **Telegram 动态贴纸包**：选择 `TG 512 WebM`（VP9 透明通道），通过 `@Stickers` `/newvideo` 上传。

---

## 严格许可协议与完整署名

本项目实行**严格分轨授权**，完整条文与上游画师署名见 [LICENSE](./LICENSE) 与 [ASSETS_LICENSE.md](./ASSETS_LICENSE.md)：

- **网站源码与构建工具**：**GNU AGPL-3.0**（Copyright © 2026 **XTer / XTerStudio**）。任何修改并公开部署本站代码的派生站点必须保留署名并以 AGPL-3.0 完整开源。
- **衍生动态表情包素材**：默认 **CC BY-NC-ND 4.0**（署名-非商业性使用-禁止演绎；严禁商用、付费套壳、未授权演绎及 AI 训练抓取）；其中衍生自上游 **CC BY-NC-SA 4.0** 原设的角色素材（肥鱼娘 / 小鲸鱼娘）依法兼容适用上游 **CC BY-NC-SA 4.0** 协议。
- **上游角色原设画师署名**：
  - **肥鱼娘 / 小鲸鱼娘**：原始 OC「溟月」**上善无形**（B 站 UID `4456176` / Pixiv `62155430`）× 饭盆鲸鱼女仆二创 **ZipZipPipe**（B 站 UID `4168597` / Pixiv `18604994`）
  - **小龙娘 / 克劳德娘 / 哈基米娘 / 小月娘**：二创服设首发画师 **ZipZipPipe**（B 站 UID `4168597` / Pixiv `18604994`）
  - **小恶魔（Ani）** / **豆包娘**：原型分别归属官方权利方（xAI / Animation Inc.；字节跳动），本站仅为非官方非商业同人整理。

---

## 友情链接

- **[LINUX DO](https://linux.do/)** — 新的理想型社区，真诚、友善、团结、专业的技术与开源交流家园。
