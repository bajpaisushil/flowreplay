import { useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { createAndOpenDoc } from '@/persist/documents';
import { useStore } from '@/store';
import { COLOR_TOKENS, type El } from '@/types';
import { TEMPLATES, type Template } from './templates';

/* ---------- schematic preview ---------- */

type NodeEl = Exclude<El, { type: 'connector' }>;
interface PreviewLine { id: string; x1: number; y1: number; x2: number; y2: number; dashed: boolean }
interface PreviewModel { viewBox: string; nodes: NodeEl[]; lines: PreviewLine[] }

function buildPreview(template: Template): PreviewModel | null {
  const board = template.build().boards[0];
  if (!board) return null;
  const els = board.order.map((id) => board.elements[id]).filter((e): e is El => Boolean(e));
  const nodes = els.filter((e): e is NodeEl => e.type !== 'connector');
  if (nodes.length === 0) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const n of nodes) {
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x + n.w);
    maxY = Math.max(maxY, n.y + n.h);
  }
  const pad = Math.max(maxX - minX, maxY - minY) * 0.06 + 8;

  const lines: PreviewLine[] = [];
  for (const e of els) {
    if (e.type !== 'connector') continue;
    const a = e.from.bind ? board.elements[e.from.bind] : undefined;
    const z = e.to.bind ? board.elements[e.to.bind] : undefined;
    lines.push({
      id: e.id,
      x1: a ? a.x + a.w / 2 : e.from.x,
      y1: a ? a.y + a.h / 2 : e.from.y,
      x2: z ? z.x + z.w / 2 : e.to.x,
      y2: z ? z.y + z.h / 2 : e.to.y,
      dashed: e.strokeStyle !== 'solid',
    });
  }
  return {
    viewBox: `${minX - pad} ${minY - pad} ${maxX - minX + pad * 2} ${maxY - minY + pad * 2}`,
    nodes,
    lines,
  };
}

const TOKENS: readonly string[] = COLOR_TOKENS;
function paint(color: string) {
  return TOKENS.includes(color)
    ? { fill: `var(--c-${color}-tint)`, stroke: `var(--c-${color})` }
    : { fill: color, fillOpacity: 0.18, stroke: color };
}

const BAR_WIDTHS = [0.62, 1, 0.9, 0.78, 1, 0.56, 0.84];

function PreviewNode({ el }: { el: NodeEl }) {
  if (el.type === 'frame') {
    return (
      <rect
        x={el.x} y={el.y} width={el.w} height={el.h} rx={18}
        fill="none" stroke="var(--muted-foreground)" strokeOpacity={0.4} strokeWidth={1} vectorEffect="non-scaling-stroke"
      />
    );
  }
  if (el.type === 'text') {
    const count = Math.max(1, Math.min(BAR_WIDTHS.length, Math.round(el.h / 64)));
    const pitch = el.h / count;
    const barH = Math.max(10, pitch * 0.42);
    return (
      <g fill="var(--muted-foreground)">
        {BAR_WIDTHS.slice(0, count).map((frac, i) => (
          <rect
            key={frac + i}
            x={el.x} y={el.y + i * pitch} width={Math.max(8, el.w * frac)} height={barH} rx={barH / 2}
            fillOpacity={i === 0 ? 0.42 : 0.2}
          />
        ))}
      </g>
    );
  }
  if (el.type === 'image' || el.type === 'draw') {
    return <rect x={el.x} y={el.y} width={el.w} height={el.h} rx={10} fill="var(--muted-foreground)" fillOpacity={0.18} />;
  }
  const common = { ...paint(el.color), strokeWidth: 1, vectorEffect: 'non-scaling-stroke' as const };
  if (el.type === 'shape' && el.shape === 'diamond') {
    const mx = el.x + el.w / 2;
    const my = el.y + el.h / 2;
    return <polygon points={`${mx},${el.y} ${el.x + el.w},${my} ${mx},${el.y + el.h} ${el.x},${my}`} {...common} />;
  }
  if (el.type === 'shape' && el.shape === 'ellipse') {
    return <ellipse cx={el.x + el.w / 2} cy={el.y + el.h / 2} rx={el.w / 2} ry={el.h / 2} {...common} />;
  }
  const rx = el.type === 'shape' && el.shape === 'pill' ? el.h / 2 : el.type === 'sticky' ? 6 : 14;
  return <rect x={el.x} y={el.y} width={el.w} height={el.h} rx={rx} {...common} />;
}

function TemplatePreview({ template }: { template: Template }) {
  const model = useMemo(() => buildPreview(template), [template]);
  return (
    <div
      className="aspect-[16/10] w-full overflow-hidden rounded-md border border-border bg-muted/40"
      style={model ? undefined : {
        backgroundImage: 'radial-gradient(color-mix(in srgb, var(--muted-foreground) 45%, transparent) 1px, transparent 1.5px)',
        backgroundSize: '12px 12px',
        backgroundPosition: '6px 6px',
      }}
    >
      {model && (
        <svg viewBox={model.viewBox} preserveAspectRatio="xMidYMid meet" className="block size-full" aria-hidden="true">
          {model.nodes.filter((n) => n.type === 'frame').map((n) => <PreviewNode key={n.id} el={n} />)}
          <g stroke="var(--muted-foreground)" strokeOpacity={0.55} strokeWidth={1} strokeLinecap="round" fill="none">
            {model.lines.map((l) => (
              <line
                key={l.id} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2}
                strokeDasharray={l.dashed ? '3 3' : undefined} vectorEffect="non-scaling-stroke"
              />
            ))}
          </g>
          {model.nodes.filter((n) => n.type !== 'frame').map((n) => <PreviewNode key={n.id} el={n} />)}
        </svg>
      )}
    </div>
  );
}

/* ---------- gallery ---------- */

export function TemplateGallery() {
  const open = useStore((s) => s.dialog === 'templates');
  const setDialog = useStore((s) => s.setDialog);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pick = async (template: Template) => {
    if (busy) return;
    setBusy(template.id);
    setError(null);
    try {
      await createAndOpenDoc(template.build());
      setDialog(null);
    } catch (err) {
      console.error('[templates] could not create document', err);
      setError(`Couldn't create "${template.name}". Please try again.`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next: boolean) => {
        if (!next) {
          setError(null);
          setDialog(null);
        }
      }}
    >
      <DialogContent className="w-[calc(100%-2rem)] max-w-3xl gap-4 sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Start from a template</DialogTitle>
          <DialogDescription>
            Pick a starting point. Each template opens as a new document you can edit freely.
          </DialogDescription>
        </DialogHeader>

        {error && (
          <p role="alert" className="rounded-md border border-border bg-muted px-3 py-2 text-[13px] text-foreground">
            {error}
          </p>
        )}

        <div className="-m-1 max-h-[68vh] overflow-y-auto p-1">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {TEMPLATES.map((template) => {
              const Icon = template.icon;
              return (
                <button
                  key={template.id}
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void pick(template)}
                  className={cn(
                    'group flex flex-col rounded-lg border border-border bg-background p-1.5 text-left outline-none',
                    'transition-[border-color,box-shadow] duration-150',
                    'hover:border-primary/60 hover:ring-2 hover:ring-primary/30',
                    'focus-visible:border-primary/60 focus-visible:ring-2 focus-visible:ring-primary/45',
                    'disabled:pointer-events-none',
                    busy !== null && busy !== template.id && 'opacity-50',
                    busy === template.id && 'border-primary/60 ring-2 ring-primary/30',
                  )}
                >
                  <TemplatePreview template={template} />
                  <span className="mt-2 flex items-center gap-1.5 px-1 text-[13px] font-medium leading-5 text-foreground">
                    <Icon className="size-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-primary" aria-hidden="true" />
                    <span className="truncate">{template.name}</span>
                  </span>
                  <span className="mt-0.5 line-clamp-2 px-1 pb-1 text-[12px] leading-4 text-muted-foreground">
                    {template.description}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
