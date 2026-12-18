import * as React from 'react';
import {
  Check, ChevronDown, CodeXml, Download, FileJson, FilePlus2, FolderOpen, Image as ImageIcon, Keyboard,
  LayoutTemplate, ListVideo, Loader2, Maximize, Minus, Moon, Play, Plus, Redo2, Shapes, Spline, Sun, Undo2, Upload,
} from 'lucide-react';
import { Button, type ButtonProps } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Separator } from '@/components/ui/separator';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn, isMac, modKey } from '@/lib/utils';
import { currentBoard, useStore } from '@/store';
import { createAndOpenDoc } from '@/persist/documents';
import { exportPNG, exportProjectJSON, exportSVG, pickAndImportProject } from '@/export/exporters';
import { exportWalkthroughHTML } from '@/replay/exportHtml';

// ---- helpers ----

const SHIFT = isMac ? '⇧' : 'Shift';

/** combo('shift', 'mod', 'Z') → "⇧⌘Z" on macOS, "Ctrl+Shift+Z" elsewhere. */
function combo(...parts: string[]): string {
  if (isMac) return parts.map((p) => (p === 'mod' ? modKey : p === 'shift' ? SHIFT : p)).join('');
  const mods = [parts.includes('mod') ? modKey : '', parts.includes('shift') ? SHIFT : ''].filter(Boolean);
  const rest = parts.filter((p) => p !== 'mod' && p !== 'shift');
  const symbol = rest.length === 1 && /^[^\w]$/.test(rest[0]);
  return symbol ? `${mods.join('+')} ${rest[0]}` : [...mods, ...rest].join('+');
}

const KEYS = {
  undo: combo('mod', 'Z'),
  redo: combo('shift', 'mod', 'Z'),
  zoomIn: combo('mod', '+'),
  zoomOut: combo('mod', '−'),
  zoomReset: combo('mod', '0'),
  fit: combo('shift', '1'),
  present: combo('mod', '↵'),
};

const st = () => useStore.getState();

/** Run an action that may return a promise; failures (cancelled pickers, missing data) are ignored. */
function run(fn: () => unknown) {
  try {
    const r = fn();
    if (r instanceof Promise) r.catch(() => {});
  } catch {
    /* ignore */
  }
}

/** After a pointer-opened menu closes, don't hand focus back to its trigger, so Space/Enter keep going to the canvas. */
function useMenuFocus() {
  const viaPointer = React.useRef(false);
  return {
    trigger: {
      onPointerDown: () => { viaPointer.current = true; },
      onKeyDown: () => { viaPointer.current = false; },
    },
    content: {
      onCloseAutoFocus: (e: Event) => { if (viaPointer.current) e.preventDefault(); },
    },
  };
}

function Tip({ label, shortcut, children }: { label: string; shortcut?: string; children: React.ReactElement }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="bottom">
        {label}
        {shortcut && <kbd>{shortcut}</kbd>}
      </TooltipContent>
    </Tooltip>
  );
}

const ghostIcon = 'text-foreground/80 hover:text-foreground aria-expanded:bg-accent aria-expanded:text-foreground';

function IconBtn({
  label, shortcut, active, className, children, ...props
}: ButtonProps & { label: string; shortcut?: string; active?: boolean }) {
  return (
    <Tip label={label} shortcut={shortcut}>
      <Button
        variant="ghost"
        size="icon"
        aria-label={label}
        aria-pressed={active}
        // keep keyboard focus on the canvas when clicking chrome
        onMouseDown={(e) => e.preventDefault()}
        className={cn(ghostIcon, active && 'bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary', className)}
        {...props}
      >
        {children}
      </Button>
    </Tip>
  );
}

function Mark() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true" className="size-5!">
      <rect width="20" height="20" rx="6" fill="var(--primary)" />
      <path d="M7.4 6.6c3.6 0 1.6 6.8 5.2 6.8" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="6" cy="6.6" r="1.7" fill="#fff" />
      <circle cx="14" cy="13.4" r="1.7" fill="#fff" />
    </svg>
  );
}

// ---- left island ----

function AppMenu() {
  const focus = useMenuFocus();
  return (
    <DropdownMenu>
      <Tip label="Main menu">
        <DropdownMenuTrigger asChild {...focus.trigger}>
          <Button
            variant="ghost"
            aria-label="Main menu"
            className="h-8 w-8 gap-0.5 px-0 aria-expanded:bg-accent md:w-auto md:pr-1 md:pl-1.5"
          >
            <Mark />
            <ChevronDown className="hidden size-3.5! text-muted-foreground md:block" strokeWidth={1.75} />
          </Button>
        </DropdownMenuTrigger>
      </Tip>
      <DropdownMenuContent align="start" className="min-w-56" {...focus.content}>
        <DropdownMenuItem onSelect={() => run(() => createAndOpenDoc())}>
          <FilePlus2 strokeWidth={1.75} /> New document
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => st().setDialog('documents')}>
          <FolderOpen strokeWidth={1.75} /> Open…
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => st().setDialog('templates')}>
          <LayoutTemplate strokeWidth={1.75} /> Templates…
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => run(() => pickAndImportProject())}>
          <Upload strokeWidth={1.75} /> Import project (JSON)…
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => run(() => exportProjectJSON())}>
          <Download strokeWidth={1.75} /> Export project (JSON)
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => st().setDialog('shortcuts')}>
          <Keyboard strokeWidth={1.75} /> Keyboard shortcuts
          <DropdownMenuShortcut>?</DropdownMenuShortcut>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function TitleInput() {
  const title = useStore((s) => s.doc.title);
  return (
    <div className="hidden max-w-[260px] min-w-0 shrink items-center min-[460px]:inline-grid">
      {/* invisible mirror sizes the grid cell to the text; the input fills it */}
      <span
        aria-hidden="true"
        className="invisible col-start-1 row-start-1 h-7 overflow-hidden px-[7px] text-[13px] leading-7 font-medium whitespace-pre"
      >
        {title || 'Untitled'}
      </span>
      <input
        value={title}
        size={1}
        placeholder="Untitled"
        aria-label="Document title"
        spellCheck={false}
        autoComplete="off"
        onChange={(e) => st().setTitle(e.target.value)}
        onBlur={(e) => {
          const t = e.target.value.trim();
          if (t !== e.target.value) st().setTitle(t);
        }}
        onKeyDown={(e) => {
          e.stopPropagation(); // canvas shortcuts must not fire while typing
          if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
        }}
        onPaste={(e) => e.stopPropagation()}
        onCopy={(e) => e.stopPropagation()}
        onCut={(e) => e.stopPropagation()}
        className="col-start-1 row-start-1 h-7 w-full min-w-0 truncate rounded-md bg-transparent px-1.5 text-[13px] font-medium text-foreground transition-colors outline-none placeholder:text-muted-foreground hover:bg-accent/70 focus:bg-accent/70"
      />
    </div>
  );
}

function SaveIndicator() {
  const saveState = useStore((s) => s.saveState);
  const saving = saveState !== 'saved';
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex h-8 shrink-0 items-center gap-1.5 pr-2 pl-1 text-xs text-muted-foreground select-none max-[347px]:hidden"
    >
      {saving ? (
        <Loader2 className="size-3.5 animate-spin" strokeWidth={1.75} />
      ) : (
        <Check className="size-3.5" strokeWidth={2} />
      )}
      <span className="sr-only md:not-sr-only">{saving ? 'Saving…' : 'Saved'}</span>
    </div>
  );
}

// ---- right island ----

const sep = 'mx-1 hidden h-5 min-[500px]:block';

function History() {
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);
  return (
    <>
      <IconBtn label="Undo" shortcut={KEYS.undo} disabled={!canUndo} onClick={() => st().undo()}>
        <Undo2 strokeWidth={1.75} />
      </IconBtn>
      <IconBtn label="Redo" shortcut={KEYS.redo} disabled={!canRedo} onClick={() => st().redo()}>
        <Redo2 strokeWidth={1.75} />
      </IconBtn>
    </>
  );
}

function Zoom() {
  const pct = useStore((s) => Math.round(s.camera.z * 100));
  const grid = useStore((s) => s.prefs.grid);
  const snap = useStore((s) => s.prefs.snap);
  const focus = useMenuFocus();
  const zoomIn = () => st().zoomBy(1.2);
  const zoomOut = () => st().zoomBy(1 / 1.2);
  return (
    <>
      <IconBtn label="Zoom out" shortcut={KEYS.zoomOut} onClick={zoomOut} className="hidden min-[580px]:inline-flex">
        <Minus strokeWidth={1.75} />
      </IconBtn>
      <DropdownMenu>
        <Tip label="Zoom and view options">
          <DropdownMenuTrigger asChild {...focus.trigger}>
            <Button
              variant="ghost"
              aria-label={`Zoom ${pct}%. Zoom and view options`}
              className={cn(ghostIcon, 'hidden h-8 min-w-[52px] px-1.5 text-xs font-medium tabular-nums sm:inline-flex')}
            >
              {pct}%
            </Button>
          </DropdownMenuTrigger>
        </Tip>
        <DropdownMenuContent align="center" className="min-w-52" {...focus.content}>
          <DropdownMenuItem onSelect={(e) => { e.preventDefault(); zoomIn(); }}>
            Zoom in <DropdownMenuShortcut>{KEYS.zoomIn}</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={(e) => { e.preventDefault(); zoomOut(); }}>
            Zoom out <DropdownMenuShortcut>{KEYS.zoomOut}</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => st().zoomTo(1)}>
            Zoom to 100% <DropdownMenuShortcut>{KEYS.zoomReset}</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => st().fitToScreen(true)}>
            Zoom to fit <DropdownMenuShortcut>{KEYS.fit}</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuCheckboxItem checked={grid} onCheckedChange={() => st().toggleGrid()} onSelect={(e) => e.preventDefault()}>
            Show grid <DropdownMenuShortcut>G</DropdownMenuShortcut>
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem checked={snap} onCheckedChange={() => st().toggleSnap()} onSelect={(e) => e.preventDefault()}>
            Snap to grid
          </DropdownMenuCheckboxItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <IconBtn label="Zoom in" shortcut={KEYS.zoomIn} onClick={zoomIn} className="hidden min-[580px]:inline-flex">
        <Plus strokeWidth={1.75} />
      </IconBtn>
      <IconBtn
        label="Zoom to fit"
        shortcut={KEYS.fit}
        onClick={() => st().fitToScreen(true)}
        className="hidden min-[384px]:inline-flex"
      >
        <Maximize strokeWidth={1.75} />
      </IconBtn>
    </>
  );
}

function PanelToggles() {
  const panel = useStore((s) => s.panel);
  return (
    <>
      <IconBtn
        label="Component library"
        shortcut="C"
        active={panel === 'library'}
        onClick={() => st().setPanel(panel === 'library' ? null : 'library')}
      >
        <Shapes strokeWidth={1.75} />
      </IconBtn>
      <IconBtn
        label="Walkthrough"
        shortcut="W"
        active={panel === 'replay'}
        onClick={() => st().setPanel(panel === 'replay' ? null : 'replay')}
      >
        <ListVideo strokeWidth={1.75} />
      </IconBtn>
    </>
  );
}

function PresentMenu() {
  const flows = useStore((s) => currentBoard(s).flows);
  const playable = flows.filter((f) => f.steps.length > 0);
  const focus = useMenuFocus();
  return (
    <DropdownMenu>
      <Tip label="Present a walkthrough" shortcut={KEYS.present}>
        <DropdownMenuTrigger asChild {...focus.trigger}>
          <Button aria-label="Present" className="w-8 px-0 sm:ml-0.5 sm:w-auto sm:pr-3 sm:pl-2.5">
            <Play className="size-3.5! fill-current" strokeWidth={1.75} />
            <span className="hidden sm:inline">Present</span>
          </Button>
        </DropdownMenuTrigger>
      </Tip>
      <DropdownMenuContent align="end" className="max-w-72 min-w-56" {...focus.content}>
        {playable.length > 0 ? (
          <>
            <DropdownMenuLabel>Walkthroughs on this board</DropdownMenuLabel>
            {playable.map((f) => (
              <DropdownMenuItem key={f.id} onSelect={() => st().startPlayback(f.id)}>
                <Play strokeWidth={1.75} />
                <span className="min-w-0 truncate">{f.name.trim() || 'Untitled walkthrough'}</span>
                <DropdownMenuShortcut>
                  {f.steps.length} {f.steps.length === 1 ? 'step' : 'steps'}
                </DropdownMenuShortcut>
              </DropdownMenuItem>
            ))}
          </>
        ) : (
          <DropdownMenuItem onSelect={() => st().setPanel('replay')}>
            <ListVideo strokeWidth={1.75} /> Create a walkthrough…
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ExportMenu() {
  const hasSelection = useStore((s) => s.selection.length > 0);
  const htmlFlowId = useStore((s) => {
    const flow = currentBoard(s).flows.find((f) => f.id === s.activeFlowId);
    return flow && flow.steps.length > 0 ? flow.id : null;
  });
  const focus = useMenuFocus();
  return (
    <DropdownMenu>
      <Tip label="Export">
        <DropdownMenuTrigger asChild {...focus.trigger}>
          <Button variant="ghost" size="icon" aria-label="Export" className={ghostIcon}>
            <Download strokeWidth={1.75} />
          </Button>
        </DropdownMenuTrigger>
      </Tip>
      <DropdownMenuContent align="end" className="min-w-56" {...focus.content}>
        <DropdownMenuItem onSelect={() => run(() => exportPNG({ scope: 'board' }))}>
          <ImageIcon strokeWidth={1.75} /> PNG — whole board
        </DropdownMenuItem>
        <DropdownMenuItem disabled={!hasSelection} onSelect={() => run(() => exportPNG({ scope: 'selection' }))}>
          <ImageIcon strokeWidth={1.75} /> PNG — selection
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => run(() => exportSVG({ scope: 'board' }))}>
          <Spline strokeWidth={1.75} /> SVG — whole board
        </DropdownMenuItem>
        <DropdownMenuItem disabled={!hasSelection} onSelect={() => run(() => exportSVG({ scope: 'selection' }))}>
          <Spline strokeWidth={1.75} /> SVG — selection
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => run(() => exportProjectJSON())}>
          <FileJson strokeWidth={1.75} /> Project JSON
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={!htmlFlowId}
          onSelect={() => { if (htmlFlowId) run(() => exportWalkthroughHTML(htmlFlowId)); }}
        >
          <CodeXml strokeWidth={1.75} /> Walkthrough as HTML
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ThemeToggle() {
  const theme = useStore((s) => s.prefs.theme);
  const dark = theme === 'dark';
  return (
    <IconBtn label={dark ? 'Switch to light theme' : 'Switch to dark theme'} onClick={() => st().setTheme(dark ? 'light' : 'dark')}>
      {dark ? <Sun strokeWidth={1.75} /> : <Moon strokeWidth={1.75} />}
    </IconBtn>
  );
}

export function TopBar() {
  return (
    <div className="pointer-events-none fixed inset-x-3 top-3 z-30 flex items-start justify-between gap-2">
      <div className="fr-surface pointer-events-auto flex min-w-0 items-center gap-0.5 overflow-hidden p-1">
        <AppMenu />
        <TitleInput />
        <SaveIndicator />
      </div>

      <div className="fr-surface pointer-events-auto flex shrink-0 items-center gap-0.5 p-1">
        <History />
        <Separator orientation="vertical" className={sep} />
        <Zoom />
        <Separator orientation="vertical" className={sep} />
        <PanelToggles />
        <PresentMenu />
        <ExportMenu />
        <ThemeToggle />
      </div>
    </div>
  );
}
