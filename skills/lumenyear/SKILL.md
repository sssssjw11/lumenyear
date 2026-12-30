---
name: lumenyear
description: >-
  当用户希望读取本地相册目录、生成年度照片总结、挑选 12 个月代表佳作、提取年度色彩与光影人格，
  或导出离线交互 HTML / Markdown / JSON 年终报告时使用此技能。
---

# LumenYear（光年纪）Agent Skill

使用 `@lumenyear/cli` 在 100% 本地离线环境下分析用户相册目录，自动过滤截屏与模糊噪声帧、执行连拍去重并评选 12 个月代表佳作，最终生成可永久离线珍藏的年终报告。

## 核心能力与设计铁律
- **本地优先**：默认完全不联网、不上传任何原图；仅当用户显式提供 `--ai-provider` 时才发送极简纯文本元数据摘要进行诗意题词润色。
- **4 套精品视觉模板**：
  - `cinema`（旗舰）— 电影胶片：35mm 暗房 chiaroscuro + 衬线留白
  - `wrapped`（旗舰）— 流光画报：动态极光粒子与主色脉冲（借鉴音乐年报）
  - `polaroid` — 拍立得手账：暖宣纸与复古白边相框
  - `exiflab` — 光学暗室：瑞士精密网格与焦段 telemetry
- **三合一产物**：
  - `LumenYear-<year>-<template>.html`（单文件离线交互年鉴，保留粒子与色盘联动）
  - `LumenYear-<year>-report.json`（结构化年度数据，便于二次分析或创作）
  - `LumenYear-<year>-summary.md`（克制高雅的 Markdown 年终归档）

## 标准执行步骤

1. **确认目录与模板**：向用户确认本地照片目录路径、目标年份（默认 `auto`）与偏好模板（默认推荐 `cinema` 或 `wrapped`）。
2. **执行 CLI 扫描**（支持 USB 数据线直连手机 或 本地文件夹）：
   ```powershell
   # 数据线直连手机（ADB 极速优先 + Windows MTP 兜底）
   node packages/cli/dist/index.js usb --year 2026 --template wrapped --all-flagships --out "./my-2026-report"

   # 或扫描已有本地相册目录
   node packages/cli/dist/index.js scan "<相册目录>" --year 2026 --template wrapped --out "./lumenyear-out"
   ```
   若用户尚未提供照片目录、想先预览效果：
   ```powershell
   node packages/cli/dist/index.js demo --template cinema --out "./lumenyear-demo"
   ```
3. **可选 AI 诗意润色**（仅用户主动要求时启用）：
   ```powershell
   node packages/cli/dist/index.js scan "<相册目录>" --template cinema --ai-provider ollama --ai-model qwen2.5:7b --out "./lumenyear-out"
   ```
4. **交付与微调引导**：
   - 将生成的 `.html` / `.md` / `.json` 文件路径链接给用户；
   - 告知用户也可打开 **LumenYear 桌面版或 Web 版**，在 `04 / 12 FRAMES` 中一键替换任意月份的 Top 5 候选封面，并导出高清 `9:16` 分享海报与 `12 月总览长图 PNG`。
   - 回复中保持极简克制审美，避免冗杂营销腔。
