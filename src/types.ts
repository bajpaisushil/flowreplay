import type { JSONContent } from '@tiptap/core';

export type Tool =
  | 'select' | 'hand' | 'text' | 'sticky' | 'rect' | 'ellipse' | 'diamond'
  | 'draw' | 'arrow' | 'line' | 'image' | 'frame';

/** Palette tokens resolve to theme-aware colours (see index.css --c-*). A `#hex` string is used verbatim. */
export type ColorToken = 'ink' | 'gray' | 'red' | 'orange' | 'amber' | 'green' | 'teal' | 'blue' | 'violet' | 'pink';
export type Color = ColorToken | `#${string}`;
export const COLOR_TOKENS: ColorToken[] = ['ink', 'gray', 'red', 'orange', 'amber', 'green', 'teal', 'blue', 'violet', 'pink'];

export type FillStyle = 'none' | 'tint' | 'solid';
export type StrokeStyle = 'solid' | 'dashed' | 'dotted';
export type ShapeKind = 'rect' | 'ellipse' | 'diamond' | 'pill' | 'parallelogram' | 'hexagon' | 'cylinder';
export type Routing = 'straight' | 'elbow' | 'curved';
export type Head = 'none' | 'arrow' | 'triangle' | 'dot';

interface Base {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Group membership, innermost first. */
  groupIds?: string[];
  locked?: boolean;
  opacity?: number;
}

export interface ShapeEl extends Base {
  type: 'shape';
  shape: ShapeKind;
  text: string;
  color: Color;
  fill: FillStyle;
  strokeWidth: number;
  strokeStyle: StrokeStyle;
  fontSize: number;
}

export interface TextEl extends Base {
  type: 'text';
  /** Tiptap/ProseMirror JSON document. */
  doc: JSONContent;
  /** true: width follows content. false: fixed width `w`, height follows content. */
  autoWidth: boolean;
  color: Color;
  fontSize: number;
}

export interface StickyEl extends Base {
  type: 'sticky';
  text: string;
  color: Color;
  fontSize: number;
}

export interface DrawEl extends Base {
  type: 'draw';
  /** Flat [x0,y0,x1,y1,…] relative to the element's x/y. */
  points: number[];
  color: Color;
  strokeWidth: number;
}

export interface ConnectorEnd {
  x: number;
  y: number;
  /** Id of the element this end is attached to. When set, x/y are a cached fallback. */
  bind?: string;
}

/** Connectors ignore Base x/y/w/h; geometry comes from `from`/`to`. */
export interface ConnectorEl extends Base {
  type: 'connector';
  from: ConnectorEnd;
  to: ConnectorEnd;
  routing: Routing;
  startHead: Head;
  endHead: Head;
  text: string;
  color: Color;
  strokeWidth: number;
  strokeStyle: StrokeStyle;
}

export interface ImageEl extends Base {
  type: 'image';
  /** data: URL */
  src: string;
}

export interface FrameEl extends Base {
  type: 'frame';
  text: string;
  color: Color;
}

/** Software-architecture component. `kind` is an id from library/catalog.ts. */
export interface ComponentEl extends Base {
  type: 'component';
  kind: string;
  text: string;
  sub?: string;
  /** Brand logo id (library/brandIcons.ts), drawn instead of the kind's icon. */
  icon?: string;
  color: Color;
  fill: FillStyle;
  /** card: icon + label in a row · tile: icon over label · icon: the icon alone, label (if any) underneath. */
  variant: 'card' | 'tile' | 'icon';
}

export type El = ShapeEl | TextEl | StickyEl | DrawEl | ConnectorEl | ImageEl | FrameEl | ComponentEl;
export type ElType = El['type'];

export interface FlowStep {
  id: string;
  title: string;
  body: string;
  /** Element ids (nodes and connectors) highlighted during this step. */
  targets: string[];
}

export interface Flow {
  id: string;
  name: string;
  steps: FlowStep[];
}

export interface Camera { x: number; y: number; z: number }

export interface Board {
  id: string;
  name: string;
  elements: Record<string, El>;
  /** z-order, back to front. */
  order: string[];
  flows: Flow[];
  camera?: Camera;
}

export interface Doc {
  id: string;
  title: string;
  boards: Board[];
  createdAt: number;
  updatedAt: number;
}

export interface Rect { x: number; y: number; w: number; h: number }
export interface Pt { x: number; y: number }

export interface Playback {
  flowId: string;
  index: number;
  playing: boolean;
  speed: number;
}
