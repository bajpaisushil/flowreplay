import type { JSONContent } from '@tiptap/core';
import type {
  Board, Color, ComponentEl, ConnectorEl, ConnectorEnd, Doc, DrawEl, FrameEl, ImageEl, ShapeEl, ShapeKind, StickyEl, TextEl,
} from '@/types';
import { CATALOG_BY_ID } from '@/library/catalog';
import { uid } from './utils';

export function textDoc(text = ''): JSONContent {
  const lines = text.split('\n');
  return {
    type: 'doc',
    content: lines.map((line) => (line ? { type: 'paragraph', content: [{ type: 'text', text: line }] } : { type: 'paragraph' })),
  };
}

export function makeShape(shape: ShapeKind, x: number, y: number, w = 160, h = 80, o: Partial<ShapeEl> = {}): ShapeEl {
  return { id: uid('s'), type: 'shape', shape, x, y, w, h, text: '', color: 'ink', fill: 'none', strokeWidth: 2, strokeStyle: 'solid', fontSize: 15, ...o };
}

export function makeText(x: number, y: number, o: Partial<TextEl> & { text?: string } = {}): TextEl {
  const { text, ...rest } = o;
  return { id: uid('t'), type: 'text', x, y, w: 8, h: 24, doc: textDoc(text ?? ''), autoWidth: true, color: 'ink', fontSize: 16, ...rest };
}

export function makeSticky(x: number, y: number, o: Partial<StickyEl> = {}): StickyEl {
  return { id: uid('n'), type: 'sticky', x, y, w: 180, h: 180, text: '', color: 'amber', fontSize: 16, ...o };
}

export function makeDraw(x: number, y: number, o: Partial<DrawEl> = {}): DrawEl {
  return { id: uid('d'), type: 'draw', x, y, w: 0, h: 0, points: [0, 0], color: 'ink', strokeWidth: 2.5, ...o };
}

export function makeConnector(from: ConnectorEnd, to: ConnectorEnd, o: Partial<ConnectorEl> = {}): ConnectorEl {
  return {
    id: uid('c'), type: 'connector', x: 0, y: 0, w: 0, h: 0, from, to, routing: 'elbow', startHead: 'none', endHead: 'triangle',
    text: '', color: 'ink', strokeWidth: 2, strokeStyle: 'solid', ...o,
  };
}

/** Connector attached to two elements by id. */
export function link(fromId: string, toId: string, o: Partial<ConnectorEl> = {}): ConnectorEl {
  return makeConnector({ x: 0, y: 0, bind: fromId }, { x: 0, y: 0, bind: toId }, o);
}

export function makeImage(src: string, x: number, y: number, w: number, h: number): ImageEl {
  return { id: uid('i'), type: 'image', x, y, w, h, src };
}

export function makeFrame(x: number, y: number, w = 640, h = 400, o: Partial<FrameEl> = {}): FrameEl {
  return { id: uid('f'), type: 'frame', x, y, w, h, text: 'Section', color: 'gray', ...o };
}

export function makeComponent(kind: string, x: number, y: number, o: Partial<ComponentEl> = {}): ComponentEl {
  const item = CATALOG_BY_ID[kind];
  return {
    id: uid('k'), type: 'component', kind, x, y, w: 168, h: 64, text: item?.label ?? 'Component',
    color: (item?.color ?? 'gray') as Color, fill: 'tint', variant: 'card', ...o,
  };
}

export function makeBoard(name = 'Board 1'): Board {
  return { id: uid('b'), name, elements: {}, order: [], flows: [] };
}

export function makeDoc(title = 'Untitled'): Doc {
  const now = Date.now();
  return { id: uid('doc'), title, boards: [makeBoard()], createdAt: now, updatedAt: now };
}
