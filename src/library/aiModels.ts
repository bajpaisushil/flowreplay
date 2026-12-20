import { useEffect, useSyncExternalStore } from 'react';
import { SNAPSHOT, SNAPSHOT_AT } from './aiModelsSnapshot';
import { MODELS_URL, isPacked, normalizeModels, pack, unpack, type AiModel } from './modelList';

/**
 * The AI model list shown in the library. It starts from the copy bundled with the app (or a newer one
 * cached in localStorage) and refreshes from OpenRouter's public catalogue when the library opens and
 * the list is more than a day old. Nothing about the user or their documents is sent.
 */
export interface ModelList {
  models: AiModel[];
  /** When the list was fetched, in ms. */
  at: number;
  source: 'bundled' | 'live';
  status: 'idle' | 'loading' | 'error';
}

const CACHE_KEY = 'flowreplay:models';
const MAX_AGE = 24 * 60 * 60 * 1000;
const TIMEOUT = 15_000;

let state: ModelList | null = null;
const listeners = new Set<() => void>();

function readCache(): ModelList | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as { at?: unknown; models?: unknown };
    if (typeof v.at !== 'number' || !Array.isArray(v.models)) return null;
    const models = v.models.filter(isPacked).map(unpack);
    return models.length ? { models, at: v.at, source: 'live', status: 'idle' } : null;
  } catch {
    return null;
  }
}

function current(): ModelList {
  if (!state) {
    const cached = readCache();
    // an app update can bring a bundled list newer than an old cache
    state = cached && cached.at >= SNAPSHOT_AT
      ? cached
      : { models: SNAPSHOT.map(unpack), at: SNAPSHOT_AT, source: 'bundled', status: 'idle' };
  }
  return state;
}

function update(patch: Partial<ModelList>) {
  state = { ...current(), ...patch };
  listeners.forEach((l) => l());
}

let inflight: Promise<void> | null = null;

/** Fetch the latest list now. Failures keep the list we have and set `status: 'error'`. */
export function refreshModels(): Promise<void> {
  if (inflight) return inflight;
  update({ status: 'loading' });
  inflight = (async () => {
    try {
      const res = await fetch(MODELS_URL, {
        headers: { Accept: 'application/json' },
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: AbortSignal.timeout(TIMEOUT),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const models = normalizeModels(await res.json());
      if (models.length < 20) throw new Error('Model list too short');
      const at = Date.now();
      update({ models, at, source: 'live', status: 'idle' });
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify({ at, models: models.map(pack) }));
      } catch {
        /* storage full or blocked: the list still lives in memory for this session */
      }
    } catch {
      update({ status: 'error' });
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

let autoTried = false;

/** Refresh once per session when the list is more than a day old. */
function refreshIfStale() {
  if (autoTried || Date.now() - current().at < MAX_AGE) return;
  autoTried = true;
  void refreshModels();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** The model list; mounting it is what triggers the daily refresh, so only the library calls it. */
export function useModelList(): ModelList {
  const list = useSyncExternalStore(subscribe, current);
  useEffect(refreshIfStale, []);
  return list;
}
