# LumenYear · 光年纪

**本地优先、跨端的开源相册年终总结工具**  
`Local-first · Atelier Typography · 5 Curated Templates · Desktop + Mobile + CLI + Agent Skill`

<p align="center">
  <img src="./docs/screenshots/landing.png" alt="LumenYear Atelier Landing" width="48%" />
  <img src="./docs/screenshots/twelve-frames-spread.png" alt="LFI Monograph Twelve Frames" width="48%" />
</p>
<p align="center">
  <img src="./docs/screenshots/genome-editorial.png" alt="Optical Genome Editorial Spread" width="48%" />
  <img src="./docs/screenshots/charms-lumen26.png" alt="Physics Pendulum Charms" width="48%" />
</p>
<p align="center">
  <img src="./docs/screenshots/season-spring.png" alt="Perforated Season Stamp" width="48%" />
  <img src="./docs/screenshots/globe-3d.png" alt="3D Fresnel Atlas Globe" width="48%" />
</p>
<p align="center">
  <img src="./docs/screenshots/honors-medals.png" alt="Etched Metal Optical Honors" width="48%" />
  <img src="./docs/screenshots/ssr-keepsake.png" alt="Obsidian Keepsake Card" width="48%" />
</p>

---

## 核心特性

- **100% 本地优先，零云端上传**  
  默认纯离线运行：EXIF 解析、离线逆地理编码（190+ 国内外城市坐标）、主色调提取与聚类、美学锐度/曝光/构图打分与连拍去重全部在本地设备完成。
- **借鉴音乐年报的沉浸交互节奏**  
  全屏 60fps Canvas 粒子舞台，随 **模板 / 章节 / 点击色盘 / 切换月份代表作** 实时平滑插值过渡环境光色与粒子形态；提供默认静音的纯 Web Audio 合成氛围音景，并遵循 `prefers-reduced-motion`。
- **12 幕美术馆级物理交互叙事（LumenYear 3.0）**  
  - `I–III 序幕与时光`：可拖拽碰撞 **光学折射玻璃记忆球** + 古典纤细衬线机械滚轮 → 博物馆标本光学基因卡 & 24H×12M 星轨热力矩阵 → 十二月建筑比例尺 & **3D 亚麻双开画窗爆发日**  
  - `IV–VII 影像与画册`：暗房黑金揭幕 **年度之帧** & 4 张黑曜微光展签卡 → **香槟金抛物线悬链单摆挂画**（精确弧线锚定 + 拖拽阻尼摆动）→ **黑胶珍珠母贝 3D 光学旋转盘** & 精装层叠画册 → 十二月代表佳作画廊（Top 5 候选一键换封面 + 原生 `<dialog>` 灯箱）  
  - `VIII–X 四季与远方`：当季摄影真图高斯液态流光背景 + **真实 SVG 实体齿孔棉纸邮票与邮戳** → 建筑拱窗子夜视窗 + **包豪斯悬垂吊灯暖琥珀柔光词典** → **450px 天文台菲涅耳 3D 星轨地球仪**（稀疏无重叠发光地标）  
  - `XI–XII 铭章与典藏`：2×2 瑞士光学表盘微雕荣誉铭章 → **黑曜丝绒 × 珍珠母贝全息典藏卡** + 5 套高定模板瞬切与三合一导出
- **5 套美术馆级高定视觉模板（支持一键实时切换与社区扩展）**
  - `典藏 (lumen26)` — **光影典藏**：暖宣丝绸纸本、昼夜剧场情绪起伏与黑曜典藏卡
  - `胶片 (cinema)` — **电影胶片**：35mm 齿孔饰边、暗房 chiaroscuro 与古典衬线静默
  - `夜幕 (wrapped)` — **午夜极光**：深靛丝绒夜幕与克制天体微光
  - `纸本 (polaroid)` — **纸本手账**：无酸棉纸、复古装裱相框与暖阳浮尘
  - `光学 (exiflab)` — **光学暗室**：德系精密网格、低饱和琥珀标尺与星座微线
- **全链路三合一导出**
  - 独立离线交互 `.html`（单文件永久珍藏，保留粒子与色盘联动）
  - `1080 × 1920`（9:16 竖屏分享海报 PNG）& `1600 × 2200`（12 月代表佳作 3×4 总览长图 PNG）
  - 结构化 `JSON` / `Markdown` 年终归档（可直接配合 Agent Skill 复用）
- **可选 AI 题词插件（默认关闭）**  
  支持按需接入本地 `Ollama`、`OpenAI` 兼容接口或 `Gemini`，仅发送极简纯文本元数据摘要润色诗意题词，**绝不上传原图**。

---

## 仓库结构（pnpm Monorepo）

```text
lumenyear/
├── packages/
│   ├── core/          # @lumenyear/core — EXIF / 离线地理 / 色彩聚类 / 美学打分 / 可选 AI / 示例相册
│   ├── templates/     # @lumenyear/templates — 4 套模板注册表与单文件离线 HTML 生成器
│   └── cli/           # @lumenyear/cli — 纯 JS Node 命令行工具（scan / demo / templates）
├── apps/
│   ├── web/           # @lumenyear/web — React + Vite 跨端核心交互界面
│   ├── desktop/       # @lumenyear/desktop — Windows 桌面版（Electron 34 + 局域网扫码直连手机相册）
│   └── mobile/        # @lumenyear/mobile — 手机 App 原生工程（Capacitor + Android MediaStore 插件）
├── skills/lumenyear/  # Agent Skill（让 AI 助手一键调用 CLI 生成年终总结）
└── .github/workflows/ # CI 与 Windows / Android 发布流水线
```

---

## 快速开始

### 1. 安装依赖与开发预览

```bash
pnpm install
pnpm dev          # 启动 Web 端
pnpm dev:desktop  # 启动 Windows Electron 桌面端（含局域网扫码直连手机）
```

### 2. CLI 与 Agent Skill

```bash
pnpm build

# 使用内置 2026 示例相册快速生成三合一报告
node packages/cli/dist/index.js demo --template wrapped --out ./lumenyear-demo

# 扫描本地相册文件夹（纯本地离线）
node packages/cli/dist/index.js scan "D:/Photos/2026" --year 2026 --template cinema --out ./lumenyear-out

# 查看全部内置模板
node packages/cli/dist/index.js templates
```

### 3. Windows 桌面端 USB 数据线直连 & 局域网扫码同步

- **USB 数据线直连（Android ADB 极速优先 + Windows MTP 兜底）**：插上手机并开启「USB 调试」或选择「传输文件」后，桌面端首页会自动显示 **「USB 直连：<设备名>」**，一键自动按年份分层拉取并离线生成年终总结（退出自动清理临时缓存）；命令行同样支持 `node packages/cli/dist/index.js usb --year 2026 --all-flagships --out ./my-2026-report`。
- **局域网 Wi-Fi 扫码直连**：点击 **「扫码同步手机」**，桌面端启动零外链 HTTP 服务并生成一次性 6 位安全 Token 二维码，同一 Wi-Fi 下手机扫码即可自动压缩并保真前 128KB 原始 EXIF 批量推送至电脑端。

### 4. Android 原生 App 工程

`apps/mobile/android` 已内置 Capacitor 配置与 `LumenGalleryPlugin`（基于 Android `MediaStore.Images.Media` 按年份批量读取手机相册）。在配置好 Android SDK 的机器或 GitHub Actions 中执行：

```bash
pnpm build:core && pnpm build:templates && pnpm build:web
pnpm --filter @lumenyear/mobile exec cap sync android
cd apps/mobile/android && ./gradlew assembleDebug
```

---

## 构建与测试

```bash
pnpm typecheck    # 全工作区 TypeScript 校验
pnpm test         # @lumenyear/core Vitest 单元测试
pnpm build        # 依次构建 core / templates / cli / web / desktop
```

## 开源协议

[MIT License](./LICENSE)
