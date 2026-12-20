/**
 * AI models from OpenRouter's public catalogue (free, no key, CORS-enabled), trimmed to what the
 * library needs. This file has no imports so `scripts/update-model-snapshot.ts` can run it in Node.
 */

export const MODELS_URL = 'https://openrouter.ai/api/v1/models';

export interface AiModel {
  /** Model name without the provider prefix, e.g. "Claude Fable 5.2". */
  name: string;
  /** Provider as the catalogue names it, e.g. "Anthropic". */
  provider: string;
  /** Provider part of the model id, e.g. "anthropic". */
  slug: string;
  /** When the model was added to the catalogue, in unix seconds. */
  created: number;
  /** Replies in text only: a language model rather than an image, audio or video generator. */
  text: boolean;
}

/** `[name, provider, slug, created, text]`: the compact form kept in the bundle and in localStorage. */
export type PackedModel = [string, string, string, number, 0 | 1];

export const pack = (m: AiModel): PackedModel => [m.name, m.provider, m.slug, m.created, m.text ? 1 : 0];
export const unpack = (p: PackedModel): AiModel => ({ name: p[0], provider: p[1], slug: p[2], created: p[3], text: p[4] === 1 });

export function isPacked(v: unknown): v is PackedModel {
  return (
    Array.isArray(v) && v.length === 5 && typeof v[0] === 'string' && typeof v[1] === 'string' &&
    typeof v[2] === 'string' && typeof v[3] === 'number' && (v[4] === 0 || v[4] === 1)
  );
}

const titleCase = (slug: string) =>
  slug.replace(/(^|[-_])([a-z])/g, (_m, sep: string, c: string) => (sep ? ' ' : '') + c.toUpperCase());

/** The catalogue's `/models` response as a list of distinct models, newest first. Throws on an unexpected shape. */
export function normalizeModels(json: unknown): AiModel[] {
  const data = json && typeof json === 'object' ? (json as { data?: unknown }).data : undefined;
  if (!Array.isArray(data)) throw new Error('Unexpected model list');
  const seen = new Map<string, AiModel>();
  for (const raw of data) {
    if (!raw || typeof raw !== 'object') continue;
    const { id, name, created, architecture } = raw as Record<string, unknown>;
    if (typeof id !== 'string' || typeof name !== 'string') continue;
    // skip variants of a listed model (:free, :batch, :tee…), moving aliases (~…-latest) and OpenRouter's own routers
    if (id.includes(':') || id.startsWith('~')) continue;
    const slash = id.indexOf('/');
    const slug = slash > 0 ? id.slice(0, slash) : '';
    if (!slug || slug === 'openrouter') continue;
    const cut = name.indexOf(': ');
    const label = (cut > 0 ? name.slice(cut + 2) : name).trim().slice(0, 80);
    if (!label) continue;
    const outputs = architecture && typeof architecture === 'object'
      ? (architecture as { output_modalities?: unknown }).output_modalities
      : undefined;
    const model: AiModel = {
      name: label,
      provider: (cut > 0 ? name.slice(0, cut).trim() : titleCase(slug)).slice(0, 40),
      slug,
      created: typeof created === 'number' && Number.isFinite(created) ? created : 0,
      text: !Array.isArray(outputs) || (outputs.length > 0 && outputs.every((o) => o === 'text')),
    };
    const key = `${model.provider}|${model.name}`.toLowerCase();
    const prev = seen.get(key);
    if (!prev || model.created > prev.created) seen.set(key, model);
  }
  return [...seen.values()].sort((a, b) => b.created - a.created || a.name.localeCompare(b.name));
}

/** Providers featured in the library before anything is searched, in display order. */
const FEATURED = ['openai', 'anthropic', 'google', 'x-ai', 'meta', 'mistralai', 'deepseek', 'qwen', 'moonshotai'];
const groupOf = (slug: string) => (slug === 'meta-llama' ? 'meta' : slug);

/** The newest language model of each featured provider. */
export function latestByProvider(models: AiModel[], limit = 8): AiModel[] {
  const newest = new Map<string, AiModel>();
  for (const m of models) {
    const group = groupOf(m.slug);
    if (!m.text || !FEATURED.includes(group)) continue;
    const prev = newest.get(group);
    if (!prev || m.created > prev.created) newest.set(group, m);
  }
  return [...newest.entries()]
    .sort(([a], [b]) => FEATURED.indexOf(a) - FEATURED.indexOf(b))
    .map(([, m]) => m)
    .slice(0, limit);
}
