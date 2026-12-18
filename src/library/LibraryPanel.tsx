import { useMemo, useState, type ReactNode } from 'react';
import { Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { fillOf, strokeOf } from '@/lib/colors';
import { rectOf, shapePath, unionRects } from '@/lib/geometry';
import { cn } from '@/lib/utils';
import { useStore } from '@/store';
import type { Color, ConnectorEnd, El, ShapeKind } from '@/types';
import { CATALOG, CATEGORIES, type CatalogItem } from './catalog';
import { buildLibraryItem, setDragPayload, type LibPayload } from './dnd';
import { FLOW_NODES, type FlowNodeDef } from './flowNodes';
import { PATTERNS, type Pattern } from './patterns';

// ---------- click-to-insert ----------

const CASCADE = 24;
let insertCount = 0;
let lastSpot = '';

/** Insert at the viewport centre and select. Repeated clicks cascade so items never land exactly on top of each other. */
function insertFromLibrary(payload: LibPayload) {
  const els = buildLibraryItem(payload);
  if (!els || !els.length) return;
  const s = useStore.getState();
  const c = s.viewCenter();
  // a new board or a moved camera starts a fresh cascade
  const spot = `${s.boardId}:${Math.round(c.x)}:${Math.round(c.y)}`;
  if (spot !== lastSpot) {
    lastSpot = spot;
    insertCount = 0;
  }
  const n = insertCount++;
  s.insertElements(els, { x: c.x + n * CASCADE, y: c.y + n * CASCADE });
  s.setTool('select');
}

// ---------- shared item ----------

interface LibItemProps {
  payload: LibPayload;
  title?: string;
  className?: string;
  children: ReactNode;
}

/**
 * A library entry: click (or Enter / Space) inserts it, dragging it carries the payload to the canvas.
 * Rendered as a div with button semantics because some browsers will not start a drag from a <button>.
 */
function LibItem({ payload, title, className, children }: LibItemProps) {
  return (
    <div
      role="button"
      tabIndex={0}
      title={title}
      draggable
      onDragStart={(e) => setDragPayload(e, payload)}
      onDragEnd={(e) => e.currentTarget.blur()}
      onClick={(e) => {
        insertFromLibrary(payload);
        // a pointer click hands focus back so canvas shortcuts (space-pan, delete…) act on the new selection
        if (e.detail > 0) e.currentTarget.blur();
      }}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) insertFromLibrary(payload);
      }}
      className={cn(
        'cursor-pointer outline-none transition-colors select-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50',
        className,
      )}
    >
      {children}
    </div>
  );
}

const GRID_ITEM = 'flex min-w-0 items-center gap-2 rounded-md p-1.5 text-[12px] leading-4 text-foreground';
const PANE = 'flex min-h-0 flex-col data-[state=inactive]:hidden';
const SCROLL = 'min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2 [scrollbar-width:thin]';

// ---------- components ----------

function ComponentItem({ item }: { item: CatalogItem }) {
  const Icon = item.icon;
  return (
    <LibItem payload={{ kind: 'component', id: item.id }} title={item.label} className={GRID_ITEM}>
      <span
        className="grid size-6 shrink-0 place-items-center rounded-md"
        style={{ background: fillOf(item.color, 'tint'), color: strokeOf(item.color) }}
      >
        <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
      </span>
      <span className="truncate">{item.label}</span>
    </LibItem>
  );
}

function ComponentsPane({ query, setQuery }: { query: string; setQuery(q: string): void }) {
  const groups = useMemo(() => {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    const matches = (c: CatalogItem) => {
      const hay = `${c.label} ${c.keywords ?? ''}`.toLowerCase();
      return terms.every((t) => hay.includes(t));
    };
    return CATEGORIES.map((category) => ({
      category,
      items: CATALOG.filter((c) => c.category === category && matches(c)),
    })).filter((g) => g.items.length > 0);
  }, [query]);

  return (
    <>
      <div className="shrink-0 px-2 pb-1">
        <div className="relative">
          <Search
            size={14}
            strokeWidth={1.75}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              // keep typing out of the canvas shortcuts; Escape clears, then leaves the field
              e.stopPropagation();
              if (e.key !== 'Escape') return;
              if (query) setQuery('');
              else e.currentTarget.blur();
            }}
            placeholder="Search components"
            aria-label="Search components"
            autoComplete="off"
            spellCheck={false}
            className="pr-8 pl-8 max-sm:text-[16px]"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              title="Clear search"
              onClick={() => setQuery('')}
              className="absolute top-1/2 right-1 grid size-6 -translate-y-1/2 place-items-center rounded text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <X size={14} strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
      <div className={SCROLL}>
        {groups.map((g) => (
          <section key={g.category} aria-label={g.category}>
            <h3 className="px-1.5 pt-2.5 pb-1 text-[10.5px] font-medium tracking-wider text-muted-foreground uppercase">
              {g.category}
            </h3>
            <div className="grid grid-cols-2 gap-0.5">
              {g.items.map((item) => (
                <ComponentItem key={item.id} item={item} />
              ))}
            </div>
          </section>
        ))}
        {groups.length === 0 && (
          <p className="px-1.5 py-6 text-center text-[12px] text-muted-foreground">
            No components match “{query.trim()}”.
          </p>
        )}
      </div>
    </>
  );
}

// ---------- workflow ----------

/** Glyphs are drawn at this virtual size and scaled down 4×, so corner radii and slants keep their proportions. */
const GLYPH_BOX: Partial<Record<ShapeKind, [number, number]>> = { diamond: [104, 80], cylinder: [80, 80] };

function ShapeGlyph({ shape, fill, stroke }: { shape: ShapeKind; fill: string; stroke: string }) {
  const [w, h] = GLYPH_BOX[shape] ?? [104, 64];
  const ry = Math.min(h * 0.15, 14);
  return (
    <svg width={28} height={22} viewBox={`-4 -4 ${w + 8} ${h + 8}`} className="shrink-0" aria-hidden="true">
      <path
        d={shapePath(shape, w, h)}
        fill={fill}
        stroke={stroke}
        strokeWidth={1.5}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      {shape === 'cylinder' && (
        <path
          d={`M0 ${ry} A${w / 2} ${ry} 0 0 0 ${w} ${ry}`}
          fill="none"
          stroke={stroke}
          strokeWidth={1.5}
          vectorEffect="non-scaling-stroke"
        />
      )}
    </svg>
  );
}

function FlowItem({ def }: { def: FlowNodeDef }) {
  const el = useMemo(() => def.make(), [def]);
  return (
    <LibItem payload={{ kind: 'flow', id: def.id }} title={def.description} className={GRID_ITEM}>
      <ShapeGlyph shape={el.shape} fill={fillOf(el.color, el.fill)} stroke={strokeOf(el.color)} />
      <span className="truncate">{def.label}</span>
    </LibItem>
  );
}

// ---------- patterns ----------

const PREVIEW_W = 236;
const PREVIEW_PAD = 8;

interface PreviewNode { id: string; x: number; y: number; w: number; h: number; fill: string; stroke: string; path?: string }
interface PreviewLine { id: string; x1: number; y1: number; x2: number; y2: number; dashed: boolean }
interface Preview { h: number; scale: number; nodes: PreviewNode[]; lines: PreviewLine[] }

/** Mini schematic of a pattern: nodes as small boxes, connectors as lines between node centres, scaled to fit. */
function buildPreview(pattern: Pattern): Preview {
  const els = pattern.build();
  const nodes = els.filter((e) => e.type !== 'connector');
  const byId = new Map<string, El>(nodes.map((e) => [e.id, e]));
  const bounds = unionRects(nodes.map(rectOf)) ?? { x: 0, y: 0, w: 1, h: 1 };
  // top-down flows get a taller frame so their nodes stay legible
  const h = bounds.h > bounds.w ? 112 : 72;
  const scale = Math.min(
    (PREVIEW_W - PREVIEW_PAD * 2) / Math.max(bounds.w, 1),
    (h - PREVIEW_PAD * 2) / Math.max(bounds.h, 1),
    0.3,
  );
  const ox = (PREVIEW_W - bounds.w * scale) / 2 - bounds.x * scale;
  const oy = (h - bounds.h * scale) / 2 - bounds.y * scale;
  const centre = (end: ConnectorEnd) => {
    const el = end.bind ? byId.get(end.bind) : undefined;
    const p = el ? { x: el.x + el.w / 2, y: el.y + el.h / 2 } : end;
    return { x: ox + p.x * scale, y: oy + p.y * scale };
  };

  const out: Preview = { h, scale, nodes: [], lines: [] };
  for (const el of els) {
    if (el.type === 'connector') {
      const a = centre(el.from), b = centre(el.to);
      out.lines.push({ id: el.id, x1: a.x, y1: a.y, x2: b.x, y2: b.y, dashed: el.strokeStyle !== 'solid' });
      continue;
    }
    const color: Color = 'color' in el ? el.color : 'gray';
    out.nodes.push({
      id: el.id,
      x: ox + el.x * scale,
      y: oy + el.y * scale,
      w: el.w * scale,
      h: el.h * scale,
      fill: el.type === 'frame' ? 'none' : fillOf(color, 'tint'),
      stroke: strokeOf(color),
      path: el.type === 'shape' ? shapePath(el.shape, el.w, el.h) : undefined,
    });
  }
  return out;
}

function PatternCard({ pattern }: { pattern: Pattern }) {
  const pv = useMemo(() => buildPreview(pattern), [pattern]);
  return (
    <LibItem
      payload={{ kind: 'pattern', id: pattern.id }}
      className="flex flex-col rounded-lg border border-border p-2 hover:border-foreground/15"
    >
      <svg
        viewBox={`0 0 ${PREVIEW_W} ${pv.h}`}
        className="w-full rounded-md bg-canvas"
        style={{ height: pv.h }}
        aria-hidden="true"
      >
        {pv.lines.map((l) => (
          <line
            key={l.id}
            x1={l.x1}
            y1={l.y1}
            x2={l.x2}
            y2={l.y2}
            stroke="var(--muted-foreground)"
            strokeOpacity={0.6}
            strokeWidth={1}
            strokeDasharray={l.dashed ? '3 2.5' : undefined}
          />
        ))}
        {pv.nodes.map((n) =>
          n.path ? (
            <path
              key={n.id}
              d={n.path}
              transform={`translate(${n.x} ${n.y}) scale(${pv.scale})`}
              fill={n.fill}
              stroke={n.stroke}
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          ) : (
            <rect
              key={n.id}
              x={n.x}
              y={n.y}
              width={n.w}
              height={n.h}
              rx={Math.min(3, n.h / 2)}
              fill={n.fill}
              stroke={n.stroke}
              strokeWidth={1}
            />
          ),
        )}
      </svg>
      <span className="mt-2 text-[12.5px] leading-4 font-medium text-foreground">{pattern.name}</span>
      <span className="mt-0.5 text-[11.5px] leading-4 text-muted-foreground">{pattern.description}</span>
    </LibItem>
  );
}

// ---------- panel ----------

type TabId = 'components' | 'workflow' | 'patterns';

export function LibraryPanel() {
  const open = useStore((s) => s.panel === 'library');
  const [tab, setTab] = useState<TabId>('components');
  const [query, setQuery] = useState('');
  if (!open) return null;

  return (
    <aside
      aria-label="Library"
      className="fr-surface fixed top-16 left-3 z-30 flex max-h-[calc(100vh_-_128px)] w-[calc(100vw_-_24px)] flex-col overflow-hidden text-[13px] text-foreground sm:left-16 sm:w-[272px]"
    >
      <header className="flex h-10 shrink-0 items-center justify-between pr-1.5 pl-3.5">
        <h2 className="text-[13px] font-semibold">Library</h2>
        <Button
          variant="ghost"
          size="icon"
          className="size-7 text-muted-foreground"
          aria-label="Close library"
          title="Close"
          onClick={() => useStore.getState().setPanel(null)}
        >
          <X size={16} strokeWidth={1.75} aria-hidden="true" />
        </Button>
      </header>

      <Tabs value={tab} onValueChange={(v) => setTab(v as TabId)} className="min-h-0 flex-1 gap-0">
        <div className="shrink-0 px-2 pb-2">
          <TabsList className="flex w-full">
            <TabsTrigger value="components" className="px-1 text-[12px]">Components</TabsTrigger>
            <TabsTrigger value="workflow" className="px-1 text-[12px]">Workflow</TabsTrigger>
            <TabsTrigger value="patterns" className="px-1 text-[12px]">Patterns</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="components" className={PANE}>
          <ComponentsPane query={query} setQuery={setQuery} />
        </TabsContent>

        <TabsContent value="workflow" className={PANE}>
          <div className={SCROLL}>
            <p className="px-1.5 pt-0.5 pb-2 text-[12px] leading-4 text-muted-foreground">
              Drag from the dots on a selected node to connect it.
            </p>
            <div className="grid grid-cols-2 gap-0.5">
              {FLOW_NODES.map((def) => (
                <FlowItem key={def.id} def={def} />
              ))}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="patterns" className={PANE}>
          <div className={cn(SCROLL, 'flex flex-col gap-2')}>
            {PATTERNS.map((p) => (
              <PatternCard key={p.id} pattern={p} />
            ))}
          </div>
        </TabsContent>
      </Tabs>

      <p className="shrink-0 border-t border-border px-3.5 py-2 text-[11px] leading-4 text-muted-foreground">
        Click to add, or drag onto the canvas.
      </p>
    </aside>
  );
}
