import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import type { Board, Camera, ConnectorEl, Doc, El, Flow, FlowStep, Playback, Pt, Rect, Tool } from '@/types';
import { boundsOf, elBounds, resolveConnector, translateEl, unionRects } from '@/lib/geometry';
import { makeBoard, makeDoc } from '@/lib/factory';
import { clamp, uid } from '@/lib/utils';

export interface Prefs { theme: 'light' | 'dark'; grid: boolean; snap: boolean }
interface Snap { boards: Board[]; boardId: string }
export type ElPatch = Record<string, any>;
export type AlignMode = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';
export type Panel = 'library' | 'replay' | null;
export type DialogName = 'documents' | 'templates' | 'shortcuts' | null;

export const GRID = 20;
const PREFS_KEY = 'flowreplay:prefs';
export const CLIP_MARK = 'flowreplay/clipboard';

function loadPrefs(): Prefs {
  const base: Prefs = {
    theme: typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
    grid: true,
    snap: false,
  };
  try {
    return { ...base, ...JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') };
  } catch {
    return base;
  }
}

export interface AppState {
  doc: Doc;
  boardId: string;
  selection: string[];
  tool: Tool;
  camera: Camera;
  viewport: { w: number; h: number };
  editingId: string | null;
  past: Snap[];
  future: Snap[];
  playback: Playback | null;
  panel: Panel;
  dialog: DialogName;
  activeFlowId: string | null;
  prefs: Prefs;
  saveState: 'saved' | 'saving' | 'dirty';
  pendingFit: boolean;

  // document
  loadDoc(doc: Doc): void;
  /** Current doc with the live camera folded into the active board; use this for saving/exporting. */
  getDocForSave(): Doc;
  setTitle(title: string): void;
  setSaveState(s: AppState['saveState']): void;
  setDialog(d: DialogName): void;
  setPanel(p: Panel): void;

  // boards
  addBoard(name?: string): void;
  renameBoard(id: string, name: string): void;
  duplicateBoard(id: string): void;
  deleteBoard(id: string): void;
  switchBoard(id: string): void;

  // elements
  addElements(els: El[], select?: boolean): void;
  /** Clone (fresh ids), centre on `at` (world) or the viewport centre, add and select. Returns new ids. */
  insertElements(els: El[], at?: Pt): string[];
  updateElements(ids: string[], patch: ElPatch | ((el: El) => ElPatch)): void;
  /** Update without creating an undo entry (measurement, in-gesture updates). */
  patchSilent(id: string, patch: ElPatch): void;
  deleteElements(ids: string[]): void;
  deleteSelection(): void;
  moveBy(ids: string[], dx: number, dy: number): void;

  // selection / tools
  select(ids: string[], expandGroups?: boolean): void;
  selectAll(): void;
  setTool(tool: Tool): void;
  setEditing(id: string | null): void;

  // clipboard
  copyPayload(): string | null;
  pastePayload(text: string, at?: Pt): boolean;
  duplicateSelection(): void;

  // arrange
  align(mode: AlignMode): void;
  distribute(axis: 'h' | 'v'): void;
  group(): void;
  ungroup(): void;
  reorder(mode: 'front' | 'back' | 'forward' | 'backward'): void;
  toggleLock(): void;

  // history
  undo(): void;
  redo(): void;
  beginGesture(): void;
  endGesture(): void;

  // camera
  setViewport(w: number, h: number): void;
  setCamera(c: Camera): void;
  zoomBy(factor: number, center?: Pt): void;
  zoomTo(z: number): void;
  fitToScreen(animate?: boolean): void;
  fitBounds(r: Rect, opts?: { padding?: number; maxZoom?: number; animate?: boolean; duration?: number }): void;
  viewCenter(): Pt;
  screenToWorld(p: Pt): Pt;

  // flows (walkthroughs)
  addFlow(name?: string, steps?: FlowStep[]): string;
  renameFlow(id: string, name: string): void;
  deleteFlow(id: string): void;
  setActiveFlow(id: string | null): void;
  addStep(flowId: string, step?: Partial<FlowStep>, index?: number): string;
  updateStep(flowId: string, stepId: string, patch: Partial<FlowStep>): void;
  deleteStep(flowId: string, stepId: string): void;
  moveStep(flowId: string, from: number, to: number): void;

  // playback
  startPlayback(flowId: string, index?: number): void;
  setPlaybackIndex(i: number): void;
  setPlaying(p: boolean): void;
  setSpeed(s: number): void;
  stopPlayback(): void;

  // prefs
  setTheme(t: Prefs['theme']): void;
  toggleGrid(): void;
  toggleSnap(): void;
}

let gestureSnap: Snap | null = null;
let camAnim = 0;

export const currentBoard = (s: Pick<AppState, 'doc' | 'boardId'>): Board =>
  s.doc.boards.find((b) => b.id === s.boardId) ?? s.doc.boards[0];

function outerGroup(el: El | undefined): string | undefined {
  return el?.groupIds?.length ? el.groupIds[el.groupIds.length - 1] : undefined;
}

export function expandGroupIds(ids: string[], board: Board): string[] {
  const out = new Set(ids);
  const groups = new Set<string>();
  for (const id of ids) {
    const g = outerGroup(board.elements[id]);
    if (g) groups.add(g);
  }
  if (groups.size) {
    for (const id of board.order) {
      const el = board.elements[id];
      if (el?.groupIds?.some((g) => groups.has(g))) out.add(id);
    }
  }
  return board.order.filter((id) => out.has(id));
}

/** Clone elements with fresh ids, remapping groups and connector bindings. Bindings to elements outside the set are dropped. */
export function cloneElements(els: El[], sourceMap: Record<string, El>, dx = 0, dy = 0): El[] {
  const idMap = new Map<string, string>();
  const groupMap = new Map<string, string>();
  for (const el of els) idMap.set(el.id, uid(el.id.slice(0, 1) || 'e'));
  return els.map((el) => {
    let next: El = { ...el, id: idMap.get(el.id)! };
    if (el.groupIds?.length) {
      next.groupIds = el.groupIds.map((g) => {
        if (!groupMap.has(g)) groupMap.set(g, uid('g'));
        return groupMap.get(g)!;
      });
    }
    if (next.type === 'connector') {
      const src = el as ConnectorEl;
      const r = resolveConnector(src, sourceMap);
      const fix = (end: ConnectorEl['from'], p: Pt) =>
        end.bind && idMap.has(end.bind) ? { ...end, bind: idMap.get(end.bind)! } : { x: end.bind ? p.x : end.x, y: end.bind ? p.y : end.y };
      next = { ...next, from: fix(src.from, r.p1), to: fix(src.to, r.p2) };
    }
    return translateEl(next, dx, dy);
  });
}

/** Group the selection into movable units (a group moves as one). Fully-attached connectors are skipped. */
function selectionUnits(ids: string[], board: Board): { ids: string[]; rect: Rect }[] {
  const byKey = new Map<string, string[]>();
  for (const id of ids) {
    const el = board.elements[id];
    if (!el) continue;
    if (el.type === 'connector' && (el.from.bind || el.to.bind)) continue;
    const key = outerGroup(el) ?? id;
    byKey.set(key, [...(byKey.get(key) ?? []), id]);
  }
  const units: { ids: string[]; rect: Rect }[] = [];
  for (const list of byKey.values()) {
    const rect = boundsOf(list, board.elements);
    if (rect) units.push({ ids: list, rect });
  }
  return units;
}

/** True when two board lists hold the same elements, order and flows (camera ignored). Used to skip no-op undo entries. */
function sameContent(a: Board[], b: Board[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  return a.every((x, i) => {
    const y = b[i];
    if (x === y) return true;
    if (x.id !== y.id || x.name !== y.name || x.flows !== y.flows || x.order.length !== y.order.length) return false;
    for (let k = 0; k < x.order.length; k++) {
      if (x.order[k] !== y.order[k] || x.elements[x.order[k]] !== y.elements[y.order[k]]) return false;
    }
    return true;
  });
}

export const useStore = create<AppState>()(
  subscribeWithSelector((set, get) => {
    const snapOf = (s: AppState): Snap => ({ boards: s.doc.boards, boardId: s.boardId });

    /** Replace boards, recording an undo entry unless inside a gesture or `history` is false. */
    const applyBoards = (boards: Board[], extra: Partial<AppState> = {}, history = true) =>
      set((s) => ({
        doc: { ...s.doc, boards, updatedAt: Date.now() },
        ...(history && !gestureSnap ? { past: [...s.past, snapOf(s)].slice(-200), future: [] } : {}),
        ...extra,
      }));

    const commit = (fn: (b: Board) => Board, extra: Partial<AppState> = {}, history = true) => {
      const s = get();
      const id = currentBoard(s).id;
      applyBoards(s.doc.boards.map((b) => (b.id === id ? fn(b) : b)), extra, history);
    };

    const savePrefs = (prefs: Prefs) => {
      try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* ignore */ }
      return { prefs };
    };

    const animateCamera = (target: Camera, duration: number) => {
      cancelAnimationFrame(camAnim);
      const start = get().camera;
      const t0 = performance.now();
      const tick = (now: number) => {
        const t = clamp((now - t0) / duration, 0, 1);
        const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        // interpolate zoom geometrically so the motion feels uniform
        const z = start.z * Math.pow(target.z / start.z, e);
        set({ camera: { x: start.x + (target.x - start.x) * e, y: start.y + (target.y - start.y) * e, z } });
        if (t < 1) camAnim = requestAnimationFrame(tick);
      };
      camAnim = requestAnimationFrame(tick);
    };

    const initial = makeDoc();

    return {
      doc: initial,
      boardId: initial.boards[0].id,
      selection: [],
      tool: 'select',
      camera: { x: 0, y: 0, z: 1 },
      viewport: { w: typeof window !== 'undefined' ? window.innerWidth : 1280, h: typeof window !== 'undefined' ? window.innerHeight : 800 },
      editingId: null,
      past: [],
      future: [],
      playback: null,
      panel: null,
      dialog: null,
      activeFlowId: null,
      prefs: loadPrefs(),
      saveState: 'saved',
      pendingFit: false,

      loadDoc(doc) {
        gestureSnap = null;
        cancelAnimationFrame(camAnim);
        const board = doc.boards[0];
        set({
          doc, boardId: board.id, selection: [], editingId: null, past: [], future: [], playback: null, tool: 'select',
          activeFlowId: board.flows[0]?.id ?? null, camera: board.camera ?? { x: 0, y: 0, z: 1 }, pendingFit: !board.camera,
          saveState: 'saved',
        });
        if (!board.camera) requestAnimationFrame(() => { if (get().pendingFit) { set({ pendingFit: false }); get().fitToScreen(); } });
      },
      getDocForSave() {
        const s = get();
        return { ...s.doc, boards: s.doc.boards.map((b) => (b.id === s.boardId ? { ...b, camera: s.camera } : b)) };
      },
      setTitle(title) { set((s) => ({ doc: { ...s.doc, title, updatedAt: Date.now() } })); },
      setSaveState(saveState) { set({ saveState }); },
      setDialog(dialog) { set({ dialog }); },
      setPanel(panel) { set({ panel }); },

      addBoard(name) {
        const s = get();
        const board = makeBoard(name ?? `Board ${s.doc.boards.length + 1}`);
        const boards = s.doc.boards.map((b) => (b.id === s.boardId ? { ...b, camera: s.camera } : b));
        applyBoards([...boards, board], { boardId: board.id, selection: [], editingId: null, camera: { x: 0, y: 0, z: 1 }, activeFlowId: null });
      },
      renameBoard(id, name) {
        applyBoards(get().doc.boards.map((b) => (b.id === id ? { ...b, name: name.trim() || b.name } : b)));
      },
      duplicateBoard(id) {
        const s = get();
        const src = s.doc.boards.find((b) => b.id === id);
        if (!src) return;
        const els = src.order.map((eid) => src.elements[eid]).filter(Boolean);
        const idMap = new Map<string, string>();
        const cloned = els.map((el) => {
          const nid = uid(el.id.slice(0, 1) || 'e');
          idMap.set(el.id, nid);
          return { ...el, id: nid } as El;
        }).map((el) => {
          if (el.type !== 'connector') return el;
          const re = (e: ConnectorEl['from']) => (e.bind && idMap.has(e.bind) ? { ...e, bind: idMap.get(e.bind)! } : e);
          return { ...el, from: re(el.from), to: re(el.to) };
        });
        const copy: Board = {
          id: uid('b'), name: `${src.name} copy`, camera: id === s.boardId ? s.camera : src.camera,
          elements: Object.fromEntries(cloned.map((e) => [e.id, e])), order: cloned.map((e) => e.id),
          flows: src.flows.map((f) => ({
            ...f, id: uid('fl'),
            steps: f.steps.map((st) => ({ ...st, id: uid('st'), targets: st.targets.map((t) => idMap.get(t) ?? t) })),
          })),
        };
        const boards = s.doc.boards.map((b) => (b.id === s.boardId ? { ...b, camera: s.camera } : b));
        const idx = boards.findIndex((b) => b.id === id);
        boards.splice(idx + 1, 0, copy);
        applyBoards(boards, { boardId: copy.id, selection: [], editingId: null, camera: copy.camera ?? { x: 0, y: 0, z: 1 }, activeFlowId: copy.flows[0]?.id ?? null });
      },
      deleteBoard(id) {
        const s = get();
        if (s.doc.boards.length <= 1) return;
        const idx = s.doc.boards.findIndex((b) => b.id === id);
        const boards = s.doc.boards.filter((b) => b.id !== id);
        if (id === s.boardId) {
          const next = boards[Math.max(0, idx - 1)];
          applyBoards(boards, { boardId: next.id, selection: [], editingId: null, camera: next.camera ?? { x: 0, y: 0, z: 1 }, activeFlowId: next.flows[0]?.id ?? null });
        } else applyBoards(boards);
      },
      switchBoard(id) {
        const s = get();
        if (id === s.boardId) return;
        const next = s.doc.boards.find((b) => b.id === id);
        if (!next) return;
        cancelAnimationFrame(camAnim);
        set({
          doc: { ...s.doc, boards: s.doc.boards.map((b) => (b.id === s.boardId ? { ...b, camera: s.camera } : b)) },
          boardId: id, selection: [], editingId: null, playback: null, activeFlowId: next.flows[0]?.id ?? null,
          camera: next.camera ?? { x: 0, y: 0, z: 1 },
        });
        if (!next.camera) get().fitToScreen();
      },

      addElements(els, select = true) {
        if (!els.length) return;
        commit((b) => {
          const elements = { ...b.elements };
          for (const el of els) elements[el.id] = el;
          const frames = els.filter((e) => e.type === 'frame').map((e) => e.id);
          const rest = els.filter((e) => e.type !== 'frame').map((e) => e.id);
          // frames sit behind everything else
          const lastFrame = b.order.reduce((acc, id, i) => (b.elements[id]?.type === 'frame' ? i : acc), -1);
          const order = [...b.order.slice(0, lastFrame + 1), ...frames, ...b.order.slice(lastFrame + 1), ...rest];
          return { ...b, elements, order };
        }, select ? { selection: els.map((e) => e.id) } : {});
      },
      insertElements(els, at) {
        if (!els.length) return [];
        const map = Object.fromEntries(els.map((e) => [e.id, e]));
        const rect = unionRects(els.map((e) => elBounds(e, map)));
        const c = at ?? get().viewCenter();
        const dx = rect ? Math.round(c.x - (rect.x + rect.w / 2)) : 0;
        const dy = rect ? Math.round(c.y - (rect.y + rect.h / 2)) : 0;
        const cloned = cloneElements(els, map, dx, dy);
        get().addElements(cloned, true);
        return cloned.map((e) => e.id);
      },
      updateElements(ids, patch) {
        if (!ids.length) return;
        commit((b) => {
          const elements = { ...b.elements };
          for (const id of ids) {
            const el = elements[id];
            if (!el) continue;
            elements[id] = { ...el, ...(typeof patch === 'function' ? patch(el) : patch) } as El;
          }
          return { ...b, elements };
        });
      },
      patchSilent(id, patch) {
        const el = currentBoard(get()).elements[id];
        if (!el) return;
        commit((b) => ({ ...b, elements: { ...b.elements, [id]: { ...b.elements[id], ...patch } as El } }), {}, false);
      },
      deleteElements(ids) {
        const board = currentBoard(get());
        const gone = new Set(ids.filter((id) => board.elements[id]));
        if (!gone.size) return;
        // connectors attached to a removed element go with it
        for (const id of board.order) {
          const el = board.elements[id];
          if (el?.type === 'connector' && ((el.from.bind && gone.has(el.from.bind)) || (el.to.bind && gone.has(el.to.bind)))) gone.add(id);
        }
        commit((b) => {
          const elements = { ...b.elements };
          for (const id of gone) delete elements[id];
          return {
            ...b, elements, order: b.order.filter((id) => !gone.has(id)),
            flows: b.flows.some((f) => f.steps.some((st) => st.targets.some((t) => gone.has(t))))
              ? b.flows.map((f) => ({ ...f, steps: f.steps.map((st) => (st.targets.some((t) => gone.has(t)) ? { ...st, targets: st.targets.filter((t) => !gone.has(t)) } : st)) }))
              : b.flows,
          };
        }, { selection: get().selection.filter((id) => !gone.has(id)), editingId: null });
      },
      deleteSelection() { get().deleteElements(get().selection); },
      moveBy(ids, dx, dy) {
        if (!dx && !dy) return;
        get().updateElements(ids, (el) => translateEl(el, dx, dy));
      },

      select(ids, expand = true) {
        const board = currentBoard(get());
        const valid = ids.filter((id) => board.elements[id]);
        set({ selection: expand ? expandGroupIds(valid, board) : valid });
      },
      selectAll() {
        const b = currentBoard(get());
        set({ selection: b.order.filter((id) => !b.elements[id]?.locked), tool: 'select' });
      },
      setTool(tool) { set({ tool, editingId: null, ...(tool !== 'select' ? { selection: [] } : {}) }); },
      setEditing(editingId) { set({ editingId }); },

      copyPayload() {
        const s = get();
        const b = currentBoard(s);
        const els = b.order.filter((id) => s.selection.includes(id)).map((id) => b.elements[id]);
        if (!els.length) return null;
        // serialise with bindings resolved so pasted connectors keep their shape
        const cloned = cloneElements(els, b.elements);
        return JSON.stringify({ [CLIP_MARK]: 1, els: cloned });
      },
      pastePayload(text, at) {
        let data: any;
        try { data = JSON.parse(text); } catch { return false; }
        if (!data || !data[CLIP_MARK] || !Array.isArray(data.els) || !data.els.length) return false;
        const els = data.els as El[];
        const map = Object.fromEntries(els.map((e) => [e.id, e]));
        const rect = unionRects(els.map((e) => elBounds(e, map)));
        let target = at;
        if (!target && rect) target = { x: rect.x + rect.w / 2 + 24, y: rect.y + rect.h / 2 + 24 };
        get().insertElements(els, target);
        return true;
      },
      duplicateSelection() {
        const s = get();
        const b = currentBoard(s);
        const els = b.order.filter((id) => s.selection.includes(id)).map((id) => b.elements[id]);
        if (!els.length) return;
        const cloned = cloneElements(els, b.elements, 24, 24);
        get().addElements(cloned, true);
      },

      align(mode) {
        const s = get();
        const b = currentBoard(s);
        const units = selectionUnits(s.selection, b);
        const all = unionRects(units.map((u) => u.rect));
        if (!all || units.length < 2) return;
        commit((board) => {
          const elements = { ...board.elements };
          for (const u of units) {
            let dx = 0, dy = 0;
            if (mode === 'left') dx = all.x - u.rect.x;
            if (mode === 'right') dx = all.x + all.w - (u.rect.x + u.rect.w);
            if (mode === 'center') dx = all.x + all.w / 2 - (u.rect.x + u.rect.w / 2);
            if (mode === 'top') dy = all.y - u.rect.y;
            if (mode === 'bottom') dy = all.y + all.h - (u.rect.y + u.rect.h);
            if (mode === 'middle') dy = all.y + all.h / 2 - (u.rect.y + u.rect.h / 2);
            for (const id of u.ids) elements[id] = translateEl(elements[id], dx, dy);
          }
          return { ...board, elements };
        });
      },
      distribute(axis) {
        const s = get();
        const b = currentBoard(s);
        const units = selectionUnits(s.selection, b);
        if (units.length < 3) return;
        const key = axis === 'h' ? 'x' : 'y', size = axis === 'h' ? 'w' : 'h';
        units.sort((a, c) => a.rect[key] + a.rect[size] / 2 - (c.rect[key] + c.rect[size] / 2));
        const first = units[0].rect, last = units[units.length - 1].rect;
        const total = units.reduce((acc, u) => acc + u.rect[size], 0);
        const gap = (last[key] + last[size] - first[key] - total) / (units.length - 1);
        commit((board) => {
          const elements = { ...board.elements };
          let pos = first[key];
          for (const u of units) {
            const d = pos - u.rect[key];
            for (const id of u.ids) elements[id] = translateEl(elements[id], axis === 'h' ? d : 0, axis === 'v' ? d : 0);
            pos += u.rect[size] + gap;
          }
          return { ...board, elements };
        });
      },
      group() {
        const ids = get().selection;
        if (ids.length < 2) return;
        const g = uid('g');
        get().updateElements(ids, (el) => ({ groupIds: [...(el.groupIds ?? []), g] }));
      },
      ungroup() {
        const s = get();
        const b = currentBoard(s);
        const groups = new Set(s.selection.map((id) => outerGroup(b.elements[id])).filter(Boolean) as string[]);
        if (!groups.size) return;
        get().updateElements(s.selection, (el) => ({ groupIds: (el.groupIds ?? []).filter((g) => !groups.has(g)) }));
      },
      reorder(mode) {
        const sel = new Set(get().selection);
        if (!sel.size) return;
        commit((b) => {
          let order = [...b.order];
          const picked = order.filter((id) => sel.has(id));
          if (mode === 'front') order = [...order.filter((id) => !sel.has(id)), ...picked];
          else if (mode === 'back') order = [...picked, ...order.filter((id) => !sel.has(id))];
          else if (mode === 'forward') {
            for (let i = order.length - 2; i >= 0; i--) if (sel.has(order[i]) && !sel.has(order[i + 1])) [order[i], order[i + 1]] = [order[i + 1], order[i]];
          } else {
            for (let i = 1; i < order.length; i++) if (sel.has(order[i]) && !sel.has(order[i - 1])) [order[i], order[i - 1]] = [order[i - 1], order[i]];
          }
          return { ...b, order };
        });
      },
      toggleLock() {
        const s = get();
        const b = currentBoard(s);
        const anyUnlocked = s.selection.some((id) => !b.elements[id]?.locked);
        get().updateElements(s.selection, { locked: anyUnlocked });
      },

      undo() {
        const s = get();
        if (!s.past.length) return;
        gestureSnap = null;
        const prev = s.past[s.past.length - 1];
        const board = prev.boards.find((b) => b.id === prev.boardId) ?? prev.boards[0];
        const switched = board.id !== s.boardId;
        set({
          doc: { ...s.doc, boards: prev.boards, updatedAt: Date.now() }, boardId: board.id,
          past: s.past.slice(0, -1), future: [snapOf(s), ...s.future], editingId: null,
          selection: s.selection.filter((id) => board.elements[id]),
          ...(switched ? { camera: board.camera ?? s.camera, activeFlowId: board.flows[0]?.id ?? null } : {}),
        });
      },
      redo() {
        const s = get();
        if (!s.future.length) return;
        gestureSnap = null;
        const next = s.future[0];
        const board = next.boards.find((b) => b.id === next.boardId) ?? next.boards[0];
        const switched = board.id !== s.boardId;
        set({
          doc: { ...s.doc, boards: next.boards, updatedAt: Date.now() }, boardId: board.id,
          past: [...s.past, snapOf(s)], future: s.future.slice(1), editingId: null,
          selection: s.selection.filter((id) => board.elements[id]),
          ...(switched ? { camera: board.camera ?? s.camera, activeFlowId: board.flows[0]?.id ?? null } : {}),
        });
      },
      beginGesture() { if (!gestureSnap) gestureSnap = snapOf(get()); },
      endGesture() {
        const g = gestureSnap;
        gestureSnap = null;
        if (g && !sameContent(g.boards, get().doc.boards)) set((s) => ({ past: [...s.past, g].slice(-200), future: [] }));
      },

      setViewport(w, h) {
        set({ viewport: { w, h } });
        if (get().pendingFit) { set({ pendingFit: false }); get().fitToScreen(); }
      },
      setCamera(camera) { cancelAnimationFrame(camAnim); set({ camera }); },
      zoomBy(factor, center) {
        const s = get();
        cancelAnimationFrame(camAnim);
        const c = center ?? { x: s.viewport.w / 2, y: s.viewport.h / 2 };
        const z = clamp(s.camera.z * factor, 0.1, 8);
        const k = z / s.camera.z;
        set({ camera: { x: c.x - (c.x - s.camera.x) * k, y: c.y - (c.y - s.camera.y) * k, z } });
      },
      zoomTo(z) { get().zoomBy(z / get().camera.z); },
      fitToScreen(animate = false) {
        const s = get();
        const b = currentBoard(s);
        const rect = boundsOf(b.order, b.elements);
        if (!rect) { get().setCamera({ x: 0, y: 0, z: 1 }); return; }
        get().fitBounds(rect, { padding: 96, maxZoom: 1, animate });
      },
      fitBounds(r, opts = {}) {
        const { padding = 80, maxZoom = 1.6, animate = false, duration = 480 } = opts;
        const { w, h } = get().viewport;
        const z = clamp(Math.min((w - padding * 2) / Math.max(r.w, 1), (h - padding * 2) / Math.max(r.h, 1)), 0.1, maxZoom);
        const target = { x: w / 2 - (r.x + r.w / 2) * z, y: h / 2 - (r.y + r.h / 2) * z, z };
        if (animate) animateCamera(target, duration);
        else get().setCamera(target);
      },
      viewCenter() {
        const s = get();
        return { x: (s.viewport.w / 2 - s.camera.x) / s.camera.z, y: (s.viewport.h / 2 - s.camera.y) / s.camera.z };
      },
      screenToWorld(p) {
        const c = get().camera;
        return { x: (p.x - c.x) / c.z, y: (p.y - c.y) / c.z };
      },

      addFlow(name, steps = []) {
        const b = currentBoard(get());
        const flow: Flow = { id: uid('fl'), name: name ?? `Walkthrough ${b.flows.length + 1}`, steps };
        commit((board) => ({ ...board, flows: [...board.flows, flow] }), { activeFlowId: flow.id });
        return flow.id;
      },
      renameFlow(id, name) { commit((b) => ({ ...b, flows: b.flows.map((f) => (f.id === id ? { ...f, name } : f)) })); },
      deleteFlow(id) {
        const b = currentBoard(get());
        const rest = b.flows.filter((f) => f.id !== id);
        commit((board) => ({ ...board, flows: board.flows.filter((f) => f.id !== id) }), {
          activeFlowId: get().activeFlowId === id ? rest[0]?.id ?? null : get().activeFlowId,
        });
      },
      setActiveFlow(activeFlowId) { set({ activeFlowId }); },
      addStep(flowId, step = {}, index) {
        const st: FlowStep = { id: uid('st'), title: '', body: '', targets: [], ...step };
        commit((b) => ({
          ...b,
          flows: b.flows.map((f) => {
            if (f.id !== flowId) return f;
            const steps = [...f.steps];
            steps.splice(index ?? steps.length, 0, st);
            return { ...f, steps };
          }),
        }));
        return st.id;
      },
      updateStep(flowId, stepId, patch) {
        commit((b) => ({ ...b, flows: b.flows.map((f) => (f.id === flowId ? { ...f, steps: f.steps.map((st) => (st.id === stepId ? { ...st, ...patch } : st)) } : f)) }));
      },
      deleteStep(flowId, stepId) {
        commit((b) => ({ ...b, flows: b.flows.map((f) => (f.id === flowId ? { ...f, steps: f.steps.filter((st) => st.id !== stepId) } : f)) }));
      },
      moveStep(flowId, from, to) {
        commit((b) => ({
          ...b,
          flows: b.flows.map((f) => {
            if (f.id !== flowId || from === to || from < 0 || from >= f.steps.length) return f;
            const steps = [...f.steps];
            const [m] = steps.splice(from, 1);
            steps.splice(clamp(to, 0, steps.length), 0, m);
            return { ...f, steps };
          }),
        }));
      },

      startPlayback(flowId, index = 0) {
        const flow = currentBoard(get()).flows.find((f) => f.id === flowId);
        if (!flow || !flow.steps.length) return;
        set({ playback: { flowId, index: clamp(index, 0, flow.steps.length - 1), playing: false, speed: get().playback?.speed ?? 1 }, selection: [], editingId: null, tool: 'select', activeFlowId: flowId });
      },
      setPlaybackIndex(i) {
        const s = get();
        if (!s.playback) return;
        const flow = currentBoard(s).flows.find((f) => f.id === s.playback!.flowId);
        if (!flow) return;
        set({ playback: { ...s.playback, index: clamp(i, 0, flow.steps.length - 1) } });
      },
      setPlaying(playing) { const p = get().playback; if (p) set({ playback: { ...p, playing } }); },
      setSpeed(speed) { const p = get().playback; if (p) set({ playback: { ...p, speed } }); },
      stopPlayback() { set({ playback: null }); },

      setTheme(theme) { set((s) => savePrefs({ ...s.prefs, theme })); },
      toggleGrid() { set((s) => savePrefs({ ...s.prefs, grid: !s.prefs.grid })); },
      toggleSnap() { set((s) => savePrefs({ ...s.prefs, snap: !s.prefs.snap })); },
    };
  }),
);

// ---- selectors / hooks ----

export const useBoard = () => useStore(currentBoard);
export const useElement = (id: string) => useStore((s) => currentBoard(s).elements[id]);
export const getBoard = () => currentBoard(useStore.getState());
export const actions = () => useStore.getState();

export type PlaybackRole = 'active' | 'visited' | 'dim' | null;
let roleCache: { flow: Flow | undefined; index: number; active: Set<string>; visited: Set<string> } | null = null;

/** Role of an element in the running walkthrough (null when not playing). */
export function playbackRole(s: AppState, id: string): PlaybackRole {
  if (!s.playback) return null;
  const flow = currentBoard(s).flows.find((f) => f.id === s.playback!.flowId);
  if (!roleCache || roleCache.flow !== flow || roleCache.index !== s.playback.index) {
    const active = new Set(flow?.steps[s.playback.index]?.targets ?? []);
    const visited = new Set<string>();
    flow?.steps.slice(0, s.playback.index).forEach((st) => st.targets.forEach((t) => visited.add(t)));
    roleCache = { flow, index: s.playback.index, active, visited };
  }
  if (roleCache.active.has(id)) return 'active';
  if (roleCache.visited.has(id)) return 'visited';
  return 'dim';
}
