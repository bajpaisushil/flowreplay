import type { Pt } from '@/types';
import { useStore } from '@/store';
import { makeText } from '@/lib/factory';
import { insertImageFiles, pointerState } from './images';

let memory: string | null = null;

/** Where a keyboard paste should land: under the cursor when it is over the canvas. */
export function pasteTarget(): Pt | undefined {
  return pointerState.inside ? pointerState.world : undefined;
}

export function rememberPayload(p: string | null) {
  if (p) memory = p;
}

export async function copySelection(): Promise<void> {
  const payload = useStore.getState().copyPayload();
  if (!payload) return;
  memory = payload;
  try { await navigator.clipboard.writeText(payload); } catch { /* in-memory fallback is enough */ }
}

export async function cutSelection(): Promise<void> {
  await copySelection();
  useStore.getState().deleteSelection();
}

/** Paste text from anywhere: FlowReplay elements become elements, anything else becomes a text block. */
export function pasteText(text: string, at?: Pt): boolean {
  const s = useStore.getState();
  if (s.pastePayload(text, at)) return true;
  const trimmed = text.trim();
  if (!trimmed) return false;
  const c = at ?? s.viewCenter();
  const long = trimmed.length > 80 || trimmed.includes('\n');
  s.addElements([makeText(c.x, c.y, { text: trimmed, ...(long ? { autoWidth: false, w: 420 } : {}) })]);
  s.setTool('select');
  return true;
}

export async function pasteFromClipboard(at?: Pt): Promise<void> {
  try {
    if (navigator.clipboard?.read) {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const type = item.types.find((t) => t.startsWith('image/'));
        if (type) {
          const blob = await item.getType(type);
          await insertImageFiles([new File([blob], 'pasted', { type })], at);
          return;
        }
      }
    }
    const text = await navigator.clipboard.readText();
    if (text && pasteText(text, at)) return;
  } catch {
    /* permission denied: fall through to the in-memory copy */
  }
  if (memory) useStore.getState().pastePayload(memory, at);
}
