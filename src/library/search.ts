import { CATALOG_BY_ID, SERVICES, type NamedService } from './catalog';
import type { AiModel } from './modelList';

export const searchTerms = (q: string) => q.toLowerCase().split(/\s+/).filter(Boolean);

/** 0 when `hay` starts with `t`, 1 when a word does, 2 when it only appears mid-word, -1 when absent. */
function termScore(hay: string, t: string): number {
  let i = hay.indexOf(t);
  if (i < 0) return -1;
  if (i === 0) return 0;
  while (i > 0) {
    if (!/[a-z0-9]/.test(hay[i - 1])) return 1;
    i = hay.indexOf(t, i + 1);
  }
  return 2;
}

/** How well `text` matches every term: lower is better, -1 when a term is missing. */
export function matchScore(text: string, terms: string[]): number {
  const hay = text.toLowerCase();
  let total = 0;
  for (const t of terms) {
    const s = termScore(hay, t);
    if (s < 0) return -1;
    total += s;
  }
  return total;
}

/** Well-known products by name first, then by the kind of thing they are ("chat" finds Slack). */
export function searchServices(terms: string[]): NamedService[] {
  const hits: { s: NamedService; score: number }[] = [];
  for (const s of SERVICES) {
    let score = matchScore(s.name, terms);
    if (score < 0) {
      score = matchScore(`${s.name} ${CATALOG_BY_ID[s.kind]?.label ?? ''}`, terms);
      if (score >= 0) score += 10;
    }
    if (score >= 0) hits.push({ s, score });
  }
  return hits.sort((a, b) => a.score - b.score).map((h) => h.s);
}

/** AI models by name first, then by provider; newest first among equally good matches. */
export function searchModels(models: AiModel[], terms: string[]): AiModel[] {
  const hits: { m: AiModel; score: number }[] = [];
  for (const m of models) {
    let score = matchScore(m.name, terms);
    if (score < 0) {
      score = matchScore(`${m.name} ${m.provider} ${m.slug}`, terms);
      if (score >= 0) score += 10;
    }
    if (score >= 0) hits.push({ m, score });
  }
  return hits.sort((a, b) => a.score - b.score || b.m.created - a.m.created).map((h) => h.m);
}
