import type { DragEvent } from 'react';
import type { El } from '@/types';
import { makeComponent } from '@/lib/factory';
import { CATALOG } from './catalog';
import { FLOW_NODES } from './flowNodes';
import { PATTERNS } from './patterns';

/** Drag-and-drop bridge between the library panel and the canvas. */
export const LIB_MIME = 'application/x-flowreplay';

/**
 * `text` / `sub` override a component's label and sublabel. `icon` makes it an icon-only component
 * showing that brand logo, with no label: names can be typed on later.
 */
export type LibPayload = { kind: 'component' | 'flow' | 'pattern'; id: string; text?: string; sub?: string; icon?: string };

/** Icon-only components are square, a card's height. */
export const ICON_SIZE = 64;

/** Call from a library item's `onDragStart`. */
export function setDragPayload(e: DragEvent, p: LibPayload): void {
  e.dataTransfer.setData(LIB_MIME, JSON.stringify(p));
  e.dataTransfer.effectAllowed = 'copy';
}

/** Fresh elements for a library item at local coordinates, or null when the item is unknown. */
export function buildLibraryItem(p: LibPayload): El[] | null {
  switch (p.kind) {
    case 'component': {
      const item = CATALOG.find((c) => c.id === p.id);
      if (!item) return null;
      if (p.icon) return [makeComponent(item.id, 0, 0, { icon: p.icon, text: '', variant: 'icon', w: ICON_SIZE, h: ICON_SIZE })];
      return [makeComponent(item.id, 0, 0, { ...(p.text ? { text: p.text } : {}), ...(p.sub ? { sub: p.sub } : {}) })];
    }
    case 'flow': {
      const node = FLOW_NODES.find((n) => n.id === p.id);
      return node ? [node.make()] : null;
    }
    case 'pattern': {
      const pattern = PATTERNS.find((x) => x.id === p.id);
      return pattern ? pattern.build() : null;
    }
    default:
      return null;
  }
}

/** Elements for a library drag dropped on the canvas, or null when the drop is not from the library. */
export function resolveLibraryDrop(dt: DataTransfer): El[] | null {
  const raw = dt.getData(LIB_MIME);
  if (!raw) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object') return null;
  const { kind, id, text, sub, icon } = data as Partial<Record<keyof LibPayload, unknown>>;
  if (typeof id !== 'string' || (kind !== 'component' && kind !== 'flow' && kind !== 'pattern')) return null;
  const label = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : undefined);
  const logo = typeof icon === 'string' && /^[a-z0-9-]{1,48}$/.test(icon) ? icon : undefined;
  return buildLibraryItem({ kind, id, text: label(text), sub: label(sub), icon: logo });
}
