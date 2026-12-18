import type { Color, ShapeEl, ShapeKind } from '@/types';
import { makeShape } from '@/lib/factory';

/** A workflow node preset shown in the library's Workflow tab. */
export interface FlowNodeDef {
  id: string;
  label: string;
  description: string;
  /** New element positioned at 0,0. */
  make(): ShapeEl;
}

function def(
  id: string, label: string, description: string,
  shape: ShapeKind, color: Color, text: string, w = 150, h = 60,
): FlowNodeDef {
  return { id, label, description, make: () => makeShape(shape, 0, 0, w, h, { text, color, fill: 'tint' }) };
}

const DEFS = {
  start: def('start', 'Start', 'Where the flow begins', 'pill', 'green', 'Start'),
  end: def('end', 'End', 'Where the flow finishes', 'pill', 'red', 'End'),
  action: def('action', 'Action', 'A step or task', 'rect', 'blue', 'Action'),
  decision: def('decision', 'Decision', 'A yes / no branch', 'diamond', 'amber', 'Decision?', 150, 96),
  input: def('input', 'Input', 'Data coming into the flow', 'parallelogram', 'teal', 'Input'),
  output: def('output', 'Output', 'Data leaving the flow', 'parallelogram', 'violet', 'Output'),
  custom: def('custom', 'Custom', 'Anything else: a hand-off, a wait, a sub-flow', 'hexagon', 'gray', 'Custom'),
  data: def('data', 'Data store', 'A database or file the flow reads or writes', 'cylinder', 'green', 'Data', 120, 90),
};

export type FlowNodeId = keyof typeof DEFS;

export const FLOW_NODES: FlowNodeDef[] = Object.values(DEFS);

/** A preset placed at x/y and optionally relabelled (used by the ready-made patterns). */
export function makeFlowNode(id: FlowNodeId, x = 0, y = 0, text?: string): ShapeEl {
  const el = DEFS[id].make();
  return { ...el, x, y, text: text ?? el.text };
}
