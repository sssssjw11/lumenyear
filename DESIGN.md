---
version: "3.0"
name: "LumenYear · 光年纪"
archetype: "东方书院与 2.5D 剧场 × 暖纸编辑高定 × 精密暗房（五套独立流派人格）"
register: "brand-story / museum-curatorial-app"
colors:
  canvas: "#F5F2EB"
  surface: "#FCFBF7"
  ink: "#161519"
  inkMuted: "#5F5950"
  border: "rgba(22, 21, 25, 0.11)"
  accent: "#A1643A"
  accentInk: "#FAF6EE"
  accentSecondary: "#3C556E"
  noirCanvas: "#0B0B0E"
  midnightCanvas: "#091022"
  cosmosCanvas: "#070D1F"
typography:
  display:
    fontFamily: "'Cormorant Garamond', 'Noto Serif SC', 'Songti SC', 'STSong', Georgia, serif"
    weight: "300 / 400"
    tracking: "0.06em - 0.14em"
    lineHeight: "1.02 - 1.16"
  body:
    fontFamily: "'Plus Jakarta Sans', 'Noto Sans SC', 'PingFang SC', system-ui, sans-serif"
    size: "14px - 16px"
    lineHeight: "1.8"
    tracking: "0.03em - 0.05em"
  mono:
    fontFamily: "'JetBrains Mono', 'Cascadia Mono', ui-monospace, Consolas, monospace"
radii:
  control: "999px (同心圆角悬浮控层) / 4px-6px (建筑按钮与精裱相框)"
  card: "6px - 12px"
  dialog: "12px"
  concentricRule: "R_outer = R_inner + padding"
spacing:
  baseUnit: "8px"
  sectionGap: "clamp(32px, 5vh, 64px)"
  containerMax: "1120px"
motion:
  budget: "整页最多 1 个静谧背景光场 + 1 组核心交互动画（无限 CSS 动画总数 <= 2）"
  easing: "cubic-bezier(0.22, 1, 0.36, 1)"
  reducedMotion: "禁用位移、漂移与旋转动画，保留瞬间清晰状态切换"
---

# LumenYear（光年纪）视觉设计契约（DESIGN.md v3.0）

> 本文件为 LumenYear 全部界面（Web / Desktop / Mobile / 9:16 分享海报 / 12 帧画册长图 / 12 幕独立离线 HTML）的唯一视觉事实来源。

## 1. 审美定位与五套模板人格矩阵

目标气质：走进东京森美术馆或巴黎欧洲摄影之家（MEP）观看一场个人胶片回溯展——宣纸温润、暗房深邃、金属细线精准、照片永远是唯一主角。

五套内置模板绝不止于“换底色”，各自承载独立的流派字偶、装裱语言、暗幕策略与典藏卡物理材质：

| 模板 ID | 简名 | 流派灵魂与材质语汇 | 字体性格 | 暗幕覆写 | 典藏卡物理材质 |
| :--- | :--- | :--- | :--- | :---: | :--- |
| `lumen26` | **典藏** | 暖宣丝绸纸本 + 古铜印章 + 昼夜剧场情绪起伏 | 古典衬线 `Cormorant + Noto Serif SC` | 允许（第 4/9/10 幕） | 黑曜丝绒 × 珍珠母贝烫金 |
| `cinema` | **胶片** | 35mm 暗房暖黑银盐 + 胶片齿孔 + 琥珀边码片号 | 古典衬线 + 等宽胶片编号 | 保持全暗房一致 | 35mm 银盐底片收藏卡 |
| `wrapped` | **夜幕** | 深海极夜丝绒 `#07101C` + 极光冰青 `#66C7B4`（严禁 AI 紫蓝） | 古典衬线 + 霜银细线 | 保持极夜一致 | 极夜丝绒冰青折射卡 |
| `polaroid` | **纸本** | 无酸棉纸微压纹 + 宽边卡纸装裱 Passe-partout + 朱砂印章 | 人文宋体 + 手账细标 | 保持全日光棉纸 | 无酸棉纸凸印典藏卡 |
| `exiflab` | **光学** | 德系徕卡暗室仪器网格 + 取景器十字准星 Reticle + 琥珀标尺 | 几何无衬线 + 等宽数据主导 | 保持精密暗室一致 | 拉丝金属精密光学铭牌 |

## 2. 色彩分工与中文可读性红线
- 严禁纯黑 `#000000` 与刺眼纯白 `#FFFFFF` 硬对撞；严禁紫蓝荧光渐变与多色杂乱彩条拼盘。
- 所有深底中文说明文字保持 `>= 14px`、`line-height >= 1.78`、`letter-spacing: 0.03em - 0.05em`，规避 Windows DirectWrite 灰度抗锯齿发虚，满足 WCAG AA `>= 4.5:1`。
- 按钮层级严格遵守 CTA 单焦点原则：同一操作区仅留 **1 个高对比主行动键**，统一使用 `4px - 6px` 建筑锐角；弹窗全面采用原生 `<dialog>` 并清除一切调试风英文。

## 3. Liquid Glass 双层分离控层规范
- **底层内容层**：摄影作品、数据图表与长文始终使用实底纸面或精密 1px 建筑分割线，绝不玻璃叠玻璃。
- **顶层控制层**：顶部模板切换微胶囊与底部悬浮翻页控台采用左上 35° 单一镜面高光（`inset 0 1px 0`）与同心圆角（`R_outer = R_inner + padding`），并在 `@media (prefers-reduced-transparency: reduce)` 下自动切换为高对比实底。

## 4. 动效预算、物理真实与三端适配
- 全局无限 CSS 动画总数 `<= 2`（仅首页右侧画廊柔缓流动），所有过渡仅动画 `transform` 与 `opacity`。
- 物理交互件遵循真实几何锚定：悬链两端具墙面黄铜钉扣、子夜吊灯悬线从视口顶部通顶垂落并投射真实锥形体积光束、3D 星轨地球仪内置零外链离线陆地微点阵轮廓、光学唱片配高精度拉丝唱臂与 33⅓ 频闪刻环。
- 严苛三端尺寸适配：`1440×900` 桌面宽屏、`1366×768` 矮屏笔记本（无底部撞栏）、`390×844` 手机竖屏（零横向溢出，主要触控热区 `>= 44px`）。

## 5. 反模式红线（Don'ts）
- 禁止使用简化矢量冒充摄影示例图；禁止卡片套卡片超过 1 层。
- 禁止滥用破折号（`—`）、章节罗马序号（`I / II / III`）与调试风全大写英文提示语。
- 禁止奖章与展板文案重复堆砌、禁止吊灯电线或悬链在半空生硬截断。
