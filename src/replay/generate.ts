import type { Board, El, FlowStep } from '@/types';
import { CATALOG } from '@/library/catalog';
import { uid } from '@/lib/utils';

const SHAPE_NAMES: Record<string, string> = {
  rect: 'Rectangle',
  ellipse: 'Ellipse',
  diamond: 'Decision',
  pill: 'Pill',
  parallelogram: 'Parallelogram',
  hexagon: 'Hexagon',
  cylinder: 'Cylinder',
};

const MAX_LABEL = 72;

function firstLine(s: string | null | undefined): string {
  if (!s) return '';
  for (const line of s.split(/\r?\n/)) {
    const t = line.trim();
    if (t) return t.length > MAX_LABEL ? t.slice(0, MAX_LABEL - 1).trimEnd() + '…' : t;
  }
  return '';
}

function humanize(s: string): string {
  const t = s.replace(/[-_]+/g, ' ').replace(/([a-z0-9])([A-Z])/g, '$1 $2').trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
}

/** Plain text of a Tiptap/ProseMirror JSON node. Every block node ends its own line. */
function docText(node: unknown): string {
  if (!node || typeof node !== 'object') return '';
  const n = node as { type?: unknown; text?: unknown; content?: unknown };
  if (typeof n.text === 'string') return n.text;
  if (n.type === 'hardBreak') return '\n';
  if (!Array.isArray(n.content)) return '';
  let out = '';
  for (const child of n.content) out += docText(child);
  return out + '\n';
}

/** Short human-readable name of an element, used for step titles. */
export function elementLabel(el: El): string {
  switch (el.type) {
    case 'shape':
      return firstLine(el.text) || SHAPE_NAMES[el.shape] || 'Shape';
    case 'component':
      return firstLine(el.text) || CATALOG.find((c) => c.id === el.kind)?.label || humanize(el.kind) || 'Component';
    case 'sticky':
      return firstLine(el.text) || 'Sticky note';
    case 'text':
      return firstLine(docText(el.doc)) || 'Text';
    case 'image':
      return 'Image';
    case 'frame':
      return firstLine(el.text) || 'Frame';
    case 'connector':
      return firstLine(el.text) || 'Connector';
    default:
      return 'Drawing';
  }
}

interface Edge {
  id: string;
  from: string;
  to: string;
  label: string;
}

const isNode = (el: El | undefined): el is El =>
  !!el && el.type !== 'connector' && el.type !== 'frame' && el.type !== 'draw';

/**
 * Build a walkthrough from a connected diagram: start at the nodes nothing points to and follow the
 * connectors depth-first, one step per hop. Deterministic, no AI.
 */
export function generateSteps(ids: string[], board: Board): FlowStep[] {
  const els = board.elements;

  let nodeIds = [...new Set(ids)].filter((id) => isNode(els[id]));
  if (!nodeIds.length) nodeIds = board.order.filter((id) => isNode(els[id]));
  if (!nodeIds.length) return [];
  const nodeSet = new Set(nodeIds);

  const byXY = (a: string, b: string) => els[a].x - els[b].x || els[a].y - els[b].y;
  const byYX = (a: string, b: string) => els[a].y - els[b].y || els[a].x - els[b].x;

  // Edges: connectors attached to two different nodes of the set (they need not be in `ids`).
  const out = new Map<string, Edge[]>();
  const hasIncoming = new Set<string>();
  for (const id of board.order) {
    const c = els[id];
    if (!c || c.type !== 'connector') continue;
    const a = c.from.bind, b = c.to.bind;
    if (!a || !b || a === b || !nodeSet.has(a) || !nodeSet.has(b)) continue;
    // An arrowhead only at the start means the connector points backwards.
    const reversed = c.startHead !== 'none' && c.endHead === 'none';
    const edge: Edge = { id, from: reversed ? b : a, to: reversed ? a : b, label: (c.text ?? '').trim() };
    const list = out.get(edge.from);
    if (list) list.push(edge);
    else out.set(edge.from, [edge]);
    hasIncoming.add(edge.to);
  }
  for (const list of out.values()) list.sort((e1, e2) => byYX(e1.to, e2.to));

  const sorted = [...nodeIds].sort(byXY);
  let starts = sorted.filter((id) => !hasIncoming.has(id));
  if (!starts.length) starts = [sorted[0]];

  const steps: FlowStep[] = [];
  const reached = new Set<string>();
  const used = new Set<string>();
  const nodeStep = (id: string) => {
    reached.add(id);
    steps.push({ id: uid('st'), title: elementLabel(els[id]), body: '', targets: [id] });
  };

  for (const start of starts) {
    if (reached.has(start)) continue;
    nodeStep(start);
    // Iterative depth-first walk; an edge is never followed twice, so cycles terminate.
    const stack: { id: string; next: number }[] = [{ id: start, next: 0 }];
    while (stack.length) {
      const top = stack[stack.length - 1];
      const list = out.get(top.id);
      if (!list || top.next >= list.length) {
        stack.pop();
        continue;
      }
      const edge = list[top.next++];
      if (used.has(edge.id)) continue;
      used.add(edge.id);
      reached.add(edge.to);
      steps.push({
        id: uid('st'),
        title: `${elementLabel(els[edge.from])} → ${elementLabel(els[edge.to])}`,
        body: edge.label,
        targets: [edge.id, edge.to],
      });
      stack.push({ id: edge.to, next: 0 });
    }
  }

  // Anything the walk never reached still gets its own step.
  for (const id of sorted) if (!reached.has(id)) nodeStep(id);

  return steps;
}
