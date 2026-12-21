import { useSyncExternalStore } from 'react';
import { brandId } from './brandId';
import type { Brand } from './brandIcons';
import { SERVICES } from './catalog';
import type { AiModel } from './modelList';

export type { Brand, BrandGlyph } from './brandIcons';
export { brandId };

/**
 * Brand logos (≈400 KB of SVG) load as their own chunk right after start-up, so the first paint
 * does not wait for them; until then components show the generic icon of their kind.
 */
let brands: Record<string, Brand> | null = null;
const listeners = new Set<() => void>();

void import('./brandIcons')
  .then((m) => {
    brands = m.BRANDS;
    listeners.forEach((l) => l());
  })
  .catch(() => {
    /* offline before the chunk was cached: generic icons stay */
  });

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** All brand logos by id, or null while they load. */
export function useBrands(): Record<string, Brand> | null {
  return useSyncExternalStore(subscribe, () => brands);
}

/** The logo for an id, re-rendering once logos have loaded. */
export function useBrand(id: string | undefined): Brand | undefined {
  const all = useBrands();
  return id ? all?.[id] : undefined;
}

/** Product names, longest first, so "Google Cloud Run" wins over "Google Cloud". */
const SERVICE_NAMES = SERVICES.map((s) => s.name).sort((a, b) => b.length - a.length);

/**
 * Logo id for a label that names a well-known product: "PostgreSQL", or one that starts with it,
 * like "Kafka topics" or "React SPA". Undefined when it names none.
 */
export function brandForName(label: string | undefined): string | undefined {
  const text = label?.trim().toLowerCase();
  if (!text) return undefined;
  const name = SERVICE_NAMES.find((n) => {
    const l = n.toLowerCase();
    return text === l || (text.startsWith(l) && /^[\s,(/–-]/.test(text.slice(l.length)));
  });
  return name ? brandId(name) : undefined;
}

const SERVICE_BY_NAME = new Map(SERVICES.map((s) => [s.name.toLowerCase(), brandId(s.name)]));

/** Model families whose names are unmistakable, so a label like "GPT-6.3" or "Claude Haiku" brings its logo. */
const MODEL_FAMILIES: [RegExp, string][] = [
  [/^(chat)?gpt\b/, 'openai'], [/^claude\b/, 'claude'], [/^gemini\b/, 'gemini'], [/^gemma\b/, 'gemma'], [/^grok\b/, 'grok'],
  [/^llama\b/, 'meta'], [/^(mistral|mixtral|codestral|magistral|devstral|pixtral|ministral)\b/, 'mistral'],
  [/^deepseek\b/, 'deepseek'], [/^(qwen|qwq)/, 'qwen'], [/^kimi\b/, 'kimi'], [/^glm-?\d/, 'zhipu'], [/^minimax\b/, 'minimax'],
  [/^nemotron\b/, 'nvidia'],
];

/** The logo a component's label implies: a product named exactly ("Slack") or an AI model family ("GPT-6.3 Astra"). */
export function labelBrand(label: string | undefined): string | undefined {
  const text = label?.trim().toLowerCase();
  if (!text) return undefined;
  return SERVICE_BY_NAME.get(text) ?? MODEL_FAMILIES.find(([re]) => re.test(text))?.[1];
}

/**
 * The logo once a component's label reads `text`, given the label and logo it had before editing.
 * The logo follows the label: naming a product shows its logo, and a logo that came from the old label
 * goes when that name is removed. A logo picked by hand for a label of your own stays while there is a label.
 */
export function iconForLabel(before: { text: string; icon?: string }, text: string): string | undefined {
  const named = labelBrand(text);
  if (named) return named;
  if (!text.trim() || !before.icon) return undefined;
  return before.icon === labelBrand(before.text) ? undefined : before.icon;
}

/** AI providers (OpenRouter's id prefix) to their logo. */
const PROVIDER_BRAND: Record<string, string> = {
  openai: 'openai', anthropic: 'claude', google: 'gemini', 'x-ai': 'grok', meta: 'meta', 'meta-llama': 'meta',
  mistralai: 'mistral', deepseek: 'deepseek', qwen: 'qwen', moonshotai: 'kimi', 'z-ai': 'zhipu', minimax: 'minimax',
  nvidia: 'nvidia', perplexity: 'perplexity', cohere: 'cohere', microsoft: 'microsoft', amazon: 'aws', 'ibm-granite': 'ibm',
  baidu: 'baidu', tencent: 'tencent', bytedance: 'bytedance', 'bytedance-seed': 'bytedance', stepfun: 'stepfun',
  xiaomi: 'xiaomi', upstage: 'upstage', sakana: 'sakana', nousresearch: 'nous', rekaai: 'reka', liquid: 'liquid', morph: 'morph',
};

export function modelBrand(m: AiModel): string | undefined {
  if (m.slug === 'google' && /gemma/i.test(m.name)) return 'gemma';
  return PROVIDER_BRAND[m.slug];
}
