import { toPng, toSvg } from 'html-to-image';
import type { Board, Camera, Doc, El, Flow, FlowStep, Rect } from '@/types';
import { getBoard, useStore } from '@/store';
import { boundsOf, elBounds, rectContains, rectOf } from '@/lib/geometry';
import { makeComponent, makeConnector, makeDraw, makeFrame, makeShape, makeSticky, makeText } from '@/lib/factory';
import { downloadBlob, slugify, uid } from '@/lib/utils';
import { createAndOpenDoc } from '@/persist/documents';

export type ExportScope = 'board' | 'selection';
type CaptureOptions = NonNullable<Parameters<typeof toSvg>[1]>;

const WORLD_ID = 'fr-world';
const MAX_SIDE = 12000;
const DEFAULT_PAD = 48;

// ---------------------------------------------------------------------------------------------
// capture
// ---------------------------------------------------------------------------------------------

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

/** Commit any open text editor and let the canvas paint its final state. */
async function settle(): Promise<void> {
  useStore.getState().setEditing(null);
  const frames = new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  await Promise.race([frames, sleep(300)]); // rAF never fires in a background tab
  try { await document.fonts.ready; } catch { /* no font loading API */ }
}

function worldNode(): HTMLElement {
  const node = document.getElementById(WORLD_ID);
  if (!node) throw new Error('The canvas is not ready yet.');
  return node;
}

/** The canvas background as the user currently sees it (theme aware). */
function canvasColor(from?: Element): string {
  const read = (el: Element | null | undefined) => (el ? getComputedStyle(el).getPropertyValue('--canvas').trim() : '');
  return read(from) || read(document.getElementById(WORLD_ID)) || read(document.documentElement) || '#ffffff';
}

/** Resolve an export scope to element ids. `null` means the whole board. */
function scopeIds(scope: ExportScope | undefined): string[] | null {
  if (scope !== 'selection') return null;
  const board = getBoard();
  const picked = new Set(useStore.getState().selection.filter((id) => board.elements[id]));
  if (!picked.size) return null; // nothing selected: export the whole board

  // a selected frame brings along everything that sits fully inside it
  for (const id of [...picked]) {
    const frame = board.elements[id];
    if (frame.type !== 'frame') continue;
    const outer = rectOf(frame);
    for (const otherId of board.order) {
      const other = board.elements[otherId];
      if (!other || picked.has(otherId)) continue;
      if (rectContains(outer, elBounds(other, board.elements))) picked.add(otherId);
    }
  }
  // …and connectors whose both ends are attached to exported elements
  for (const otherId of board.order) {
    const other = board.elements[otherId];
    if (other?.type !== 'connector') continue;
    if (other.from.bind && other.to.bind && picked.has(other.from.bind) && picked.has(other.to.bind)) picked.add(otherId);
  }
  return board.order.filter((id) => picked.has(id));
}

interface Capture { world: HTMLElement; rect: Rect; options: CaptureOptions }

async function prepare(ids: string[] | null, pad: number): Promise<Capture> {
  await settle();
  const world = worldNode();
  const board = getBoard();
  const all = board.order.filter((id) => board.elements[id]);
  if (!all.length) throw new Error('This board is empty — add something to it before exporting.');
  const list = ids ? ids.filter((id) => board.elements[id]) : all;
  const bounds = boundsOf(list, board.elements);
  if (!bounds) throw new Error('There is nothing to export in the current selection.');

  // whole pixels keep the output crisp
  const x = Math.floor(bounds.x - pad);
  const y = Math.floor(bounds.y - pad);
  const rect: Rect = { x, y, w: Math.max(1, Math.ceil(bounds.x + bounds.w + pad) - x), h: Math.max(1, Math.ceil(bounds.y + bounds.h + pad) - y) };

  const wanted = new Set(list);
  const filter = (node: HTMLElement): boolean => {
    // html-to-image also passes text and comment nodes through the filter
    if (!(node instanceof Element)) return true;
    if (node.hasAttribute('data-export-ignore')) return false;
    const id = node.getAttribute('data-el-id');
    return id === null || wanted.has(id);
  };

  return {
    world,
    rect,
    options: {
      width: rect.w,
      height: rect.h,
      // Re-base the world so the exported rect starts at 0,0 at 100% zoom, whatever the live camera is.
      style: { transform: `translate(${-rect.x}px, ${-rect.y}px) scale(1)`, transformOrigin: '0 0', left: '0px', top: '0px', margin: '0' },
      filter,
      cacheBust: false,
      skipFonts: false,
    },
  };
}

function decodeSvgDataUrl(dataUrl: string): string {
  const comma = dataUrl.indexOf(',');
  if (!dataUrl.startsWith('data:') || comma < 0) throw new Error('Export failed: unexpected SVG output.');
  const head = dataUrl.slice(0, comma);
  const body = dataUrl.slice(comma + 1);
  if (/;base64/i.test(head)) {
    const bin = atob(body);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  return decodeURIComponent(body);
}

function dataUrlToBlob(dataUrl: string): Blob {
  const comma = dataUrl.indexOf(',');
  if (!dataUrl.startsWith('data:') || comma < 0) throw new Error('Export failed: unexpected image output.');
  const head = dataUrl.slice(0, comma);
  const body = dataUrl.slice(comma + 1);
  const mime = /^data:([^;,]+)/.exec(head)?.[1] ?? 'application/octet-stream';
  if (!/;base64/i.test(head)) return new Blob([decodeURIComponent(body)], { type: mime });
  const bin = atob(body);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Put a full-size background rect in as the first child of the root <svg>. */
function withBackground(svg: string, color: string): string {
  return svg.replace(/<svg\b[^>]*>/, (open) => `${open}<rect width="100%" height="100%" fill="${escapeAttr(color)}"/>`);
}

function fileBase(): string {
  return `${slugify(useStore.getState().doc.title)}-${slugify(getBoard().name)}`;
}

/**
 * Render elements of the current board to standalone SVG markup.
 * `ids` null = every element. `rect` is the captured world rectangle (bounds expanded by `pad`).
 */
export async function captureSvg(ids: string[] | null, pad = DEFAULT_PAD): Promise<{ svg: string; rect: Rect }> {
  const cap = await prepare(ids, pad);
  const dataUrl = await toSvg(cap.world, cap.options);
  return { svg: decodeSvgDataUrl(dataUrl), rect: cap.rect };
}

async function renderPng(opts: { scope?: ExportScope; scale?: number; background?: boolean }): Promise<Blob> {
  const cap = await prepare(scopeIds(opts.scope), DEFAULT_PAD);
  const wanted = typeof opts.scale === 'number' && Number.isFinite(opts.scale) && opts.scale > 0 ? opts.scale : 2;
  // never let either side of the bitmap grow past ~12000px
  const pixelRatio = Math.min(wanted, MAX_SIDE / cap.rect.w, MAX_SIDE / cap.rect.h);
  const dataUrl = await toPng(cap.world, {
    ...cap.options,
    pixelRatio,
    ...(opts.background === false ? {} : { backgroundColor: canvasColor(cap.world) }),
  });
  return dataUrlToBlob(dataUrl);
}

// ---------------------------------------------------------------------------------------------
// image exports
// ---------------------------------------------------------------------------------------------

export async function exportSVG(opts: { scope?: ExportScope; background?: boolean } = {}): Promise<void> {
  const { svg } = await captureSvg(scopeIds(opts.scope));
  const out = opts.background === false ? svg : withBackground(svg, canvasColor());
  downloadBlob(new Blob([out], { type: 'image/svg+xml;charset=utf-8' }), `${fileBase()}.svg`);
}

export async function exportPNG(opts: { scope?: ExportScope; scale?: number; background?: boolean } = {}): Promise<void> {
  const blob = await renderPng(opts);
  downloadBlob(blob, `${fileBase()}.png`);
}

/** Best effort: put a PNG of the board/selection on the clipboard. Resolves false when the browser refuses. */
export async function copyPNG(scope: ExportScope = 'board'): Promise<boolean> {
  try {
    if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return false;
    const pending = renderPng({ scope });
    try {
      // Handing over a promise keeps the user gesture alive while rendering (required by Safari).
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pending })]);
    } catch {
      const blob = await pending;
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    }
    return true;
  } catch (err) {
    console.warn('[flowreplay] copy as PNG failed', err);
    return false;
  }
}

// ---------------------------------------------------------------------------------------------
// project file (JSON)
// ---------------------------------------------------------------------------------------------

const INVALID = 'Not a valid FlowReplay project file';
const EL_TYPES = new Set(['shape', 'text', 'sticky', 'draw', 'connector', 'image', 'frame', 'component']);
const TEXT_TYPES = new Set(['shape', 'sticky', 'connector', 'frame', 'component']);

export function exportProjectJSON(): void {
  const doc = useStore.getState().getDocForSave();
  const payload = { app: 'flowreplay', version: 1, exportedAt: new Date().toISOString(), doc };
  downloadBlob(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }), `${slugify(doc.title)}.flowreplay.json`);
}

type Obj = Record<string, any>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';

/** Factory defaults, so a file with a missing optional field still renders. */
function defaultsFor(type: string, raw: Obj): object {
  switch (type) {
    case 'shape': return makeShape('rect', 0, 0);
    case 'text': return makeText(0, 0);
    case 'sticky': return makeSticky(0, 0);
    case 'draw': return makeDraw(0, 0);
    case 'connector': return makeConnector({ x: 0, y: 0 }, { x: 0, y: 0 });
    case 'frame': return makeFrame(0, 0);
    case 'component': return makeComponent(isStr(raw.kind) ? raw.kind : '', 0, 0);
    default: return {};
  }
}

function cleanEnd(end: unknown): Obj | null {
  if (!isObj(end)) return null;
  const out: Obj = { x: isNum(end.x) ? end.x : 0, y: isNum(end.y) ? end.y : 0 };
  if (isStr(end.bind) && end.bind) out.bind = end.bind;
  else if (!isNum(end.x) || !isNum(end.y)) return null; // neither attached nor positioned
  return out;
}

function cleanElement(key: string, raw: unknown): El | null {
  if (!isObj(raw) || !isStr(raw.type) || !EL_TYPES.has(raw.type)) return null;
  // connectors take their geometry from their ends; everything else needs a real box
  if (raw.type !== 'connector' && !(isNum(raw.x) && isNum(raw.y) && isNum(raw.w) && isNum(raw.h))) return null;
  const defaults = defaultsFor(raw.type, raw) as Obj;
  const el: Obj = { ...defaults, ...raw, id: key };
  if (!(isNum(el.x) && isNum(el.y) && isNum(el.w) && isNum(el.h))) return null;

  if (TEXT_TYPES.has(el.type) && !isStr(el.text)) el.text = isStr(defaults.text) ? defaults.text : '';
  if (el.groupIds !== undefined && !(Array.isArray(el.groupIds) && el.groupIds.every(isStr))) delete el.groupIds;

  switch (el.type) {
    case 'image':
      if (!isStr(el.src) || !el.src.startsWith('data:image/')) return null;
      break;
    case 'draw':
      if (!Array.isArray(el.points) || el.points.length % 2 !== 0 || !el.points.every(isNum)) return null;
      break;
    case 'text':
      if (!isObj(el.doc)) el.doc = defaults.doc;
      break;
    case 'connector': {
      const from = cleanEnd(el.from);
      const to = cleanEnd(el.to);
      if (!from || !to) return null;
      el.from = from;
      el.to = to;
      break;
    }
    case 'component':
      if (!isStr(el.kind)) return null;
      break;
  }
  return el as El;
}

function cleanCamera(raw: unknown): Camera | undefined {
  if (!isObj(raw) || !isNum(raw.x) || !isNum(raw.y) || !isNum(raw.z) || raw.z <= 0) return undefined;
  return { x: raw.x, y: raw.y, z: Math.min(8, Math.max(0.1, raw.z)) };
}

function cleanBoard(raw: Obj, index: number, usedIds: Set<string>): Board {
  const elements: Record<string, El> = {};
  if (isObj(raw.elements)) {
    for (const [key, value] of Object.entries(raw.elements)) {
      if (!key || key === '__proto__') continue;
      const el = cleanElement(key, value);
      if (el) elements[key] = el;
    }
  }
  const has = (id: unknown): id is string => isStr(id) && Object.prototype.hasOwnProperty.call(elements, id);

  // connector ends may only stay attached to elements that survived
  for (const el of Object.values(elements)) {
    if (el.type !== 'connector') continue;
    for (const end of [el.from, el.to]) {
      if (end.bind !== undefined && (!has(end.bind) || end.bind === el.id)) delete end.bind;
    }
  }

  // z-order: what the file says (valid, de-duplicated), then anything it forgot
  const order: string[] = [];
  const seen = new Set<string>();
  for (const id of Array.isArray(raw.order) ? raw.order : []) {
    if (has(id) && !seen.has(id)) { seen.add(id); order.push(id); }
  }
  for (const id of Object.keys(elements)) {
    if (!seen.has(id)) { seen.add(id); order.push(id); }
  }

  const flowIds = new Set<string>();
  const flows: Flow[] = (Array.isArray(raw.flows) ? raw.flows : []).filter(isObj).map((f: Obj, fi: number): Flow => {
    const stepIds = new Set<string>();
    const steps: FlowStep[] = (Array.isArray(f.steps) ? f.steps : []).filter(isObj).map((s: Obj): FlowStep => {
      const id = isStr(s.id) && s.id && !stepIds.has(s.id) ? s.id : uid('st');
      stepIds.add(id);
      return {
        id,
        title: isStr(s.title) ? s.title : '',
        body: isStr(s.body) ? s.body : '',
        targets: Array.isArray(s.targets) ? [...new Set<string>(s.targets.filter(has))] : [],
      };
    });
    const id = isStr(f.id) && f.id && !flowIds.has(f.id) ? f.id : uid('fl');
    flowIds.add(id);
    return { id, name: isStr(f.name) && f.name ? f.name : `Walkthrough ${fi + 1}`, steps };
  });

  const id = isStr(raw.id) && raw.id && !usedIds.has(raw.id) ? raw.id : uid('b');
  usedIds.add(id);
  const camera = cleanCamera(raw.camera);
  return {
    id,
    name: isStr(raw.name) && raw.name.trim() ? raw.name : `Board ${index + 1}`,
    elements,
    order,
    flows,
    ...(camera ? { camera } : {}),
  };
}

/** Validate untrusted JSON into a document that is safe to load. Throws on anything that is not a project. */
function cleanDoc(raw: unknown): Doc {
  let src: unknown = raw;
  if (isObj(raw) && isObj(raw.doc) && !Array.isArray(raw.boards)) {
    // wrapper written by exportProjectJSON
    if (raw.app !== undefined && raw.app !== 'flowreplay') throw new Error(INVALID);
    if (raw.version !== undefined && raw.version !== 1) throw new Error(INVALID);
    src = raw.doc;
  }
  if (!isObj(src) || !isStr(src.title) || !Array.isArray(src.boards) || !src.boards.length) throw new Error(INVALID);
  const usedIds = new Set<string>();
  const boards = src.boards.filter(isObj).map((b: Obj, i: number) => cleanBoard(b, i, usedIds));
  if (!boards.length) throw new Error(INVALID);
  const now = Date.now();
  return {
    id: uid('doc'), // always a new id: an import never overwrites an existing document
    title: src.title.slice(0, 200),
    boards,
    createdAt: isNum(src.createdAt) ? src.createdAt : now,
    updatedAt: now,
  };
}

export async function importProjectFile(file: File): Promise<void> {
  let doc: Doc;
  try {
    doc = cleanDoc(JSON.parse(await file.text()));
  } catch {
    throw new Error(INVALID);
  }
  await createAndOpenDoc(doc);
}

/** Ask for a .json project file and open it as a new document. Resolves once the import finished or was cancelled. */
export function pickAndImportProject(): Promise<void> {
  return new Promise<void>((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.hidden = true;
    input.style.display = 'none';
    const finish = () => { input.remove(); resolve(); };
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      if (file) {
        try {
          await importProjectFile(file);
        } catch (err) {
          alert(err instanceof Error ? err.message : String(err));
        }
      }
      finish();
    }, { once: true });
    input.addEventListener('cancel', finish, { once: true });
    document.body.appendChild(input);
    input.click();
  });
}
