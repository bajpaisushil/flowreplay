import {
  Fragment, useCallback, useEffect, useId, useMemo, useRef, useState,
  type KeyboardEvent as ReactKeyboardEvent, type ReactNode,
} from 'react';
import {
  ALargeSmall, AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical,
  AlignHorizontalDistributeCenter, AlignStartHorizontal, AlignStartVertical, AlignVerticalDistributeCenter,
  ArrowDown, ArrowLeftRight, ArrowUp, Blend, BringToFront, Check, Component, CopyPlus, Ellipsis, Group, Lock,
  LockOpen, Play, Search, SendToBack, Sticker, Trash2, Type, Ungroup, type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem,
  DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { COLOR_NAMES, fillOf, strokeOf } from '@/lib/colors';
import { cn, isMac, modKey } from '@/lib/utils';
import { CATALOG, CATALOG_BY_ID, CATEGORIES, type CatalogItem } from '@/library/catalog';
import { BrandLogo, logoSize, logoTile } from '@/library/BrandLogo';
import { useBrand, useBrands } from '@/library/brands';
import { ICON_SIZE } from '@/library/dnd';
import { generateSteps } from '@/replay/generate';
import { getBoard, useBoard, useStore, type AlignMode, type ElPatch } from '@/store';
import {
  COLOR_TOKENS, type Color, type ComponentEl, type El, type ElType, type FillStyle, type Head, type ImageEl,
  type Routing, type ShapeKind, type StrokeStyle,
} from '@/types';

/* ---------------------------------- helpers ---------------------------------- */

const store = () => useStore.getState();
const idsOf = (els: El[]) => els.map((el) => el.id);

/** Selected elements of the given types, narrowed. */
function pick<T extends ElType>(els: El[], ...types: T[]) {
  return els.filter((el): el is Extract<El, { type: T }> => (types as ElType[]).includes(el.type));
}

/** The value every item shares for `key`, or undefined when they differ (nothing is highlighted). */
function common<T, K extends keyof T>(items: T[], key: K): T[K] | undefined {
  if (!items.length) return undefined;
  const first = items[0][key];
  return items.every((item) => item[key] === first) ? first : undefined;
}

const kbd = (key: string, shift = false) =>
  isMac ? `${shift ? '⇧' : ''}${modKey}${key}` : `${modKey}+${shift ? 'Shift+' : ''}${key}`;
const DELETE_KEY = isMac ? '⌫' : 'Del';

const FALLBACK_HEX = '#5b5bd6';
const RAINBOW = 'conic-gradient(from 90deg, #ef4444, #f59e0b, #22c55e, #06b6d4, #6366f1, #ec4899, #ef4444)';

function hex6(raw: string | undefined): string | undefined {
  const m = raw?.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
  if (!m) return undefined;
  const h = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1].slice(0, 6);
  return `#${h.toLowerCase()}`;
}

/** `<input type="color">` only accepts #rrggbb, so palette tokens are resolved through their CSS variable. */
function pickerSeed(color: Color | undefined): string {
  if (!color || typeof document === 'undefined') return FALLBACK_HEX;
  if (color.startsWith('#')) return hex6(color) ?? FALLBACK_HEX;
  return hex6(getComputedStyle(document.body).getPropertyValue(`--c-${color}-solid`)) ?? FALLBACK_HEX;
}

/** Keep typing inside the bar's inputs away from the canvas shortcuts (Escape and Tab still reach the popover). */
function keepLocal(e: ReactKeyboardEvent) {
  if (e.key !== 'Escape' && e.key !== 'Tab') e.stopPropagation();
}

/**
 * Radix closes (and unmounts) a popover or menu on Escape before the key reaches the canvas shortcuts, which
 * would then clear the selection as well. One Escape closes one thing.
 */
const keepEscape = (e: KeyboardEvent) => e.stopPropagation();

/** Keys pressed inside an open menu (arrows, type-ahead, Enter) belong to the menu, not to the canvas shortcuts. */
const keepKeys = (e: ReactKeyboardEvent) => e.stopPropagation();

/** Give focus to the panel itself rather than its first option, which would otherwise light up and show its tooltip. */
function focusPanel(e: Event) {
  e.preventDefault();
  (e.currentTarget as HTMLElement | null)?.focus();
}

/**
 * Coalesces a burst of live updates (dragging in the native colour picker, typing a sublabel) into one undo
 * entry. The burst ends on commit, on the next pointer press anywhere, or when the control unmounts.
 */
function useLiveEdit() {
  const active = useRef(false);
  const end = useCallback(() => {
    if (!active.current) return;
    active.current = false;
    window.removeEventListener('pointerdown', end, true);
    store().endGesture();
  }, []);
  const begin = useCallback(() => {
    if (active.current) return;
    active.current = true;
    store().beginGesture();
    window.addEventListener('pointerdown', end, true);
  }, [end]);
  useEffect(() => end, [end]);
  return { begin, end };
}

function createWalkthrough() {
  const s = store();
  const steps = generateSteps(s.selection, getBoard());
  s.addFlow(undefined, steps);
  s.setPanel('replay');
}

/* ---------------------------------- glyphs ---------------------------------- */

/** 16px glyph drawn at the same visual weight as the lucide icons next to it. */
function Glyph({ children, flip }: { children: ReactNode; flip?: boolean }) {
  return (
    <svg
      viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
      className="size-4 shrink-0" style={flip ? { transform: 'scaleX(-1)' } : undefined}
    >
      {children}
    </svg>
  );
}

const SHAPE_PATHS: Record<ShapeKind, ReactNode> = {
  rect: <rect x="2" y="3.5" width="12" height="9" rx="1.5" />,
  ellipse: <ellipse cx="8" cy="8" rx="6" ry="4.75" />,
  diamond: <path d="M8 2 14 8 8 14 2 8Z" />,
  pill: <rect x="1.5" y="4.5" width="13" height="7" rx="3.5" />,
  parallelogram: <path d="M5 3.5h9.5l-3.5 9H1.5Z" />,
  hexagon: <path d="M4.75 3h6.5L14.5 8l-3.25 5h-6.5L1.5 8Z" />,
  cylinder: (
    <>
      <ellipse cx="8" cy="4.25" rx="5" ry="1.9" />
      <path d="M3 4.25v7.5c0 1.05 2.24 1.9 5 1.9s5-.85 5-1.9v-7.5" />
    </>
  ),
};

const ROUTING_PATHS: Record<Routing, ReactNode> = {
  straight: <path d="M3 13 13 3" />,
  elbow: <path d="M2.5 12.5H8v-9h5.5" />,
  curved: <path d="M2.5 12.5C9 12.5 7 3.5 13.5 3.5" />,
};

/** Drawn with the head on the right; flipped for the start of a connector. */
const HEAD_PATHS: Record<Head, ReactNode> = {
  none: <path d="M2.5 8h11" />,
  arrow: (
    <>
      <path d="M2.5 8h11" />
      <path d="m9.75 4.25 3.75 3.75-3.75 3.75" />
    </>
  ),
  triangle: (
    <>
      <path d="M2.5 8h6" />
      <path d="M8.75 4.5 13.5 8l-4.75 3.5Z" fill="currentColor" />
    </>
  ),
  dot: (
    <>
      <path d="M2.5 8h6" />
      <circle cx="11" cy="8" r="2.5" fill="currentColor" />
    </>
  ),
};

const DASH: Record<StrokeStyle, string | undefined> = { solid: undefined, dashed: '3.5 2.5', dotted: '0.1 2.9' };

const fillGlyph = (fill: FillStyle) => (
  <Glyph>
    <rect
      x="2.5" y="2.5" width="11" height="11" rx="2.5"
      fill={fill === 'none' ? 'none' : 'currentColor'} fillOpacity={fill === 'tint' ? 0.22 : 1}
    />
  </Glyph>
);

const strokeGlyph = (
  <Glyph>
    <path d="M2.5 4h11" strokeWidth="1" />
    <path d="M2.5 8h11" strokeWidth="1.6" />
    <path d="M2.5 12.25h11" strokeWidth="2.4" />
  </Glyph>
);

/* ---------------------------------- options ---------------------------------- */

interface Opt<T> { value: T; label: string; content: ReactNode }

const FILL_OPTS: Opt<FillStyle>[] = [
  { value: 'none', label: 'No fill', content: fillGlyph('none') },
  { value: 'tint', label: 'Tinted fill', content: fillGlyph('tint') },
  { value: 'solid', label: 'Solid fill', content: fillGlyph('solid') },
];

const WIDTH_OPTS: Opt<number>[] = [
  { value: 1.5, label: 'Small', content: 'S' },
  { value: 2, label: 'Medium', content: 'M' },
  { value: 3, label: 'Large', content: 'L' },
  { value: 4.5, label: 'Extra large', content: 'XL' },
];

const DASH_OPTS: Opt<StrokeStyle>[] = (
  [['solid', 'Solid'], ['dashed', 'Dashed'], ['dotted', 'Dotted']] as [StrokeStyle, string][]
).map(([value, label]) => ({
  value, label,
  content: <Glyph><path d="M2 8h12" strokeWidth="1.6" strokeDasharray={DASH[value]} /></Glyph>,
}));

const SHAPE_OPTS: Opt<ShapeKind>[] = (
  [
    ['rect', 'Rectangle'], ['ellipse', 'Ellipse'], ['diamond', 'Diamond'], ['pill', 'Pill'],
    ['parallelogram', 'Parallelogram'], ['hexagon', 'Hexagon'], ['cylinder', 'Cylinder'],
  ] as [ShapeKind, string][]
).map(([value, label]) => ({ value, label, content: <Glyph>{SHAPE_PATHS[value]}</Glyph> }));

const SIZE_OPTS: Opt<number>[] = [
  { value: 13, label: 'Small', content: 'S' },
  { value: 16, label: 'Medium', content: 'M' },
  { value: 20, label: 'Large', content: 'L' },
  { value: 28, label: 'Extra large', content: 'XL' },
];

const ROUTING_OPTS: Opt<Routing>[] = (
  [['straight', 'Straight'], ['elbow', 'Elbow'], ['curved', 'Curved']] as [Routing, string][]
).map(([value, label]) => ({ value, label, content: <Glyph>{ROUTING_PATHS[value]}</Glyph> }));

const HEAD_LABELS: [Head, string][] = [['none', 'None'], ['arrow', 'Arrow'], ['triangle', 'Triangle'], ['dot', 'Dot']];
const headOpts = (flip: boolean): Opt<Head>[] =>
  HEAD_LABELS.map(([value, label]) => ({ value, label, content: <Glyph flip={flip}>{HEAD_PATHS[value]}</Glyph> }));
const START_HEAD_OPTS = headOpts(true);
const END_HEAD_OPTS = headOpts(false);

const VARIANT_OPTS: Opt<ComponentEl['variant']>[] = [
  {
    value: 'card', label: 'Card',
    content: (
      <Glyph>
        <rect x="1.5" y="4" width="13" height="8" rx="2" />
        <rect x="3.75" y="6.25" width="3.5" height="3.5" rx=".75" />
        <path d="M9.5 8h2.75" />
      </Glyph>
    ),
  },
  {
    value: 'tile', label: 'Tile',
    content: (
      <Glyph>
        <rect x="3.5" y="1.75" width="9" height="9" rx="2" />
        <path d="M4.5 13.75h7" />
      </Glyph>
    ),
  },
  {
    value: 'icon', label: 'Icon only',
    content: (
      <Glyph>
        <rect x="3" y="3" width="10" height="10" rx="2.5" />
      </Glyph>
    ),
  },
];

const ALIGN_OPTS: { mode: AlignMode; label: string; icon: LucideIcon }[] = [
  { mode: 'left', label: 'Align left', icon: AlignStartVertical },
  { mode: 'center', label: 'Align centre', icon: AlignCenterVertical },
  { mode: 'right', label: 'Align right', icon: AlignEndVertical },
  { mode: 'top', label: 'Align top', icon: AlignStartHorizontal },
  { mode: 'middle', label: 'Align middle', icon: AlignCenterHorizontal },
  { mode: 'bottom', label: 'Align bottom', icon: AlignEndHorizontal },
];

const OPACITIES = [100, 75, 50, 25];

/* ---------------------------------- primitives ---------------------------------- */

const ICON = { size: 16, strokeWidth: 1.75 } as const;
const BAR_BTN = 'size-8 shrink-0 rounded-md p-0 text-foreground/75 hover:bg-accent hover:text-foreground';
const BAR_BTN_OPEN = 'bg-accent text-foreground';
const OPT_BTN =
  'flex shrink-0 items-center justify-center rounded-[6px] text-xs font-medium text-foreground/75 outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring';
const OPT_ON = 'bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary';
const SWATCH =
  'size-6 rounded-full border border-black/10 outline-none transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-popover dark:border-white/15';
const SWATCH_ON = 'ring-2 ring-ring ring-offset-2 ring-offset-popover';

/** Tooltips never intercept the pointer, so they cannot cover a neighbouring control. */
function Tip({ label, side = 'bottom', children }: { label: string; side?: 'top' | 'bottom'; children: ReactNode }) {
  return (
    <Tooltip disableHoverableContent>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side={side} sideOffset={8} className="pointer-events-none">{label}</TooltipContent>
    </Tooltip>
  );
}

function Divider() {
  return <span aria-hidden="true" className="mx-1 h-5 w-px shrink-0 bg-border" />;
}

function Caption({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('px-0.5 pb-1 text-[11px] font-medium text-muted-foreground', className)}>{children}</div>;
}

function IconButton({ label, onClick, className, children }: {
  label: string; onClick: () => void; className?: string; children: ReactNode;
}) {
  return (
    <Tip label={label}>
      <Button type="button" variant="ghost" size="icon" aria-label={label} onClick={onClick} className={cn(BAR_BTN, className)}>
        {children}
      </Button>
    </Tip>
  );
}

/** Small action button used inside popovers. */
function PanelButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <Tip label={label}>
      <button type="button" aria-label={label} onClick={onClick} className={cn(OPT_BTN, 'size-7')}>
        {children}
      </button>
    </Tip>
  );
}

/** Icon button in the bar that opens a popover. Its tooltip stays out of the way while the popover is open. */
function BarPopover({ label, trigger, className, autoFocus, children }: {
  label: string;
  trigger: ReactNode;
  className?: string;
  /** Focus the first field when the popover opens (used for search). */
  autoFocus?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip disableHoverableContent>
        <PopoverTrigger asChild>
          <TooltipTrigger asChild>
            <Button
              type="button" variant="ghost" size="icon" aria-label={label}
              className={cn(BAR_BTN, open && BAR_BTN_OPEN)}
            >
              {trigger}
            </Button>
          </TooltipTrigger>
        </PopoverTrigger>
        {!open && <TooltipContent side="bottom" sideOffset={8} className="pointer-events-none">{label}</TooltipContent>}
      </Tooltip>
      <PopoverContent
        side="bottom" align="center" sideOffset={10} collisionPadding={12}
        className={cn('w-auto rounded-lg p-2', className)}
        onOpenAutoFocus={autoFocus ? undefined : focusPanel}
        onEscapeKeyDown={keepEscape}
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}

function Segmented<T extends string | number>({ label, value, options, onChange, inBar, tipSide, className }: {
  label: string;
  value: T | undefined;
  options: Opt<T>[];
  onChange: (value: T) => void;
  /** Sized to sit directly in the bar rather than inside a popover. */
  inBar?: boolean;
  tipSide?: 'top' | 'bottom';
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn('flex shrink-0 items-center gap-0.5', className)}>
      {options.map((opt) => {
        const on = opt.value === value;
        return (
          <Tip key={String(opt.value)} label={opt.label} side={tipSide}>
            <button
              type="button" aria-pressed={on} aria-label={opt.label}
              onClick={() => onChange(opt.value)}
              className={cn(OPT_BTN, inBar ? 'h-8 w-7' : 'h-7 min-w-7 px-1.5', on && OPT_ON)}
            >
              {opt.content}
            </button>
          </Tip>
        );
      })}
    </div>
  );
}

/* ---------------------------------- panels ---------------------------------- */

function ColorPanel({ value, onPick }: { value: Color | undefined; onPick: (color: Color) => void }) {
  const live = useLiveEdit();
  const input = useRef<HTMLInputElement>(null);
  const custom = value?.startsWith('#') ? value : undefined;

  // The native picker reports a finished choice with a DOM `change` event, which React does not surface on its own.
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    el.addEventListener('change', live.end);
    return () => el.removeEventListener('change', live.end);
  }, [live.end]);

  return (
    <div>
      <div role="group" aria-label="Palette" className="grid grid-cols-5 gap-2 p-0.5">
        {COLOR_TOKENS.map((token) => (
          <Tip key={token} label={COLOR_NAMES[token]} side="top">
            <button
              type="button" aria-pressed={value === token} aria-label={COLOR_NAMES[token]}
              onClick={() => onPick(token)}
              className={cn(SWATCH, value === token && SWATCH_ON)}
              style={{ background: `var(--c-${token}-solid)` }}
            />
          </Tip>
        ))}
      </div>
      <label className="mt-2 flex cursor-pointer items-center gap-2 border-t border-border px-0.5 pt-2.5 pb-0.5">
        <span
          className={cn(
            'relative size-6 shrink-0 overflow-hidden rounded-full border border-black/10 focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-popover dark:border-white/15',
            custom && SWATCH_ON,
          )}
          style={{ background: custom ?? RAINBOW }}
        >
          <input
            ref={input} type="color" aria-label="Custom colour" value={pickerSeed(value)}
            onChange={(e) => { live.begin(); onPick(e.target.value as Color); }}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
        </span>
        <span className="text-xs text-foreground/80">Custom</span>
        {custom && <span className="ml-auto font-mono text-[11px] uppercase text-muted-foreground">{custom}</span>}
      </label>
    </div>
  );
}

function KindPanel({ components }: { components: ComponentEl[] }) {
  const [query, setQuery] = useState('');
  const live = useLiveEdit();
  const subId = useId();
  const kind = common(components, 'kind');
  const sub = common(components, 'sub') ?? '';
  const targets = idsOf(components);

  const needle = query.trim().toLowerCase();
  const matches = (item: CatalogItem) =>
    !needle || `${item.label} ${item.category} ${item.keywords ?? ''}`.toLowerCase().includes(needle);
  const firstMatch = CATALOG.find(matches);

  const setKind = (item: CatalogItem) =>
    store().updateElements(targets, (el) => {
      if (el.type !== 'component') return {};
      // A label that still reads as the old kind's default follows the kind; anything the user typed is kept.
      const customised = el.text.trim() !== '' && el.text !== CATALOG_BY_ID[el.kind]?.label;
      return { kind: item.id, text: customised ? el.text : item.label, color: item.color, icon: undefined };
    });

  return (
    <div className="w-60">
      <div className="relative">
        <Search size={14} strokeWidth={1.75} className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query} placeholder="Search components" aria-label="Search components"
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            keepLocal(e);
            if (e.key === 'Enter' && needle && firstMatch) setKind(firstMatch);
          }}
          className="pl-7"
        />
      </div>

      <div className="-mx-1 mt-1 max-h-60 overflow-y-auto overscroll-contain px-1">
        {CATEGORIES.map((category) => {
          const items = CATALOG.filter((item) => item.category === category && matches(item));
          if (!items.length) return null;
          return (
            <div key={category} role="group" aria-label={category}>
              <div className="px-2 pt-2 pb-1 text-[11px] font-medium text-muted-foreground">{category}</div>
              {items.map((item) => {
                const on = item.id === kind;
                return (
                  <button
                    key={item.id} type="button" aria-pressed={on} onClick={() => setKind(item)}
                    className={cn(
                      'flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[13px] outline-none transition-colors hover:bg-accent focus-visible:bg-accent',
                      on && 'bg-primary/10 text-primary hover:bg-primary/15 focus-visible:bg-primary/15',
                    )}
                  >
                    <item.icon {...ICON} className="shrink-0" style={{ color: strokeOf(item.color) }} />
                    <span className="flex-1 truncate">{item.label}</span>
                    {on && <Check size={14} strokeWidth={2} className="shrink-0" />}
                  </button>
                );
              })}
            </div>
          );
        })}
        {!firstMatch && <p className="px-2 py-6 text-center text-xs text-muted-foreground">No matching components</p>}
      </div>

      <div className="mt-2 border-t border-border pt-2">
        <label htmlFor={subId} className="mb-1 block px-0.5 text-[11px] font-medium text-muted-foreground">Sublabel</label>
        <Input
          id={subId} value={sub} placeholder="e.g. PostgreSQL" autoComplete="off" spellCheck={false}
          onChange={(e) => {
            live.begin();
            store().updateElements(targets, { sub: e.target.value === '' ? undefined : e.target.value });
          }}
          onBlur={live.end}
          onKeyDown={(e) => {
            keepLocal(e);
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
        />
      </div>
    </div>
  );
}

const LOGO_LIMIT = 60;

/** Pick a brand logo for the selected components. */
function LogoPanel({ components }: { components: ComponentEl[] }) {
  const [query, setQuery] = useState('');
  const brands = useBrands();
  const current = common(components, 'icon');
  const targets = idsOf(components);
  const needle = query.trim().toLowerCase();

  const list = useMemo(() => {
    if (!brands) return [];
    const seen = new Set<string>();
    return Object.entries(brands)
      .filter(([, b]) => {
        const key = b.name.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return !needle || key.includes(needle);
      })
      .sort(([, a], [, b]) => {
        const as = a.name.toLowerCase().startsWith(needle), bs = b.name.toLowerCase().startsWith(needle);
        return as === bs ? a.name.localeCompare(b.name) : as ? -1 : 1;
      });
  }, [brands, needle]);
  const shown = list.slice(0, LOGO_LIMIT);

  const setLogo = (id: string | undefined) =>
    store().updateElements(targets, (el) => (el.type === 'component' ? { icon: id } : {}));

  return (
    <div className="w-64">
      <div className="relative">
        <Search size={14} strokeWidth={1.75} className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query} placeholder="Search logos, e.g. Postgres" aria-label="Search logos"
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            keepLocal(e);
            if (e.key === 'Enter' && shown[0]) setLogo(shown[0][0]);
          }}
          className="pl-7"
        />
      </div>
      <div className="-mx-1 mt-2 max-h-64 overflow-y-auto overscroll-contain px-1">
        {!brands && <p className="px-2 py-6 text-center text-xs text-muted-foreground">Loading logos…</p>}
        {brands && !list.length && <p className="px-2 py-6 text-center text-xs text-muted-foreground">No matching logos</p>}
        <div className="grid grid-cols-5 gap-1">
          {shown.map(([id, b]) => (
            <button
              key={id} type="button" title={b.name} aria-label={b.name} aria-pressed={current === id}
              onClick={() => setLogo(id)}
              className={cn(
                'grid aspect-square place-items-center rounded-md outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50',
                current === id && 'bg-primary/10 ring-1 ring-primary/50',
              )}
            >
              <span className="grid size-8 place-items-center rounded-md" style={logoTile(b.glyph)}>
                <BrandLogo glyph={b.glyph} size={logoSize(b.glyph, 30)} />
              </span>
            </button>
          ))}
        </div>
        {list.length > shown.length && (
          <p className="px-1 pt-2 text-[11px] text-muted-foreground">{list.length - shown.length} more — type to narrow down</p>
        )}
      </div>
      <div className="mt-2 flex items-center justify-between border-t border-border pt-2">
        <span className="px-0.5 text-[11px] text-muted-foreground">Trademarks of their owners</span>
        <Button
          type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs"
          disabled={!components.some((c) => c.icon)} onClick={() => setLogo(undefined)}
        >
          Remove
        </Button>
      </div>
    </div>
  );
}

/** The bar button shows the selection's logo when they share one. */
function LogoTrigger({ id }: { id: string | undefined }) {
  const brand = useBrand(id);
  if (!brand) return <Sticker {...ICON} />;
  return (
    <span className="grid size-[18px] place-items-center rounded" style={logoTile(brand.glyph)}>
      <BrandLogo glyph={brand.glyph} size={logoSize(brand.glyph, 19)} />
    </span>
  );
}

function MoreMenu({ allLocked, opacity }: { allLocked: boolean; opacity: number | undefined }) {
  const [open, setOpen] = useState(false);
  // After a mouse pick, leave focus on the canvas instead of handing it back to the trigger (which would
  // pop its tooltip open again). Keyboard users still get focus returned to the trigger.
  const viaPointer = useRef(false);

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <Tooltip disableHoverableContent>
        <DropdownMenuTrigger asChild>
          <TooltipTrigger asChild>
            <Button
              type="button" variant="ghost" size="icon" aria-label="More actions"
              className={cn(BAR_BTN, open && BAR_BTN_OPEN)}
            >
              <Ellipsis {...ICON} />
            </Button>
          </TooltipTrigger>
        </DropdownMenuTrigger>
        {!open && <TooltipContent side="bottom" sideOffset={8} className="pointer-events-none">More actions</TooltipContent>}
      </Tooltip>
      <DropdownMenuContent
        align="end" sideOffset={10} className="w-52"
        onKeyDown={keepKeys}
        onEscapeKeyDown={keepEscape}
        onPointerDownCapture={() => { viaPointer.current = true; }}
        onKeyDownCapture={() => { viaPointer.current = false; }}
        onInteractOutside={() => { viaPointer.current = false; }}
        onCloseAutoFocus={(e) => {
          if (!viaPointer.current) return;
          viaPointer.current = false;
          e.preventDefault();
        }}
      >
        <DropdownMenuItem onSelect={() => store().reorder('front')}>
          <BringToFront {...ICON} />Bring to front
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => store().reorder('forward')}>
          <ArrowUp {...ICON} />Bring forward
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => store().reorder('backward')}>
          <ArrowDown {...ICON} />Send backward
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => store().reorder('back')}>
          <SendToBack {...ICON} />Send to back
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => store().toggleLock()}>
          {allLocked ? <LockOpen {...ICON} /> : <Lock {...ICON} />}
          {allLocked ? 'Unlock' : 'Lock'}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => store().duplicateSelection()}>
          <CopyPlus {...ICON} />Duplicate
          <DropdownMenuShortcut>{kbd('D')}</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <Blend {...ICON} />Opacity
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="min-w-32" onKeyDown={keepKeys} onEscapeKeyDown={keepEscape}>
            <DropdownMenuRadioGroup
              value={opacity === undefined ? '' : String(opacity)}
              onValueChange={(pct) => store().updateElements(store().selection, { opacity: Number(pct) / 100 })}
            >
              {OPACITIES.map((pct) => (
                <DropdownMenuRadioItem key={pct} value={String(pct)} className="tabular-nums">{pct}%</DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={() => store().deleteSelection()}>
          <Trash2 {...ICON} />Delete
          <DropdownMenuShortcut>{DELETE_KEY}</DropdownMenuShortcut>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/* ---------------------------------- bar ---------------------------------- */

export function StyleBar() {
  const board = useBoard();
  const selection = useStore((s) => s.selection);
  const editingId = useStore((s) => s.editingId);
  const playing = useStore((s) => s.playback !== null);

  const els = useMemo(
    () => selection.map((id) => board.elements[id]).filter((el): el is El => Boolean(el)),
    [selection, board.elements],
  );

  if (!els.length || editingId || playing) return null;

  const colourable = els.filter((el): el is Exclude<El, ImageEl> => el.type !== 'image');
  const fillable = pick(els, 'shape', 'component');
  const widthable = pick(els, 'shape', 'connector', 'draw');
  const dashable = pick(els, 'shape', 'connector');
  const shapes = pick(els, 'shape');
  const textual = pick(els, 'shape', 'sticky', 'text');
  const connectors = pick(els, 'connector');
  const components = pick(els, 'component');

  const hasNode = els.some((el) => el.type !== 'connector');
  const grouped = els.some((el) => el.groupIds?.length);
  const allLocked = els.every((el) => el.locked);
  const opacities = els.map((el) => Math.round((el.opacity ?? 1) * 100));
  const opacity = opacities.every((o) => o === opacities[0]) ? opacities[0] : undefined;

  /** One call = one undo entry, applied only to the elements that support the property. */
  const set = (targets: El[], patch: ElPatch) => store().updateElements(idsOf(targets), patch);

  const color = common(colourable, 'color');
  const shape = common(shapes, 'shape');
  const startHead = common(connectors, 'startHead');
  const endHead = common(connectors, 'endHead');
  const kind = common(components, 'kind');
  const KindIcon = (kind && CATALOG_BY_ID[kind]?.icon) || Component;

  const sections: [key: string, node: ReactNode][] = [];

  if (colourable.length || fillable.length || widthable.length || textual.length) {
    sections.push(['style', (
      <>
        {colourable.length > 0 && (
          <BarPopover
            label="Colour"
            trigger={
              <span
                aria-hidden="true" className="size-4 rounded-full border border-black/10 dark:border-white/20"
                style={{ background: color ? fillOf(color, 'solid') : RAINBOW }}
              />
            }
          >
            <ColorPanel value={color} onPick={(next) => set(colourable, { color: next })} />
          </BarPopover>
        )}
        {fillable.length > 0 && (
          <Segmented
            inBar label="Fill" value={common(fillable, 'fill')} options={FILL_OPTS}
            onChange={(fill) => set(fillable, { fill })}
          />
        )}
        {widthable.length > 0 && (
          <BarPopover label="Stroke" trigger={strokeGlyph}>
            <Caption>Width</Caption>
            <Segmented
              label="Stroke width" value={common(widthable, 'strokeWidth')} options={WIDTH_OPTS}
              onChange={(strokeWidth) => set(widthable, { strokeWidth })}
            />
            {dashable.length > 0 && (
              <>
                <Caption className="pt-2">Style</Caption>
                <Segmented
                  label="Stroke style" value={common(dashable, 'strokeStyle')} options={DASH_OPTS}
                  onChange={(strokeStyle) => set(dashable, { strokeStyle })}
                />
              </>
            )}
          </BarPopover>
        )}
        {shapes.length > 0 && (
          <BarPopover label="Shape" trigger={<Glyph>{SHAPE_PATHS[shape ?? 'rect']}</Glyph>}>
            <Segmented
              label="Shape" value={shape} options={SHAPE_OPTS} className="grid grid-cols-4"
              onChange={(next) => set(shapes, { shape: next })}
            />
          </BarPopover>
        )}
        {textual.length > 0 && (
          <BarPopover label="Text size" trigger={<ALargeSmall {...ICON} />}>
            <Segmented
              label="Text size" value={common(textual, 'fontSize')} options={SIZE_OPTS}
              onChange={(fontSize) => set(textual, { fontSize })}
            />
          </BarPopover>
        )}
      </>
    )]);
  }

  if (connectors.length) {
    sections.push(['connector', (
      <>
        <Segmented
          inBar label="Routing" value={common(connectors, 'routing')} options={ROUTING_OPTS}
          onChange={(routing) => set(connectors, { routing })}
        />
        <BarPopover label="Start head" trigger={<Glyph flip>{HEAD_PATHS[startHead ?? 'none']}</Glyph>}>
          <Segmented
            label="Start head" value={startHead} options={START_HEAD_OPTS}
            onChange={(head) => set(connectors, { startHead: head })}
          />
        </BarPopover>
        <BarPopover label="End head" trigger={<Glyph>{HEAD_PATHS[endHead ?? 'none']}</Glyph>}>
          <Segmented
            label="End head" value={endHead} options={END_HEAD_OPTS}
            onChange={(head) => set(connectors, { endHead: head })}
          />
        </BarPopover>
        <IconButton
          label="Reverse direction"
          onClick={() =>
            store().updateElements(idsOf(connectors), (el) =>
              el.type === 'connector'
                ? { from: el.to, to: el.from, startHead: el.endHead, endHead: el.startHead }
                : {})
          }
        >
          <ArrowLeftRight {...ICON} />
        </IconButton>
        {els.length === 1 && (
          <IconButton label="Edit label" onClick={() => store().setEditing(connectors[0].id)}>
            <Type {...ICON} />
          </IconButton>
        )}
      </>
    )]);
  }

  if (components.length) {
    sections.push(['component', (
      <>
        <BarPopover autoFocus label="Component" trigger={<KindIcon {...ICON} />}>
          <KindPanel components={components} />
        </BarPopover>
        <BarPopover autoFocus label="Logo" trigger={<LogoTrigger id={common(components, 'icon')} />}>
          <LogoPanel components={components} />
        </BarPopover>
        <Segmented
          inBar label="Layout" value={common(components, 'variant')} options={VARIANT_OPTS}
          onChange={(variant) =>
            store().updateElements(idsOf(components), (el) => {
              if (el.type !== 'component' || el.variant === variant) return {};
              // icon-only is a small square; leaving it restores a card's size (height then grows to fit)
              if (variant === 'icon') return { variant, w: ICON_SIZE, h: ICON_SIZE };
              if (el.variant === 'icon') return { variant, w: 168, h: 64 };
              return { variant };
            })}
        />
      </>
    )]);
  }

  if (els.length >= 2) {
    sections.push(['arrange', (
      <>
        <BarPopover label="Align" trigger={<AlignStartVertical {...ICON} />}>
          <div className="flex items-center gap-0.5">
            {ALIGN_OPTS.map(({ mode, label, icon: Icon }, i) => (
              <Fragment key={mode}>
                {i === 3 && <Divider />}
                <PanelButton label={label} onClick={() => store().align(mode)}>
                  <Icon {...ICON} />
                </PanelButton>
              </Fragment>
            ))}
            {els.length >= 3 && (
              <>
                <Divider />
                <PanelButton label="Distribute horizontally" onClick={() => store().distribute('h')}>
                  <AlignHorizontalDistributeCenter {...ICON} />
                </PanelButton>
                <PanelButton label="Distribute vertically" onClick={() => store().distribute('v')}>
                  <AlignVerticalDistributeCenter {...ICON} />
                </PanelButton>
              </>
            )}
          </div>
        </BarPopover>
        <IconButton label={`Group (${kbd('G')})`} onClick={() => store().group()}>
          <Group {...ICON} />
        </IconButton>
        {grouped && (
          <IconButton label={`Ungroup (${kbd('G', true)})`} onClick={() => store().ungroup()}>
            <Ungroup {...ICON} />
          </IconButton>
        )}
      </>
    )]);
  }

  if (hasNode) {
    sections.push(['walkthrough', (
      <Tip label="Create a step-by-step walkthrough from the selection">
        <Button
          type="button" variant="ghost" size="sm" onClick={createWalkthrough}
          className="h-8 shrink-0 gap-1.5 rounded-md bg-primary/10 px-2.5 text-xs font-medium text-primary hover:bg-primary/15 hover:text-primary"
        >
          <Play size={14} strokeWidth={2} className="size-3.5 fill-current" />
          Walkthrough
        </Button>
      </Tip>
    )]);
  }

  sections.push(['more', (
    <>
      <MoreMenu allLocked={allLocked} opacity={opacity} />
      <IconButton
        label={`Delete (${DELETE_KEY})`} onClick={() => store().deleteSelection()}
        className="hover:bg-destructive/10 hover:text-destructive"
      >
        <Trash2 {...ICON} />
      </IconButton>
    </>
  )]);

  return (
    <div
      role="toolbar" aria-label="Selection style"
      // Clicking the bar must not take keyboard focus from the canvas. Popovers are portalled, so they are not
      // DOM children of the bar and their inputs still take focus normally.
      onMouseDown={(e) => { if (e.currentTarget.contains(e.target as Node)) e.preventDefault(); }}
      // A focused control must get its own activation keys; the canvas shortcuts would otherwise take Enter
      // (edit text) and Space (pan), or nudge the selection while the "more" menu is being opened.
      onKeyDown={(e) => {
        const opensMenu = e.key === 'ArrowDown' && (e.target as HTMLElement).getAttribute('aria-haspopup') === 'menu';
        if (e.key === 'Enter' || e.key === ' ' || opensMenu) e.stopPropagation();
      }}
      className="fr-surface fixed inset-x-0 top-16 z-30 mx-auto flex h-10 w-fit items-center gap-0.5 overflow-x-auto overflow-y-hidden px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      style={{ maxWidth: 'calc(100vw - 24px)' }}
    >
      {sections.map(([key, node], i) => (
        <Fragment key={key}>
          {i > 0 && <Divider />}
          {node}
        </Fragment>
      ))}
    </div>
  );
}
