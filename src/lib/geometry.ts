import type { ConnectorEl, El, Pt, Rect, ShapeKind } from '@/types';

export type ElMap = Record<string, El>;

export function rectOf(el: El): Rect {
  return { x: el.x, y: el.y, w: el.w, h: el.h };
}

export function unionRects(rects: Rect[]): Rect | null {
  if (!rects.length) return null;
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const r of rects) {
    x1 = Math.min(x1, r.x); y1 = Math.min(y1, r.y);
    x2 = Math.max(x2, r.x + r.w); y2 = Math.max(y2, r.y + r.h);
  }
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

export function rectsIntersect(a: Rect, b: Rect) {
  return a.x <= b.x + b.w && a.x + a.w >= b.x && a.y <= b.y + b.h && a.y + a.h >= b.y;
}

export function rectContains(outer: Rect, inner: Rect) {
  return inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h;
}

export function ptInRect(p: Pt, r: Rect, pad = 0) {
  return p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad;
}

export function normRect(a: Pt, b: Pt): Rect {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
}

/** Bounding box of any element. Connectors are resolved against the elements they attach to. */
export function elBounds(el: El, els: ElMap): Rect {
  if (el.type === 'connector') {
    const r = resolveConnector(el, els);
    const xs = r.pts.map((p) => p.x), ys = r.pts.map((p) => p.y);
    const x = Math.min(...xs), y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  }
  return rectOf(el);
}

export function boundsOf(ids: string[], els: ElMap): Rect | null {
  const rects: Rect[] = [];
  for (const id of ids) {
    const el = els[id];
    if (el) rects.push(elBounds(el, els));
  }
  return unionRects(rects);
}

export const BINDABLE = new Set(['shape', 'text', 'sticky', 'image', 'component']);

/** Topmost bindable element under a world point. */
export function bindTargetAt(p: Pt, els: ElMap, order: string[], exclude: (string | undefined)[] = [], pad = 6): El | null {
  for (let i = order.length - 1; i >= 0; i--) {
    const el = els[order[i]];
    if (!el || !BINDABLE.has(el.type) || exclude.includes(el.id)) continue;
    if (ptInRect(p, rectOf(el), pad)) return el;
  }
  return null;
}

function shapeOf(el: El): ShapeKind {
  return el.type === 'shape' ? el.shape : 'rect';
}

/** Where the ray from the element's centre towards `toward` crosses its outline. */
export function outlinePoint(el: El, toward: Pt): Pt {
  const cx = el.x + el.w / 2, cy = el.y + el.h / 2;
  const hw = Math.max(el.w / 2, 1), hh = Math.max(el.h / 2, 1);
  const dx = toward.x - cx, dy = toward.y - cy;
  if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) return { x: cx, y: cy - hh };
  let t: number;
  const shape = shapeOf(el);
  if (shape === 'ellipse') t = 1 / Math.sqrt((dx / hw) ** 2 + (dy / hh) ** 2);
  else if (shape === 'diamond') t = 1 / (Math.abs(dx) / hw + Math.abs(dy) / hh);
  else t = Math.min(hw / Math.max(Math.abs(dx), 0.0001), hh / Math.max(Math.abs(dy), 0.0001));
  return { x: cx + dx * t, y: cy + dy * t };
}

type Side = 'l' | 'r' | 't' | 'b';
const NORMALS: Record<Side, Pt> = { l: { x: -1, y: 0 }, r: { x: 1, y: 0 }, t: { x: 0, y: -1 }, b: { x: 0, y: 1 } };

function sideAnchor(el: El, side: Side, off = 0): Pt {
  const cx = el.x + el.w / 2, cy = el.y + el.h / 2;
  let inset = 0;
  if (el.type === 'shape' && el.shape === 'parallelogram') inset = Math.min(el.w * 0.2, 24) / 2;
  switch (side) {
    case 'l': return { x: el.x + inset, y: cy + off };
    case 'r': return { x: el.x + el.w - inset, y: cy + off };
    case 't': return { x: cx + off, y: el.y };
    default: return { x: cx + off, y: el.y + el.h };
  }
}

function centerOf(r: Rect): Pt {
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

/** Pick which sides two ends should leave from, so routes look intentional. */
function pickSides(a: El | null, pa: Pt, b: El | null, pb: Pt): [Side, Side] {
  const ra: Rect = a ? rectOf(a) : { x: pa.x, y: pa.y, w: 0, h: 0 };
  const rb: Rect = b ? rectOf(b) : { x: pb.x, y: pb.y, w: 0, h: 0 };
  const ca = centerOf(ra), cb = centerOf(rb);
  const gapX = Math.max(rb.x - (ra.x + ra.w), ra.x - (rb.x + rb.w));
  const gapY = Math.max(rb.y - (ra.y + ra.h), ra.y - (rb.y + rb.h));
  let horizontal: boolean;
  if (gapX > 12 || gapY > 12) horizontal = gapX >= gapY;
  else horizontal = Math.abs(cb.x - ca.x) >= Math.abs(cb.y - ca.y);
  if (horizontal) return cb.x >= ca.x ? ['r', 'l'] : ['l', 'r'];
  return cb.y >= ca.y ? ['b', 't'] : ['t', 'b'];
}

export interface Resolved {
  p1: Pt;
  p2: Pt;
  /** Polyline approximation (exact for straight/elbow). */
  pts: Pt[];
  d: string;
  mid: Pt;
  startAngle: number;
  endAngle: number;
}

const GAP = 4;

/** Offsets along the attached side for a connector's [from, to] ends. */
export type Slot = [number, number];
const NO_SLOT: Slot = [0, 0];
const slotCache = new WeakMap<ElMap, Record<string, Slot>>();
const spreadable = (el: El) => el.type !== 'shape' || el.shape === 'rect' || el.shape === 'cylinder' || el.shape === 'parallelogram';

/**
 * When several elbow/curved connectors use the same side of an element, fan their attachment points
 * out along that side (ordered by where they lead) instead of stacking them on the midpoint.
 * Cached per elements map, so it is computed once per document change.
 */
export function connectorSlots(els: ElMap): Record<string, Slot> {
  const hit = slotCache.get(els);
  if (hit) return hit;
  const groups = new Map<string, { id: string; end: 0 | 1; key: number }[]>();
  const push = (k: string, v: { id: string; end: 0 | 1; key: number }) => {
    const list = groups.get(k);
    if (list) list.push(v); else groups.set(k, [v]);
  };
  for (const c of Object.values(els)) {
    if (c.type !== 'connector' || c.routing === 'straight') continue;
    const a = c.from.bind ? els[c.from.bind] ?? null : null;
    const b = c.to.bind ? els[c.to.bind] ?? null : null;
    if (!a && !b) continue;
    const pa: Pt = a ? { x: a.x + a.w / 2, y: a.y + a.h / 2 } : { x: c.from.x, y: c.from.y };
    const pb: Pt = b ? { x: b.x + b.w / 2, y: b.y + b.h / 2 } : { x: c.to.x, y: c.to.y };
    const [sa, sb] = pickSides(a, pa, b, pb);
    if (a && spreadable(a)) push(`${a.id}:${sa}`, { id: c.id, end: 0, key: sa === 'l' || sa === 'r' ? pb.y : pb.x });
    if (b && spreadable(b)) push(`${b.id}:${sb}`, { id: c.id, end: 1, key: sb === 'l' || sb === 'r' ? pa.y : pa.x });
  }
  const out: Record<string, Slot> = {};
  for (const [key, list] of groups) {
    if (list.length < 2) continue;
    const cut = key.lastIndexOf(':');
    const el = els[key.slice(0, cut)];
    const side = key.slice(cut + 1);
    if (!el) continue;
    const len = side === 'l' || side === 'r' ? el.h : el.w;
    const gap = Math.min(22, (len * 0.6) / (list.length - 1));
    list.sort((p, q) => p.key - q.key);
    list.forEach((item, i) => {
      const slot = (out[item.id] ??= [0, 0]);
      slot[item.end] = Math.round((i - (list.length - 1) / 2) * gap * 10) / 10;
    });
  }
  slotCache.set(els, out);
  return out;
}

function roundedPolyline(pts: Pt[], radius = 10): string {
  if (pts.length < 3) return `M${pts[0].x} ${pts[0].y} L${pts[pts.length - 1].x} ${pts[pts.length - 1].y}`;
  let d = `M${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const p0 = pts[i - 1], p = pts[i], p1 = pts[i + 1];
    const l0 = Math.hypot(p.x - p0.x, p.y - p0.y), l1 = Math.hypot(p1.x - p.x, p1.y - p.y);
    const r = Math.min(radius, l0 / 2, l1 / 2);
    if (r < 0.5) { d += ` L${p.x} ${p.y}`; continue; }
    const a = { x: p.x - ((p.x - p0.x) / l0) * r, y: p.y - ((p.y - p0.y) / l0) * r };
    const b = { x: p.x + ((p1.x - p.x) / l1) * r, y: p.y + ((p1.y - p.y) / l1) * r };
    d += ` L${a.x} ${a.y} Q${p.x} ${p.y} ${b.x} ${b.y}`;
  }
  const last = pts[pts.length - 1];
  return d + ` L${last.x} ${last.y}`;
}

function polylineMid(pts: Pt[]): Pt {
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  let half = total / 2;
  for (let i = 1; i < pts.length; i++) {
    const seg = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    if (half <= seg && seg > 0) {
      const t = half / seg;
      return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t };
    }
    half -= seg;
  }
  return pts[0];
}

export function resolveConnector(c: ConnectorEl, els: ElMap, slot?: Slot): Resolved {
  const a = c.from.bind ? els[c.from.bind] ?? null : null;
  const b = c.to.bind ? els[c.to.bind] ?? null : null;
  const pa: Pt = a ? { x: a.x + a.w / 2, y: a.y + a.h / 2 } : { x: c.from.x, y: c.from.y };
  const pb: Pt = b ? { x: b.x + b.w / 2, y: b.y + b.h / 2 } : { x: c.to.x, y: c.to.y };

  if (c.routing === 'straight') {
    let p1 = a ? outlinePoint(a, pb) : pa;
    let p2 = b ? outlinePoint(b, pa) : pb;
    const len = Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1;
    const ux = (p2.x - p1.x) / len, uy = (p2.y - p1.y) / len;
    if (a && len > GAP * 3) p1 = { x: p1.x + ux * GAP, y: p1.y + uy * GAP };
    if (b && len > GAP * 3) p2 = { x: p2.x - ux * GAP, y: p2.y - uy * GAP };
    const ang = Math.atan2(p2.y - p1.y, p2.x - p1.x);
    return {
      p1, p2, pts: [p1, p2], d: `M${p1.x} ${p1.y} L${p2.x} ${p2.y}`,
      mid: { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 }, startAngle: ang + Math.PI, endAngle: ang,
    };
  }

  const [sa, sb] = pickSides(a, pa, b, pb);
  const na = NORMALS[sa], nb = NORMALS[sb];
  const sl = slot ?? connectorSlots(els)[c.id] ?? NO_SLOT;
  let p1 = a ? sideAnchor(a, sa, sl[0]) : pa;
  let p2 = b ? sideAnchor(b, sb, sl[1]) : pb;
  if (a) p1 = { x: p1.x + na.x * GAP, y: p1.y + na.y * GAP };
  if (b) p2 = { x: p2.x + nb.x * GAP, y: p2.y + nb.y * GAP };

  if (c.routing === 'curved') {
    const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const k = Math.min(180, Math.max(28, dist * 0.42));
    const c1 = { x: p1.x + na.x * k, y: p1.y + na.y * k };
    const c2 = { x: p2.x + nb.x * k, y: p2.y + nb.y * k };
    const bez = (t: number): Pt => {
      const m = 1 - t;
      return {
        x: m * m * m * p1.x + 3 * m * m * t * c1.x + 3 * m * t * t * c2.x + t * t * t * p2.x,
        y: m * m * m * p1.y + 3 * m * m * t * c1.y + 3 * m * t * t * c2.y + t * t * t * p2.y,
      };
    };
    const pts: Pt[] = [];
    for (let i = 0; i <= 12; i++) pts.push(bez(i / 12));
    return {
      p1, p2, pts, d: `M${p1.x} ${p1.y} C${c1.x} ${c1.y} ${c2.x} ${c2.y} ${p2.x} ${p2.y}`,
      mid: bez(0.5), startAngle: Math.atan2(-na.y, -na.x), endAngle: Math.atan2(-nb.y, -nb.x),
    };
  }

  // elbow
  let pts: Pt[];
  const horizontal = sa === 'l' || sa === 'r';
  if (horizontal) {
    if (Math.abs(p1.y - p2.y) < 1) pts = [p1, p2];
    else {
      const mx = (p1.x + p2.x) / 2;
      pts = [p1, { x: mx, y: p1.y }, { x: mx, y: p2.y }, p2];
    }
  } else if (Math.abs(p1.x - p2.x) < 1) pts = [p1, p2];
  else {
    const my = (p1.y + p2.y) / 2;
    pts = [p1, { x: p1.x, y: my }, { x: p2.x, y: my }, p2];
  }
  const n = pts.length;
  return {
    p1, p2, pts, d: roundedPolyline(pts),
    mid: polylineMid(pts),
    startAngle: Math.atan2(pts[0].y - pts[1].y, pts[0].x - pts[1].x),
    endAngle: Math.atan2(pts[n - 1].y - pts[n - 2].y, pts[n - 1].x - pts[n - 2].x),
  };
}

/** SVG path for a shape outline in a w×h box. */
export function shapePath(shape: ShapeKind, w: number, h: number): string {
  switch (shape) {
    case 'ellipse':
      return `M0 ${h / 2} A${w / 2} ${h / 2} 0 1 1 ${w} ${h / 2} A${w / 2} ${h / 2} 0 1 1 0 ${h / 2} Z`;
    case 'diamond':
      return `M${w / 2} 0 L${w} ${h / 2} L${w / 2} ${h} L0 ${h / 2} Z`;
    case 'parallelogram': {
      const s = Math.min(w * 0.2, 24);
      return `M${s} 0 L${w} 0 L${w - s} ${h} L0 ${h} Z`;
    }
    case 'hexagon': {
      const s = Math.min(w * 0.2, h / 2);
      return `M${s} 0 L${w - s} 0 L${w} ${h / 2} L${w - s} ${h} L${s} ${h} L0 ${h / 2} Z`;
    }
    case 'cylinder': {
      const ry = Math.min(h * 0.15, 14);
      return `M0 ${ry} A${w / 2} ${ry} 0 0 1 ${w} ${ry} V${h - ry} A${w / 2} ${ry} 0 0 1 0 ${h - ry} Z`;
    }
    default: {
      const r = shape === 'pill' ? Math.min(w, h) / 2 : Math.min(10, w / 2, h / 2);
      return `M${r} 0 H${w - r} A${r} ${r} 0 0 1 ${w} ${r} V${h - r} A${r} ${r} 0 0 1 ${w - r} ${h} H${r} A${r} ${r} 0 0 1 0 ${h - r} V${r} A${r} ${r} 0 0 1 ${r} 0 Z`;
    }
  }
}

/** Smooth path through freehand points (flat array). */
export function drawPath(pts: number[]): string {
  const n = pts.length / 2;
  if (n === 0) return '';
  if (n === 1) return `M${pts[0]} ${pts[1]} l0.01 0`;
  let d = `M${pts[0]} ${pts[1]}`;
  for (let i = 1; i < n - 1; i++) {
    const mx = (pts[i * 2] + pts[i * 2 + 2]) / 2, my = (pts[i * 2 + 1] + pts[i * 2 + 3]) / 2;
    d += ` Q${pts[i * 2]} ${pts[i * 2 + 1]} ${mx} ${my}`;
  }
  return d + ` L${pts[(n - 1) * 2]} ${pts[(n - 1) * 2 + 1]}`;
}

export function translateEl<T extends El>(el: T, dx: number, dy: number): T {
  if (el.type === 'connector') {
    return { ...el, from: { ...el.from, x: el.from.x + dx, y: el.from.y + dy }, to: { ...el.to, x: el.to.x + dx, y: el.to.y + dy } };
  }
  return { ...el, x: el.x + dx, y: el.y + dy };
}
