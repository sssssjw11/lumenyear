# Contributing to LumenYear

感谢参与贡献 **LumenYear（光年纪）**。

## 开发原则

1. **隐私红线**：核心分析流程必须保持 100% 本地离线，绝不引入任何静默埋点或未经用户主动启用的外部请求。
2. **极简审美**：UI 文案保持克制大气，去除冗杂营销腔，避免生硬纯黑 `#000` / 纯白 `#fff`。
3. **跨端兼容**：`packages/core` 与 `packages/templates` 须保持纯 TypeScript，不依赖 DOM-only 或 Node-only API。

## 添加一套新模板

1. 在 `packages/templates/src/registry.ts` 中新增 `TemplateDefinition`（包含 `tokens`、`particlePreset`、`poster` 配色令牌）。
2. 若需要独特画框装饰，可在 `apps/web/src/components/acts/ActTwelveFrames.tsx` 与 `PosterRenderer.ts` 中按 `template.id` 补充对应样式分支。
3. 运行 `pnpm typecheck && pnpm test && pnpm build` 确认零错误后提交 PR。
