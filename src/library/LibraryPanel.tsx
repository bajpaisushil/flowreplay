import { useMemo, useState, type ReactNode } from 'react';
import { Plus, RefreshCw, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { fillOf, strokeOf } from '@/lib/colors';
import { rectOf, shapePath, unionRects } from '@/lib/geometry';
import { cn } from '@/lib/utils';
import { useStore } from '@/store';
import type { Color, ConnectorEnd, El, ShapeKind } from '@/types';
import { refreshModels, useModelList, type ModelList } from './aiModels';
import { BrandLogo, logoSize, logoTile } from './BrandLogo';
import { brandId, getBrand, modelBrand, useBrand } from './brands';
import { CATALOG, CATALOG_BY_ID, CATEGORIES, POPULAR_SERVICES, type CatalogItem, type NamedService } from './catalog';
import { buildLibraryItem, setDragPayload, type LibPayload } from './dnd';
import { latestByProvider, type AiModel } from './modelList';
import { matchScore, searchModels, searchServices, searchTerms } from './search';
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

const LLM = CATALOG_BY_ID.llm as CatalogItem;
/** Grid labels wrap to a second line rather than cut words like "Serverless Function" short. */
const LABEL = 'line-clamp-2 min-w-0 break-words';
const SERVICE_CAP = 10;
const MODEL_CAP = 6;

/** With a logo, a product or model is added as that logo alone; without one (or before logos load), as a named card. */
const servicePayload = (s: NamedService): LibPayload => {
  const icon = brandId(s.name);
  return getBrand(icon) ? { kind: 'component', id: s.kind, icon } : { kind: 'component', id: s.kind, text: s.name };
};
const modelPayload = (m: AiModel): LibPayload => {
  const icon = modelBrand(m);
  return getBrand(icon) ? { kind: 'component', id: 'llm', icon } : { kind: 'component', id: 'llm', text: m.name, sub: m.provider };
};
const customPayload = (name: string): LibPayload => ({ kind: 'component', id: 'custom', text: name });

/** The brand's logo on its tile when there is one, else the kind's icon. */
function IconChip({ item, logo }: { item: CatalogItem; logo?: string }) {
  const brand = useBrand(logo);
  if (brand) {
    return (
      <span className="grid size-6 shrink-0 place-items-center rounded-md" style={logoTile(brand.glyph)}>
        <BrandLogo glyph={brand.glyph} size={logoSize(brand.glyph, 23)} />
      </span>
    );
  }
  const Icon = item.icon;
  return (
    <span
      className="grid size-6 shrink-0 place-items-center rounded-md"
      style={{ background: fillOf(item.color, 'tint'), color: strokeOf(item.color) }}
    >
      <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
    </span>
  );
}

function ComponentItem({ item }: { item: CatalogItem }) {
  return (
    <LibItem payload={{ kind: 'component', id: item.id }} title={item.label} className={GRID_ITEM}>
      <IconChip item={item} />
      <span className={LABEL}>{item.label}</span>
    </LibItem>
  );
}

/** A named product, added as the generic component of its kind with the product's name as the label. */
function ServiceItem({ service }: { service: NamedService }) {
  const item = CATALOG_BY_ID[service.kind];
  if (!item) return null;
  return (
    <LibItem payload={servicePayload(service)} title={`${service.name} · ${item.label}`} className={GRID_ITEM}>
      <IconChip item={item} logo={brandId(service.name)} />
      <span className={LABEL}>{service.name}</span>
    </LibItem>
  );
}

const MONTH = new Intl.DateTimeFormat(undefined, { month: 'short', year: 'numeric' });
const DAY = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

function ModelItem({ model }: { model: AiModel }) {
  const added = model.created ? ` · added ${MONTH.format(model.created * 1000)}` : '';
  return (
    <LibItem payload={modelPayload(model)} title={`${model.name} · ${model.provider}${added}`} className={GRID_ITEM}>
      <IconChip item={LLM} logo={modelBrand(model)} />
      <span className="min-w-0 flex-1 truncate">{model.name}</span>
      <span className="max-w-[42%] shrink-0 truncate text-[11px] text-muted-foreground">{model.provider}</span>
    </LibItem>
  );
}

function CustomItem({ name }: { name: string }) {
  return (
    <LibItem payload={customPayload(name)} title={`Add “${name}” as a component`} className={GRID_ITEM}>
      <span className="grid size-6 shrink-0 place-items-center rounded-md border border-dashed border-muted-foreground/45 text-muted-foreground">
        <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
      </span>
      <span className="min-w-0 truncate">
        Add “<span className="font-medium">{name}</span>” as a component
      </span>
    </LibItem>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h3 className="px-1.5 pt-2.5 pb-1 text-[10.5px] font-medium tracking-wider text-muted-foreground uppercase">{title}</h3>
      {children}
    </section>
  );
}

function MoreButton({ count, onClick }: { count: number; onClick(): void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mt-0.5 w-full rounded-md px-1.5 py-1 text-left text-[11.5px] text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
    >
      Show {count} more
    </button>
  );
}

function ago(at: number): string {
  const min = Math.round((Date.now() - at) / 60_000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
}

const SOURCE_NOTE = "AI models come from OpenRouter's free public catalogue and refresh at most once a day. Nothing about you or your documents is sent.";

/** Where the model list came from, with a manual refresh. */
function ModelSource({ list }: { list: ModelList }) {
  const loading = list.status === 'loading';
  const live = list.source === 'live';
  const label = loading
    ? 'Checking OpenRouter…'
    : list.status === 'error'
      ? `Offline · ${live ? `updated ${ago(list.at)}` : `list from ${DAY.format(list.at)}`}`
      : live
        ? `Updated ${ago(list.at)} from OpenRouter`
        : `Built-in list · ${DAY.format(list.at)}`;
  return (
    <div className="flex items-center gap-1 px-1.5 pt-1 text-[11px] leading-4 text-muted-foreground">
      <span className="min-w-0 flex-1 truncate" title={SOURCE_NOTE}>{label}</span>
      <button
        type="button"
        aria-label="Refresh AI models"
        title="Refresh AI models"
        disabled={loading}
        onClick={() => void refreshModels()}
        className="grid size-5 shrink-0 place-items-center rounded outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-60"
      >
        <RefreshCw size={12} strokeWidth={1.75} className={loading ? 'animate-spin' : undefined} aria-hidden="true" />
      </button>
    </div>
  );
}

function ComponentsPane({ query, setQuery }: { query: string; setQuery(q: string): void }) {
  const raw = query.trim();
  const terms = useMemo(() => searchTerms(raw), [raw]);
  const searching = terms.length > 0;
  const modelList = useModelList();
  // "Show more" applies to the query it was clicked for
  const [expanded, setExpanded] = useState<{ q: string; services: boolean; models: boolean }>({ q: '', services: false, models: false });
  const isOpen = (k: 'services' | 'models') => expanded.q === raw && expanded[k];
  const expand = (k: 'services' | 'models') =>
    setExpanded((e) => ({ ...(e.q === raw ? e : { services: false, models: false }), q: raw, [k]: true }));

  const groups = useMemo(
    () =>
      CATEGORIES.map((category) => ({
        category,
        items: CATALOG.filter((c) => c.category === category && matchScore(`${c.label} ${c.keywords ?? ''}`, terms) >= 0),
      })).filter((g) => g.items.length > 0),
    [terms],
  );
  const services = useMemo(() => (searching ? searchServices(terms) : POPULAR_SERVICES), [searching, terms]);
  const models = useMemo(
    () => (searching ? searchModels(modelList.models, terms) : latestByProvider(modelList.models)),
    [searching, terms, modelList.models],
  );

  /** What Enter adds: an exact name, then a component whose name starts with the query, then the first match. */
  const best = useMemo<LibPayload | null>(() => {
    if (!searching) return null;
    const q = raw.toLowerCase();
    const service = services.find((s) => s.name.toLowerCase() === q);
    if (service) return servicePayload(service);
    const model = models.find((m) => m.name.toLowerCase() === q);
    if (model) return modelPayload(model);
    const generic = groups.flatMap((g) => g.items);
    const startsWith = (name: string) => name.toLowerCase().startsWith(q);
    const g0 = generic.find((c) => startsWith(c.label));
    if (g0) return { kind: 'component', id: g0.id };
    const s0 = services.find((s) => startsWith(s.name));
    if (s0) return servicePayload(s0);
    const m0 = models.find((m) => startsWith(m.name));
    if (m0) return modelPayload(m0);
    if (generic[0]) return { kind: 'component', id: generic[0].id };
    if (services[0]) return servicePayload(services[0]);
    if (models[0]) return modelPayload(models[0]);
    return customPayload(raw);
  }, [searching, raw, groups, services, models]);

  const shownServices = searching && !isOpen('services') ? services.slice(0, SERVICE_CAP) : services;
  const shownModels = searching && !isOpen('models') ? models.slice(0, MODEL_CAP) : models;
  const nothing = searching && !groups.length && !services.length && !models.length;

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
              // keep typing out of the canvas shortcuts; Enter adds the best match; Escape clears, then leaves the field
              e.stopPropagation();
              if (e.key === 'Enter' && !e.nativeEvent.isComposing && !e.repeat && best) {
                e.preventDefault();
                insertFromLibrary(best);
                return;
              }
              if (e.key !== 'Escape') return;
              if (query) setQuery('');
              else e.currentTarget.blur();
            }}
            placeholder="Search, e.g. Slack, GPT"
            aria-label="Search components, services and AI models"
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
          <Section key={g.category} title={g.category}>
            <div className="grid grid-cols-2 gap-0.5">
              {g.items.map((item) => (
                <ComponentItem key={item.id} item={item} />
              ))}
            </div>
          </Section>
        ))}

        {shownServices.length > 0 && (
          <Section title={searching ? 'Services' : 'Popular services'}>
            <div className="grid grid-cols-2 gap-0.5">
              {shownServices.map((s) => (
                <ServiceItem key={`${s.kind}:${s.name}`} service={s} />
              ))}
            </div>
            {shownServices.length < services.length && (
              <MoreButton count={services.length - shownServices.length} onClick={() => expand('services')} />
            )}
          </Section>
        )}

        {shownModels.length > 0 && (
          <Section title={searching ? 'AI models' : 'Latest AI models'}>
            <div className="flex flex-col gap-0.5">
              {shownModels.map((m) => (
                <ModelItem key={`${m.provider}|${m.name}`} model={m} />
              ))}
            </div>
            {shownModels.length < models.length && (
              <MoreButton count={models.length - shownModels.length} onClick={() => expand('models')} />
            )}
          </Section>
        )}
        {(!searching || shownModels.length > 0) && <ModelSource list={modelList} />}

        {searching && (
          <div className="mt-2 border-t border-border pt-1.5">
            {nothing && (
              <p className="px-1.5 pt-1 pb-1.5 text-[12px] text-muted-foreground">No matches for “{raw}”.</p>
            )}
            <CustomItem name={raw} />
          </div>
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
