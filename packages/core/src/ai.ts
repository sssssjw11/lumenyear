import type {
  AiEnrichmentResult,
  AiProviderConfig,
  YearReport,
} from './types.js';

export const DEFAULT_AI_CONFIG: AiProviderConfig = {
  enabled: false,
  provider: 'ollama',
  baseUrl: 'http://localhost:11434',
  apiKey: '',
  model: 'qwen2.5:7b',
};

function buildMinimalPrompt(report: YearReport): string {
  const cityList = report.atlas.cities.map((c) => c.name).slice(0, 8).join(' / ');
  const monthsDesc = report.monthlyHighlights
    .map((m) => {
      const p = m.hero;
      return `${m.monthShort}: ${p.city ?? p.tag ?? '日常光影'} · ${p.hour}:00 · ${p.dominantHex}`;
    })
    .join('\n');

  return [
    '你是极简摄影策展人。严格按 JSON 返回，不要任何多余解释或 Markdown 代码块。',
    '文案原则：极度克制、诗意、去冗杂修饰、不要称呼用户。',
    `年份：${report.yearLabel}，总快门：${report.totalPhotos}，峰值时刻：${report.rhythm.peakHourLabel}`,
    `色温情绪：${report.chroma.moodZh}（暖色占比 ${Math.round(report.chroma.warmRatio * 100)}%）`,
    `足迹：${cityList || '本地生活'}，人格：${report.archetype.zhTitle} / ${report.archetype.enTitle}`,
    '各月代表作：',
    monthsDesc,
    '返回 JSON 格式：',
    '{"aiPoem":"不超过18字的年度一句题词","tags":["TAG1","TAG2","TAG3"],"monthlyCaptions":{"1":"<=8字","2":"<=8字"}}',
  ].join('\n');
}

function safeParseAiJson(rawText: string): {
  aiPoem?: string;
  tags?: string[];
  monthlyCaptions: Record<number, string>;
} {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  const match = cleaned.match(/\{[\s\S]*\}/);
  if (!match) {
    return { monthlyCaptions: {} };
  }

  try {
    const parsed = JSON.parse(match[0]) as Record<string, unknown>;
    const aiPoem =
      typeof parsed.aiPoem === 'string'
        ? parsed.aiPoem.trim().slice(0, 28)
        : undefined;
    const tags = Array.isArray(parsed.tags)
      ? parsed.tags
          .filter((t): t is string => typeof t === 'string')
          .map((t) => t.trim().toUpperCase().slice(0, 16))
          .slice(0, 4)
      : undefined;

    const monthlyCaptions: Record<number, string> = {};
    if (
      parsed.monthlyCaptions &&
      typeof parsed.monthlyCaptions === 'object'
    ) {
      for (const [k, v] of Object.entries(
        parsed.monthlyCaptions as Record<string, unknown>
      )) {
        const m = Number(k);
        if (m >= 1 && m <= 12 && typeof v === 'string' && v.trim()) {
          monthlyCaptions[m] = v.trim().slice(0, 14);
        }
      }
    }
    return { aiPoem, tags, monthlyCaptions };
  } catch {
    return { monthlyCaptions: {} };
  }
}

/**
 * 可选 AI 诗意润色（默认完全关闭，仅在用户显式启用时向用户配置的端点发送纯文本摘要，不上传原图）
 */
export async function enrichReportWithAi(
  report: YearReport,
  config: AiProviderConfig,
  timeoutMs = 15000
): Promise<AiEnrichmentResult> {
  if (!config.enabled) {
    throw new Error('AI 插件未启用');
  }

  const prompt = buildMinimalPrompt(report);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let rawText = '';

    if (config.provider === 'ollama') {
      const base = (config.baseUrl || 'http://localhost:11434').replace(
        /\/+$/,
        ''
      );
      const res = await fetch(`${base}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          model: config.model || 'qwen2.5:7b',
          stream: false,
          messages: [{ role: 'user', content: prompt }],
          options: { temperature: 0.65 },
        }),
      });
      if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
      const data = (await res.json()) as { message?: { content?: string } };
      rawText = data.message?.content ?? '';
    } else if (config.provider === 'openai') {
      const base = (config.baseUrl || 'https://api.openai.com/v1').replace(
        /\/+$/,
        ''
      );
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;
      const res = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          model: config.model || 'gpt-4o-mini',
          temperature: 0.7,
          messages: [{ role: 'user', content: prompt }],
        }),
      });
      if (!res.ok) throw new Error(`OpenAI API HTTP ${res.status}`);
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      rawText = data.choices?.[0]?.message?.content ?? '';
    } else {
      const base = (
        config.baseUrl || 'https://generativelanguage.googleapis.com'
      ).replace(/\/+$/, '');
      const model = config.model || 'gemini-2.0-flash';
      const res = await fetch(
        `${base}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(config.apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
          }),
        }
      );
      if (!res.ok) throw new Error(`Gemini API HTTP ${res.status}`);
      const data = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      rawText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    }

    const parsed = safeParseAiJson(rawText);
    return {
      ...parsed,
      providerUsed: config.provider,
    };
  } finally {
    clearTimeout(timer);
  }
}

/** 将 AI 润色结果合并回 YearReport */
export function applyAiEnrichment(
  report: YearReport,
  ai: AiEnrichmentResult
): YearReport {
  return {
    ...report,
    archetype: {
      ...report.archetype,
      aiPoem: ai.aiPoem ?? report.archetype.aiPoem,
      tags: ai.tags && ai.tags.length > 0 ? ai.tags : report.archetype.tags,
    },
    monthlyHighlights: report.monthlyHighlights.map((m) => ({
      ...m,
      aiCaption: ai.monthlyCaptions[m.month] ?? m.aiCaption,
    })),
  };
}
