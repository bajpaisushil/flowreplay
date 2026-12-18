import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Camera, ConnectorEl, El, Pt, Rect, ShapeKind, Tool } from '@/types';
import { GRID, cloneElements, currentBoard, expandGroupIds, useStore } from '@/store';
import { bindTargetAt, boundsOf, elBounds, normRect, rectContains, rectOf, rectsIntersect, translateEl } from '@/lib/geometry';
import { link, makeConnector, makeDraw, makeFrame, makeShape, makeSticky, makeText } from '@/lib/factory';
import { resolveLibraryDrop } from '@/library/dnd';
import { clamp, cn } from '@/lib/utils';
import { ElementView } from './elements';
import { Overlay } from './Overlay';
import { insertImageFiles, pointerState } from './images';
import { pasteTarget, pasteText, rememberPayload } from './clipboard';
import { installShortcuts, isEditable } from './shortcuts';

type G =
  | { k: 'pan'; sx: number; sy: number; cam: Camera }
  | { k: 'pinch'; d0: number; mid: Pt; cam: Camera }
  | { k: 'move'; start: Pt; sx: number; sy: number; ids: string[]; orig: Record<string, El>; moved: boolean; clickId: string; wasSelected: boolean; anchor: Rect | null }
  | { k: 'marquee'; start: Pt; base: string[] }
  | { k: 'resize'; handle: string; ids: string[]; orig: Record<string, El>; box: Rect }
  | { k: 'create'; start: Pt; sx: number; sy: number; id: string | null; tool: Tool }
  | { k: 'draw'; id: string; ox: number; oy: number; pts: number[] }
  | { k: 'connect'; id: string; end: 'from' | 'to'; isNew: boolean; start: Pt; moved: boolean; port?: { of: string; side: string } };

const pick = (map: Record<string, El>, ids: string[]) => Object.fromEntries(ids.filter((id) => map[id]).map((id) => [id, map[id]]));
const elIdOf = (t: Element | null) => t?.closest<HTMLElement>('[data-el-id]')?.dataset.elId ?? null;
const snapOn = () => useStore.getState().prefs.snap;
const sn = (v: number) => (snapOn() ? Math.round(v / GRID) * GRID : v);

function applyResize(cur: Extract<G, { k: 'resize' }>, w: Pt, keepAspect: boolean) {
  const { box, handle } = cur;
  const MIN = 12;
  let x1 = box.x, y1 = box.y, x2 = box.x + box.w, y2 = box.y + box.h;
  if (handle.includes('w')) x1 = Math.min(sn(w.x), x2 - MIN);
  if (handle.includes('e')) x2 = Math.max(sn(w.x), x1 + MIN);
  if (handle.includes('n')) y1 = Math.min(sn(w.y), y2 - MIN);
  if (handle.includes('s')) y2 = Math.max(sn(w.y), y1 + MIN);
  let kx = (x2 - x1) / (box.w || 1), ky = (y2 - y1) / (box.h || 1);
  if (keepAspect && handle.length === 2) {
    const k = Math.max(kx, ky);
    kx = ky = k;
    if (handle.includes('w')) x1 = x2 - box.w * k; else x2 = x1 + box.w * k;
    if (handle.includes('n')) y1 = y2 - box.h * k; else y2 = y1 + box.h * k;
  }
  const px = (x: number) => x1 + (x - box.x) * kx, py = (y: number) => y1 + (y - box.y) * ky;
  useStore.getState().updateElements(cur.ids, (el) => {
    const o = cur.orig[el.id];
    if (!o) return {};
    if (o.type === 'connector') {
      return { from: { ...o.from, x: px(o.from.x), y: py(o.from.y) }, to: { ...o.to, x: px(o.to.x), y: py(o.to.y) } };
    }
    const next: Record<string, unknown> = { x: px(o.x), y: py(o.y), w: Math.max(o.w * kx, 4), h: Math.max(o.h * ky, 4) };
    if (o.type === 'text') {
      delete next.h;
      if (Math.abs(kx - 1) > 0.001) next.autoWidth = false; else delete next.w;
    }
    if (o.type === 'draw') next.points = o.points.map((v, i) => (i % 2 ? v * ky : v * kx));
    return next;
  });
}

export function Canvas({ ref: outerRef, className, style, ...rest }: React.ComponentProps<'div'>) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<HTMLDivElement | null>(null);
  const g = useRef<G | null>(null);
  const space = useRef(false);
  const pointers = useRef(new Map<number, Pt>());
  const [marquee, setMarquee] = useState<Rect | null>(null);
  const [bindHover, setBindHover] = useState<string | null>(null);
  const [panning, setPanning] = useState(false);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const order = useStore((s) => currentBoard(s).order);
  const tool = useStore((s) => s.tool);
  const grid = useStore((s) => s.prefs.grid);
  const playing = useStore((s) => !!s.playback);

  const setRoot = useCallback((node: HTMLDivElement | null) => {
    rootRef.current = node;
    if (typeof outerRef === 'function') outerRef(node);
    else if (outerRef) (outerRef as React.RefObject<HTMLDivElement | null>).current = node;
  }, [outerRef]);

  const toWorld = (e: { clientX: number; clientY: number }): Pt => {
    const r = rootRef.current!.getBoundingClientRect();
    return useStore.getState().screenToWorld({ x: e.clientX - r.left, y: e.clientY - r.top });
  };

  // Camera → DOM, without re-rendering React on every pan/zoom frame.
  useLayoutEffect(() => {
    const apply = (c: Camera) => {
      const world = worldRef.current, root = rootRef.current;
      if (!world || !root) return;
      world.style.transform = `translate(${c.x}px, ${c.y}px) scale(${c.z})`;
      world.style.setProperty('--iz', String(1 / c.z));
      let step = GRID * c.z;
      while (step < 14) step *= 2;
      root.style.backgroundSize = `${step}px ${step}px`;
      root.style.backgroundPosition = `${c.x}px ${c.y}px`;
    };
    apply(useStore.getState().camera);
    return useStore.subscribe((s) => s.camera, apply);
  }, []);

  useEffect(() => {
    const root = rootRef.current!;
    const ro = new ResizeObserver(() => useStore.getState().setViewport(root.clientWidth, root.clientHeight));
    ro.observe(root);

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const s = useStore.getState();
      const r = root.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) {
        s.zoomBy(Math.exp(-clamp(e.deltaY, -30, 30) * 0.008), { x: e.clientX - r.left, y: e.clientY - r.top });
      } else {
        const k = e.deltaMode === 1 ? 20 : 1;
        const swap = e.shiftKey && !e.deltaX;
        s.setCamera({ ...s.camera, x: s.camera.x - (swap ? e.deltaY : e.deltaX) * k, y: s.camera.y - (swap ? 0 : e.deltaY) * k });
      }
    };
    root.addEventListener('wheel', onWheel, { passive: false });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isEditable(e.target) && !useStore.getState().playback) {
        if (!document.querySelector('[role="dialog"],[role="menu"]')) e.preventDefault();
        space.current = true;
        setSpaceHeld(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') { space.current = false; setSpaceHeld(false); }
    };
    const onBlur = () => { space.current = false; setSpaceHeld(false); };

    // Clicking anywhere outside the element being edited finishes the edit.
    const onDocDown = (e: PointerEvent) => {
      const { editingId, setEditing } = useStore.getState();
      if (!editingId) return;
      const t = e.target as HTMLElement | null;
      if (!t?.closest) return;
      if (t.closest(`[data-el-id="${editingId}"]`) || t.closest('[data-fr-ui]') || t.closest('[data-radix-popper-content-wrapper]')) return;
      setEditing(null);
    };

    const onCopy = (e: ClipboardEvent) => {
      if (isEditable(e.target) || isEditable(document.activeElement)) return;
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed) return;
      const p = useStore.getState().copyPayload();
      if (!p) return;
      e.clipboardData?.setData('text/plain', p);
      rememberPayload(p);
      e.preventDefault();
      if (e.type === 'cut') useStore.getState().deleteSelection();
    };
    const onPaste = (e: ClipboardEvent) => {
      if (isEditable(e.target) || isEditable(document.activeElement) || useStore.getState().playback) return;
      const files = Array.from(e.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'));
      if (files.length) { e.preventDefault(); void insertImageFiles(files, pasteTarget()); return; }
      const text = e.clipboardData?.getData('text/plain') ?? '';
      if (text) { e.preventDefault(); pasteText(text, pasteTarget()); }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('pointerdown', onDocDown, true);
    document.addEventListener('copy', onCopy);
    document.addEventListener('cut', onCopy);
    document.addEventListener('paste', onPaste);
    const offShortcuts = installShortcuts();
    return () => {
      ro.disconnect();
      root.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('pointerdown', onDocDown, true);
      document.removeEventListener('copy', onCopy);
      document.removeEventListener('cut', onCopy);
      document.removeEventListener('paste', onPaste);
      offShortcuts();
    };
  }, []);

  /** Click on a connection dot: add a connected copy of the node in that direction. */
  const quickAdd = (srcId: string, side: string) => {
    const s = useStore.getState();
    const b = currentBoard(s);
    const src = b.elements[srcId];
    if (!src) return;
    const gap = 96;
    const dx = side === 'r' ? src.w + gap : side === 'l' ? -(src.w + gap) : 0;
    const dy = side === 'b' ? src.h + gap * 0.75 : side === 't' ? -(src.h + gap * 0.75) : 0;
    let [clone] = cloneElements([src], b.elements, dx, dy);
    const isDecision = src.type === 'shape' && src.shape === 'diamond';
    if (clone.type === 'shape') clone = { ...clone, text: '', ...(isDecision ? { shape: 'rect' as ShapeKind, h: 64, y: clone.y + (src.h - 64) / 2 } : {}) };
    if (clone.type === 'sticky') clone = { ...clone, text: '' };
    const outgoing = b.order.filter((id) => { const c = b.elements[id]; return c?.type === 'connector' && c.from.bind === srcId; }).length;
    const label = isDecision ? (outgoing === 0 ? 'Yes' : outgoing === 1 ? 'No' : '') : '';
    s.addElements([clone, link(src.id, clone.id, { text: label })], false);
    s.select([clone.id]);
    return clone;
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    rest.onPointerDown?.(e);
    const target = e.target as HTMLElement;
    if (target.closest('.fr-editing')) return;
    const root = rootRef.current!;
    const s = useStore.getState();
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      if (g.current && g.current.k !== 'pan' && g.current.k !== 'marquee') s.endGesture();
      setMarquee(null);
      g.current = { k: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, cam: s.camera };
      return;
    }

    const w = toWorld(e);
    const board = currentBoard(s);

    if (e.button === 1 || (e.button === 0 && (space.current || s.tool === 'hand' || s.playback))) {
      if (e.button === 1) e.preventDefault();
      g.current = { k: 'pan', sx: e.clientX, sy: e.clientY, cam: s.camera };
      setPanning(true);
      root.setPointerCapture(e.pointerId);
      return;
    }
    if (s.playback) return;
    const id = elIdOf(target);
    if (e.button === 2) {
      if (id) { if (!s.selection.includes(id)) s.select([id]); } else s.select([]);
      return;
    }
    if (e.button !== 0) return;
    const active = document.activeElement as HTMLElement | null;
    if (active && active !== document.body && !root.contains(active)) active.blur();
    window.getSelection()?.removeAllRanges(); // a stale text selection elsewhere would hijack copy
    root.setPointerCapture(e.pointerId);

    if (s.tool === 'select') {
      const handleEl = target.closest<HTMLElement>('[data-handle]');
      if (handleEl) {
        const h = handleEl.dataset.handle!;
        s.beginGesture();
        if (h === 'from' || h === 'to') {
          g.current = { k: 'connect', id: handleEl.dataset.of!, end: h, isNew: false, start: w, moved: false };
        } else if (h === 'port') {
          const src = board.elements[handleEl.dataset.of!];
          if (!src) return;
          const isDecision = src.type === 'shape' && src.shape === 'diamond';
          const outgoing = board.order.filter((cid) => { const c = board.elements[cid]; return c?.type === 'connector' && c.from.bind === src.id; }).length;
          const conn = makeConnector({ x: w.x, y: w.y, bind: src.id }, { x: w.x, y: w.y }, {
            routing: 'elbow', text: isDecision ? (outgoing === 0 ? 'Yes' : outgoing === 1 ? 'No' : '') : '',
          });
          s.addElements([conn], false);
          g.current = { k: 'connect', id: conn.id, end: 'to', isNew: true, start: w, moved: false, port: { of: src.id, side: handleEl.dataset.side! } };
        } else {
          const ids = s.selection.filter((x) => board.elements[x] && !board.elements[x].locked);
          const box = boundsOf(ids.filter((x) => board.elements[x].type !== 'connector'), board.elements);
          if (!box) return;
          g.current = { k: 'resize', handle: h, ids, orig: pick(board.elements, ids), box };
        }
        return;
      }

      const el = id ? board.elements[id] : null;
      if (el && !el.locked) {
        const was = s.selection.includes(el.id);
        if (e.shiftKey) {
          const grp = expandGroupIds([el.id], board);
          s.select(was ? s.selection.filter((x) => !grp.includes(x)) : [...s.selection, el.id], !was);
          return;
        }
        if (!was) s.select([el.id]);
        let ids = useStore.getState().selection;
        s.beginGesture();
        if (e.altKey) {
          const clones = cloneElements(ids.map((x) => board.elements[x]).filter(Boolean), board.elements);
          s.addElements(clones, true);
          ids = clones.map((c) => c.id);
        }
        const b2 = currentBoard(useStore.getState());
        // everything inside a selected frame travels with it
        const extra: string[] = [];
        for (const fid of ids) {
          const f = b2.elements[fid];
          if (f?.type !== 'frame') continue;
          for (const oid of b2.order) {
            const o = b2.elements[oid];
            if (!o || o.type === 'frame' || o.locked || ids.includes(oid) || extra.includes(oid)) continue;
            if (rectContains(rectOf(f), elBounds(o, b2.elements))) extra.push(oid);
          }
        }
        const all = [...ids, ...extra].filter((x) => b2.elements[x] && !b2.elements[x].locked);
        g.current = {
          k: 'move', start: w, sx: e.clientX, sy: e.clientY, ids: all, orig: pick(b2.elements, all), moved: false,
          clickId: el.id, wasSelected: was, anchor: boundsOf(ids, b2.elements),
        };
        return;
      }
      if (!e.shiftKey) s.select([]);
      g.current = { k: 'marquee', start: w, base: e.shiftKey ? s.selection : [] };
      return;
    }

    if (s.tool === 'draw') {
      s.beginGesture();
      const el = makeDraw(w.x, w.y);
      s.addElements([el], false);
      g.current = { k: 'draw', id: el.id, ox: w.x, oy: w.y, pts: [0, 0] };
      return;
    }
    if (s.tool === 'arrow' || s.tool === 'line') {
      s.beginGesture();
      const t = e.metaKey || e.ctrlKey ? null : bindTargetAt(w, board.elements, board.order);
      const from = t ? { x: w.x, y: w.y, bind: t.id } : { x: sn(w.x), y: sn(w.y) };
      const conn = makeConnector(from, { x: w.x, y: w.y }, s.tool === 'line' ? { endHead: 'none', routing: 'straight' } : { routing: 'straight' });
      s.addElements([conn], false);
      g.current = { k: 'connect', id: conn.id, end: 'to', isNew: true, start: w, moved: false };
      return;
    }
    if (s.tool === 'sticky') {
      const el = makeSticky(sn(w.x - 90), sn(w.y - 90));
      s.addElements([el]);
      s.setTool('select');
      s.select([el.id]);
      s.setEditing(el.id);
      return;
    }
    if (s.tool === 'image') { s.setTool('select'); return; }
    // rect / ellipse / diamond / frame / text: drag to size, click for a default size
    s.beginGesture();
    g.current = { k: 'create', start: { x: sn(w.x), y: sn(w.y) }, sx: e.clientX, sy: e.clientY, id: null, tool: s.tool };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    rest.onPointerMove?.(e);
    const w = toWorld(e);
    pointerState.world = w;
    pointerState.inside = true;
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const cur = g.current;
    if (!cur) return;
    const s = useStore.getState();
    switch (cur.k) {
      case 'pinch': {
        const pts = [...pointers.current.values()];
        if (pts.length < 2) return;
        const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
        const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
        const z = clamp(cur.cam.z * (d / cur.d0), 0.1, 8);
        const k = z / cur.cam.z;
        s.setCamera({ x: mid.x - (cur.mid.x - cur.cam.x) * k, y: mid.y - (cur.mid.y - cur.cam.y) * k, z });
        break;
      }
      case 'pan':
        s.setCamera({ ...cur.cam, x: cur.cam.x + e.clientX - cur.sx, y: cur.cam.y + e.clientY - cur.sy });
        break;
      case 'move': {
        if (!cur.moved && Math.hypot(e.clientX - cur.sx, e.clientY - cur.sy) < 3) return;
        cur.moved = true;
        let dx = w.x - cur.start.x, dy = w.y - cur.start.y;
        if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
        if (s.prefs.snap && cur.anchor) { dx = sn(cur.anchor.x + dx) - cur.anchor.x; dy = sn(cur.anchor.y + dy) - cur.anchor.y; }
        s.updateElements(cur.ids, (el) => (cur.orig[el.id] ? translateEl(cur.orig[el.id], dx, dy) : {}));
        break;
      }
      case 'marquee': {
        const r = normRect(cur.start, w);
        setMarquee(r);
        const b = currentBoard(s);
        const hit = b.order.filter((id) => {
          const el = b.elements[id];
          if (!el || el.locked) return false;
          const eb = elBounds(el, b.elements);
          return el.type === 'frame' ? rectContains(r, eb) : rectsIntersect(r, eb);
        });
        s.select([...cur.base, ...hit]);
        break;
      }
      case 'resize':
        applyResize(cur, w, e.shiftKey || cur.ids.every((id) => cur.orig[id]?.type === 'image'));
        break;
      case 'create': {
        if (!cur.id && Math.hypot(e.clientX - cur.sx, e.clientY - cur.sy) < 4) return;
        let r = normRect(cur.start, { x: sn(w.x), y: sn(w.y) });
        if (e.shiftKey && cur.tool !== 'text' && cur.tool !== 'frame') {
          const m = Math.max(r.w, r.h);
          r = { x: w.x < cur.start.x ? cur.start.x - m : cur.start.x, y: w.y < cur.start.y ? cur.start.y - m : cur.start.y, w: m, h: m };
        }
        if (cur.tool === 'text') setMarquee({ ...r, y: cur.start.y, h: Math.max(r.h, 24) });
        if (!cur.id) {
          const el =
            cur.tool === 'frame' ? makeFrame(r.x, r.y, Math.max(r.w, 2), Math.max(r.h, 2))
            : cur.tool === 'text' ? makeText(r.x, cur.start.y, { autoWidth: false, w: Math.max(r.w, 40) })
            : makeShape(cur.tool as ShapeKind, r.x, r.y, Math.max(r.w, 2), Math.max(r.h, 2));
          cur.id = el.id;
          s.addElements([el], false);
        } else if (cur.tool === 'text') s.patchSilent(cur.id, { x: r.x, w: Math.max(r.w, 40) });
        else s.patchSilent(cur.id, { x: r.x, y: r.y, w: Math.max(r.w, 2), h: Math.max(r.h, 2) });
        break;
      }
      case 'draw': {
        const x = w.x - cur.ox, y = w.y - cur.oy;
        const n = cur.pts.length;
        if (Math.hypot(x - cur.pts[n - 2], y - cur.pts[n - 1]) * s.camera.z < 2) return;
        cur.pts.push(x, y);
        s.patchSilent(cur.id, { points: cur.pts.slice() });
        break;
      }
      case 'connect': {
        if (!cur.moved && Math.hypot(w.x - cur.start.x, w.y - cur.start.y) * s.camera.z < 4) return;
        cur.moved = true;
        const b = currentBoard(s);
        const c = b.elements[cur.id] as ConnectorEl | undefined;
        if (!c) return;
        const other = cur.end === 'from' ? c.to.bind : c.from.bind;
        const t = e.metaKey || e.ctrlKey ? null : bindTargetAt(w, b.elements, b.order, [other]);
        setBindHover(t?.id ?? null);
        s.patchSilent(cur.id, { [cur.end]: t ? { x: w.x, y: w.y, bind: t.id } : { x: sn(w.x), y: sn(w.y) } });
        break;
      }
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    rest.onPointerUp?.(e);
    pointers.current.delete(e.pointerId);
    const root = rootRef.current!;
    if (root.hasPointerCapture(e.pointerId)) root.releasePointerCapture(e.pointerId);
    const cur = g.current;
    g.current = null;
    setMarquee(null);
    setBindHover(null);
    setPanning(false);
    if (!cur) return;
    const s = useStore.getState();
    switch (cur.k) {
      case 'move':
        if (!cur.moved && cur.wasSelected && s.selection.length > 1) s.select([cur.clickId]);
        s.endGesture();
        break;
      case 'resize':
        s.endGesture();
        break;
      case 'create': {
        let id = cur.id;
        if (!id) {
          const p = cur.start;
          const el =
            cur.tool === 'frame' ? makeFrame(p.x - 320, p.y - 200)
            : cur.tool === 'text' ? makeText(p.x, p.y - 12)
            : cur.tool === 'diamond' ? makeShape('diamond', p.x - 75, p.y - 50, 150, 100)
            : cur.tool === 'ellipse' ? makeShape('ellipse', p.x - 70, p.y - 45, 140, 90)
            : makeShape('rect', p.x - 80, p.y - 40, 160, 80);
          s.addElements([el], false);
          id = el.id;
        }
        s.setTool('select');
        s.select([id]);
        if (cur.tool === 'text') s.setEditing(id); // the editor closes this gesture when it exits
        else s.endGesture();
        break;
      }
      case 'draw': {
        const pts = cur.pts;
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (let i = 0; i < pts.length; i += 2) {
          minX = Math.min(minX, pts[i]); maxX = Math.max(maxX, pts[i]);
          minY = Math.min(minY, pts[i + 1]); maxY = Math.max(maxY, pts[i + 1]);
        }
        s.patchSilent(cur.id, {
          x: cur.ox + minX, y: cur.oy + minY, w: maxX - minX, h: maxY - minY,
          points: pts.map((v, i) => Math.round((v - (i % 2 ? minY : minX)) * 10) / 10),
        });
        s.endGesture();
        break;
      }
      case 'connect': {
        const c = currentBoard(s).elements[cur.id] as ConnectorEl | undefined;
        if (!cur.isNew) { s.endGesture(); break; }
        if (!cur.moved) {
          if (c) s.deleteElements([cur.id]);
          const added = cur.port ? quickAdd(cur.port.of, cur.port.side) : null;
          s.endGesture();
          if (added && (added.type === 'shape' || added.type === 'sticky')) s.setEditing(added.id);
          break;
        }
        if (c) {
          const tiny = !c.from.bind && !c.to.bind && Math.hypot(c.to.x - c.from.x, c.to.y - c.from.y) < 8;
          if (tiny) s.deleteElements([cur.id]);
          else {
            if (c.from.bind && c.to.bind && c.routing === 'straight' && c.endHead !== 'none') s.patchSilent(cur.id, { routing: 'elbow' });
            s.setTool('select');
            s.select([cur.id]);
          }
        }
        s.endGesture();
        break;
      }
      default:
        break;
    }
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    const s = useStore.getState();
    if (s.playback) return;
    const root = rootRef.current!;
    const t = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
    if (!t || !root.contains(t) || t.closest('.fr-editing') || t.closest('[data-handle]')) return;
    const board = currentBoard(s);
    const id = elIdOf(t);
    if (id) {
      const el = board.elements[id];
      if (!el || el.locked || el.type === 'image' || el.type === 'draw') return;
      s.select([id], false);
      s.setEditing(id);
      return;
    }
    if (s.tool !== 'select') return;
    const w = toWorld(e);
    const text = makeText(w.x, w.y - 12);
    s.beginGesture(); // creation + first edit become a single undo step
    s.addElements([text]);
    s.setEditing(text.id);
  };

  const cursor = panning ? 'grabbing' : spaceHeld || tool === 'hand' || playing ? 'grab' : tool === 'select' ? 'default' : tool === 'text' ? 'text' : 'crosshair';

  return (
    <div
      {...rest}
      ref={setRoot}
      className={cn('fr-canvas', grid && 'grid-on', className)}
      style={{ ...style, cursor }}
      tabIndex={-1}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={() => { pointerState.inside = false; }}
      onDoubleClick={onDoubleClick}
      onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }}
      onDrop={(e) => {
        e.preventDefault();
        const w = toWorld(e);
        const s = useStore.getState();
        const els = resolveLibraryDrop(e.dataTransfer);
        if (els?.length) { s.insertElements(els, w); s.setTool('select'); return; }
        if (e.dataTransfer.files.length) void insertImageFiles(Array.from(e.dataTransfer.files), w);
      }}
    >
      <div id="fr-world" ref={worldRef}>
        {order.map((id) => <ElementView key={id} id={id} />)}
        <Overlay marquee={marquee} bindHover={bindHover} />
      </div>
    </div>
  );
}
