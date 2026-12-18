import { useEffect, useLayoutEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import {
  ArrowDown, ArrowUp, Check, ChevronsUpDown, Copy, Crosshair, Ellipsis, FileDown, GripVertical, ListPlus,
  LoaderCircle, Play, Plus, Replace, Route, Sparkles, Trash2, X,
} from 'lucide-react';
import type { FlowStep } from '@/types';
import { useBoard, useStore } from '@/store';
import { boundsOf } from '@/lib/geometry';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { generateSteps } from './generate';
import { exportWalkthroughHTML } from './exportHtml';

const ICON = { size: 16, strokeWidth: 1.75 } as const;
const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-ring/40';

function Tip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}

/**
 * Typing in a field is one undo entry: the gesture opens on focus (and is re-opened on every change in
 * case something else closed it) and closes on blur or unmount.
 */
function useTypingGesture() {
  const open = useRef(false);
  const end = () => {
    if (!open.current) return;
    open.current = false;
    useStore.getState().endGesture();
  };
  useEffect(() => end, []);
  return {
    begin: () => {
      open.current = true;
      useStore.getState().beginGesture();
    },
    end,
  };
}

export function ReplayPanel() {
  const open = useStore((s) => s.panel === 'replay' && !s.playback);
  if (!open) return null;
  return (
    <TooltipProvider delayDuration={350}>
      <PanelBody />
    </TooltipProvider>
  );
}

function PanelBody() {
  const board = useBoard();
  const selection = useStore((s) => s.selection);
  const activeFlowId = useStore((s) => s.activeFlowId);
  const flow = board.flows.find((f) => f.id === activeFlowId) ?? board.flows[0] ?? null;
  const flowId = flow?.id ?? null;

  const [renaming, setRenaming] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const confirmAt = useRef(0);
  const [focusStepId, setFocusStepId] = useState<string | null>(null);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dropAt, setDropAt] = useState<number | null>(null);
  const dragRef = useRef<number | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  // Keep the store's active flow in step with what is shown (the first flow is the fallback).
  useEffect(() => {
    if (flowId && flowId !== activeFlowId) useStore.getState().setActiveFlow(flowId);
  }, [flowId, activeFlowId]);

  useEffect(() => {
    setRenaming(false);
    setConfirmDelete(false);
    dragRef.current = null;
    setDragFrom(null);
    setDropAt(null);
  }, [flowId]);

  useEffect(() => {
    if (!confirmDelete) return;
    const t = window.setTimeout(() => setConfirmDelete(false), 3200);
    return () => window.clearTimeout(t);
  }, [confirmDelete]);

  useEffect(() => {
    if (!exportError) return;
    const t = window.setTimeout(() => setExportError(false), 4500);
    return () => window.clearTimeout(t);
  }, [exportError]);

  const hasElements = board.order.length > 0;
  const hasSelection = selection.length > 0;
  const stepCount = flow?.steps.length ?? 0;

  const createGenerated = () => {
    useStore.getState().addFlow(undefined, generateSteps(selection, board));
  };

  const addStepNow = () => {
    if (!flow) return;
    const id = useStore.getState().addStep(flow.id, { targets: hasSelection ? [...selection] : [] });
    setFocusStepId(id);
  };

  /** Append generated steps, or replace every step, as a single undo entry. */
  const applyGenerated = (replace: boolean) => {
    if (!flow) return;
    const s = useStore.getState();
    const steps = generateSteps(replace ? [] : selection, board);
    s.beginGesture();
    if (replace) for (const old of flow.steps) s.deleteStep(flow.id, old.id);
    for (const step of steps) s.addStep(flow.id, step);
    s.endGesture();
  };

  const doExport = async () => {
    if (!flow || exporting) return;
    setExporting(true);
    setExportError(false);
    try {
      await exportWalkthroughHTML(flow.id);
    } catch (err) {
      console.error('[replay] export failed', err);
      setExportError(true);
    } finally {
      setExporting(false);
    }
  };

  // ---- drag-and-drop reordering ----
  const insertionIndex = (clientY: number): number => {
    const cards = listRef.current?.querySelectorAll<HTMLElement>('[data-step-card]');
    if (!cards) return 0;
    for (let i = 0; i < cards.length; i++) {
      const r = cards[i].getBoundingClientRect();
      if (clientY < r.top + r.height / 2) return i;
    }
    return cards.length;
  };
  const endDrag = () => {
    dragRef.current = null;
    setDragFrom(null);
    setDropAt(null);
  };
  const onListDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (dragRef.current === null) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDropAt(insertionIndex(e.clientY));
  };
  const onListDrop = (e: DragEvent<HTMLDivElement>) => {
    const from = dragRef.current;
    if (from === null || !flow) return;
    e.preventDefault();
    const at = insertionIndex(e.clientY);
    const to = at > from ? at - 1 : at;
    endDrag();
    if (to !== from) useStore.getState().moveStep(flow.id, from, to);
  };
  // A drop exactly where the step already sits is a no-op, so no line is shown for it.
  const lineAt = dragFrom !== null && dropAt !== null && dropAt !== dragFrom && dropAt !== dragFrom + 1 ? dropAt : null;

  return (
    <aside
      aria-label="Walkthrough"
      className="fr-surface fixed bottom-3 left-3 right-3 top-[50vh] z-30 flex flex-col overflow-hidden text-foreground sm:left-auto sm:top-16 sm:w-[340px]"
    >
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-border pl-3 pr-1.5">
        <Route {...ICON} className="text-muted-foreground" />
        <h2 className="text-[13px] font-semibold tracking-[-0.005em]">Walkthrough</h2>
        <div className="flex-1" />
        <Tip label="Close">
          <Button variant="ghost" size="icon" className="size-7" aria-label="Close walkthrough panel" onClick={() => useStore.getState().setPanel(null)}>
            <X {...ICON} />
          </Button>
        </Tip>
      </div>

      {flow && (
        <div className="flex shrink-0 items-center gap-1 border-b border-border px-1.5 py-1.5">
          {renaming ? (
            <RenameInput
              initial={flow.name}
              onDone={(name) => {
                setRenaming(false);
                const next = name?.trim();
                if (next && next !== flow.name) useStore.getState().renameFlow(flow.id, next);
              }}
            />
          ) : (
            <button
              type="button"
              title="Rename walkthrough"
              onClick={() => setRenaming(true)}
              className={cn('h-7 min-w-0 flex-1 truncate rounded-md px-1.5 text-left text-[13px] font-medium transition-colors hover:bg-accent', FOCUS)}
            >
              {flow.name || 'Untitled walkthrough'}
            </button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="size-7 shrink-0" aria-label="Switch walkthrough" title="Switch walkthrough">
                <ChevronsUpDown {...ICON} />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              {board.flows.map((f) => (
                <DropdownMenuItem key={f.id} className="gap-2 text-[13px]" onSelect={() => useStore.getState().setActiveFlow(f.id)}>
                  <Check {...ICON} className={f.id === flow.id ? 'opacity-100' : 'opacity-0'} />
                  <span className="min-w-0 flex-1 truncate">{f.name || 'Untitled walkthrough'}</span>
                  <span className="text-[11px] tabular-nums text-muted-foreground">
                    {f.steps.length} {f.steps.length === 1 ? 'step' : 'steps'}
                  </span>
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem className="gap-2 text-[13px]" onSelect={() => useStore.getState().addFlow()}>
                <Plus {...ICON} />
                New walkthrough
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            variant={confirmDelete ? 'destructive' : 'ghost'}
            size={confirmDelete ? 'sm' : 'icon'}
            className={cn('shrink-0', confirmDelete ? 'h-7 px-2 text-[12px]' : 'size-7')}
            aria-label={confirmDelete ? 'Confirm delete walkthrough' : 'Delete walkthrough'}
            title={confirmDelete ? undefined : 'Delete walkthrough'}
            onBlur={() => setConfirmDelete(false)}
            onClick={() => {
              if (!confirmDelete) {
                confirmAt.current = Date.now();
                setConfirmDelete(true);
              } else if (Date.now() - confirmAt.current > 350) {
                // the short guard keeps a double-click from confirming by accident
                setConfirmDelete(false);
                useStore.getState().deleteFlow(flow.id);
              }
            }}
          >
            {confirmDelete ? 'Confirm delete' : <Trash2 {...ICON} />}
          </Button>
        </div>
      )}

      {!flow ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 overflow-y-auto px-6 py-6 text-center">
          <div className="grid size-10 place-items-center rounded-xl border border-border bg-muted/60 text-muted-foreground">
            <Route size={18} strokeWidth={1.75} />
          </div>
          <div className="space-y-1">
            <p className="text-[13px] font-medium">Turn any diagram into a step-by-step explanation.</p>
            <p className="text-[12px] leading-relaxed text-muted-foreground">
              {hasElements
                ? 'Each step highlights the elements it talks about and moves the camera there, so anyone can replay how it works.'
                : 'Add a few elements to the canvas, connect them, and generate a walkthrough from the result.'}
            </p>
          </div>
          <div className="mt-1 flex w-full flex-col gap-1.5">
            <Button size="sm" className="h-8 gap-1.5 text-[13px]" disabled={!hasElements} onClick={createGenerated}>
              <Sparkles {...ICON} />
              {hasSelection ? 'Generate from selection' : 'Generate from whole board'}
            </Button>
            <Button variant="outline" size="sm" className="h-8 text-[13px]" onClick={() => useStore.getState().addFlow()}>
              Start empty
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain" onDragOver={onListDragOver} onDrop={onListDrop}>
            {stepCount === 0 ? (
              <p className="px-6 py-10 text-center text-[12px] leading-relaxed text-muted-foreground">
                No steps yet. Select elements on the canvas and add a step, or generate the steps from your diagram.
              </p>
            ) : (
              <div className="flex flex-col gap-2 p-2">
                {flow.steps.map((step, i) => (
                  <StepCard
                    key={step.id}
                    flowId={flow.id}
                    step={step}
                    index={i}
                    count={stepCount}
                    hasSelection={hasSelection}
                    dragging={dragFrom === i}
                    lineBefore={lineAt === i}
                    lineAfter={lineAt === stepCount && i === stepCount - 1}
                    autoFocus={focusStepId === step.id}
                    onAutoFocused={() => setFocusStepId(null)}
                    onDragStart={() => {
                      dragRef.current = i;
                      // defer the visual change: mutating the dragged node inside dragstart cancels the drag in Chrome
                      requestAnimationFrame(() => {
                        if (dragRef.current === i) setDragFrom(i);
                      });
                    }}
                    onDragEnd={endDrag}
                  />
                ))}
              </div>
            )}
          </div>

          {exportError && (
            <p role="status" className="shrink-0 border-t border-border px-3 py-1.5 text-[12px] text-destructive">
              Couldn’t export this walkthrough. Please try again.
            </p>
          )}

          <div className="flex shrink-0 items-center gap-1.5 border-t border-border p-2">
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1 border-primary/40 px-2.5 text-[13px] text-primary hover:bg-primary/10 hover:text-primary"
              title={hasSelection ? `Add a step for the ${selection.length} selected element${selection.length === 1 ? '' : 's'}` : 'Add a step (select elements first to target them)'}
              onClick={addStepNow}
            >
              <Plus {...ICON} />
              Add step
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="h-8 px-2 text-[13px]">
                  Generate…
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" side="top" className="w-[17rem]">
                <DropdownMenuItem className="gap-2 text-[13px]" disabled={!hasSelection} onSelect={() => applyGenerated(false)}>
                  <ListPlus {...ICON} />
                  Append steps from selection
                </DropdownMenuItem>
                <DropdownMenuItem className="gap-2 text-[13px]" disabled={!hasElements} onSelect={() => applyGenerated(true)}>
                  <Replace {...ICON} />
                  Replace with steps from whole board
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <div className="flex-1" />
            <Tip label="Export HTML">
              <Button variant="ghost" size="icon" className="size-8" aria-label="Export HTML" disabled={stepCount === 0 || exporting} onClick={doExport}>
                {exporting ? <LoaderCircle {...ICON} className="animate-spin" /> : <FileDown {...ICON} />}
              </Button>
            </Tip>
            <Button size="sm" className="h-8 gap-1.5 px-3 text-[13px]" disabled={stepCount === 0} onClick={() => useStore.getState().startPlayback(flow.id, 0)}>
              <Play strokeWidth={1.75} fill="currentColor" className="size-3.5" />
              Play
            </Button>
          </div>
        </>
      )}
    </aside>
  );
}

function RenameInput({ initial, onDone }: { initial: string; onDone: (name: string | null) => void }) {
  const [value, setValue] = useState(initial);
  const ref = useRef<HTMLInputElement>(null);
  const finished = useRef(false);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  const finish = (commit: boolean) => {
    if (finished.current) return;
    finished.current = true;
    onDone(commit ? value : null);
  };
  return (
    <Input
      ref={ref}
      value={value}
      aria-label="Walkthrough name"
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => finish(true)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter') finish(true);
        else if (e.key === 'Escape') finish(false);
      }}
      className="h-7 min-w-0 flex-1 px-1.5 text-[13px] font-medium"
    />
  );
}

interface StepCardProps {
  flowId: string;
  step: FlowStep;
  index: number;
  count: number;
  hasSelection: boolean;
  dragging: boolean;
  lineBefore: boolean;
  lineAfter: boolean;
  autoFocus: boolean;
  onAutoFocused: () => void;
  onDragStart: () => void;
  onDragEnd: () => void;
}

function StepCard({
  flowId, step, index, count, hasSelection, dragging, lineBefore, lineAfter, autoFocus, onAutoFocused, onDragStart, onDragEnd,
}: StepCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const typing = useTypingGesture();

  // grow the body with its content
  useLayoutEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [step.body]);

  useEffect(() => {
    if (!autoFocus) return;
    cardRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    titleRef.current?.focus({ preventScroll: true });
    onAutoFocused();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoFocus]);

  const patch = (p: Partial<FlowStep>) => {
    typing.begin();
    useStore.getState().updateStep(flowId, step.id, p);
  };

  const showTargets = () => {
    const s = useStore.getState();
    s.select(step.targets, false);
    const b = s.doc.boards.find((x) => x.id === s.boardId) ?? s.doc.boards[0];
    const r = boundsOf(step.targets, b.elements);
    // 200px of breathing room, less on small viewports where that would leave nothing to look at
    if (r) s.fitBounds(r, { animate: true, padding: Math.min(200, Math.min(s.viewport.w, s.viewport.h) * 0.25), maxZoom: 1.2 });
  };

  const n = step.targets.length;

  return (
    <div
      ref={cardRef}
      data-step-card
      className={cn(
        'relative rounded-lg border border-border bg-background transition-[border-color,opacity] duration-150 focus-within:border-primary/50',
        dragging && 'opacity-40',
      )}
    >
      {lineBefore && <div className="pointer-events-none absolute inset-x-1 -top-[5px] h-0.5 rounded-full bg-primary" />}
      {lineAfter && <div className="pointer-events-none absolute inset-x-1 -bottom-[5px] h-0.5 rounded-full bg-primary" />}

      <div className="flex items-center gap-1 pl-1 pr-1 pt-1">
        <div
          draggable
          role="button"
          aria-label={`Drag to reorder step ${index + 1}`}
          title="Drag to reorder"
          onDragStart={(e) => {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', step.title || `Step ${index + 1}`);
            if (cardRef.current) e.dataTransfer.setDragImage(cardRef.current, 12, 16);
            onDragStart();
          }}
          onDragEnd={onDragEnd}
          className="grid h-7 w-4 shrink-0 cursor-grab place-items-center rounded text-muted-foreground/50 transition-colors hover:text-foreground active:cursor-grabbing"
        >
          <GripVertical size={14} strokeWidth={1.75} />
        </div>
        <span className="grid h-5 w-5 shrink-0 place-items-center rounded-[5px] bg-muted text-[11px] font-medium tabular-nums text-muted-foreground">
          {index + 1}
        </span>
        <input
          ref={titleRef}
          value={step.title}
          placeholder="Step title"
          aria-label={`Step ${index + 1} title`}
          onChange={(e) => patch({ title: e.target.value })}
          onFocus={typing.begin}
          onBlur={typing.end}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') {
              e.preventDefault();
              bodyRef.current?.focus();
            } else if (e.key === 'Escape') e.currentTarget.blur();
          }}
          className="ml-1 h-7 min-w-0 flex-1 bg-transparent text-[13px] font-medium text-foreground outline-none placeholder:font-normal placeholder:text-muted-foreground/70"
        />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="size-7 shrink-0 text-muted-foreground" aria-label={`Step ${index + 1} actions`}>
              <Ellipsis {...ICON} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuItem className="gap-2 text-[13px]" onSelect={() => useStore.getState().startPlayback(flowId, index)}>
              <Play {...ICON} />
              Play from here
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="gap-2 text-[13px]" disabled={index === 0} onSelect={() => useStore.getState().moveStep(flowId, index, index - 1)}>
              <ArrowUp {...ICON} />
              Move up
            </DropdownMenuItem>
            <DropdownMenuItem className="gap-2 text-[13px]" disabled={index >= count - 1} onSelect={() => useStore.getState().moveStep(flowId, index, index + 1)}>
              <ArrowDown {...ICON} />
              Move down
            </DropdownMenuItem>
            <DropdownMenuItem
              className="gap-2 text-[13px]"
              onSelect={() => useStore.getState().addStep(flowId, { title: step.title, body: step.body, targets: [...step.targets] }, index + 1)}
            >
              <Copy {...ICON} />
              Duplicate
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="gap-2 text-[13px] text-destructive focus:text-destructive"
              onSelect={() => useStore.getState().deleteStep(flowId, step.id)}
            >
              <Trash2 {...ICON} />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="pb-2 pl-[52px] pr-2.5">
        <textarea
          ref={bodyRef}
          rows={1}
          value={step.body}
          placeholder="Explain what happens here…"
          aria-label={`Step ${index + 1} explanation`}
          onChange={(e) => patch({ body: e.target.value })}
          onFocus={typing.begin}
          onBlur={typing.end}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Escape') e.currentTarget.blur();
          }}
          className="block w-full resize-none overflow-hidden bg-transparent text-[12.5px] leading-[1.5] text-foreground/85 outline-none placeholder:text-muted-foreground/70"
        />
        <div className="mt-1.5 flex items-center gap-1">
          <button
            type="button"
            disabled={n === 0}
            title={n ? 'Show these elements on the canvas' : 'This step has no elements yet'}
            onClick={showTargets}
            className={cn(
              'inline-flex h-6 items-center gap-1 rounded-md border border-border bg-muted/50 px-1.5 text-[12px] tabular-nums text-foreground/80 transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:text-muted-foreground',
              FOCUS,
            )}
          >
            <Crosshair size={13} strokeWidth={1.75} />
            {n === 0 ? 'No elements' : n === 1 ? '1 element' : `${n} elements`}
          </button>
          <button
            type="button"
            disabled={!hasSelection}
            title={hasSelection ? 'Highlight the current canvas selection in this step' : 'Select elements on the canvas first'}
            onClick={() => useStore.getState().updateStep(flowId, step.id, { targets: [...useStore.getState().selection] })}
            className={cn(
              'h-6 rounded-md px-1.5 text-[12px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-muted-foreground',
              FOCUS,
            )}
          >
            Use selection
          </button>
        </div>
      </div>
    </div>
  );
}
