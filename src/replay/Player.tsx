import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Check, Locate, LocateFixed, Maximize, Minimize, Pause, Play, RotateCcw, SkipBack, SkipForward, X } from 'lucide-react';
import type { FlowStep } from '@/types';
import { getBoard, useBoard, useStore } from '@/store';
import { boundsOf } from '@/lib/geometry';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

const ICON = { size: 16, strokeWidth: 1.75 } as const;
const SPEEDS = [0.5, 1, 1.5, 2];
/** Above this many steps the per-step segments become a single thin track. */
const MAX_SEGMENTS = 24;

/** Reading time of a step at 1× speed, in ms. */
const stepMs = (st: FlowStep) => 2600 + 38 * (st.title.length + st.body.length);

const PLAYER_CSS = `
@keyframes fr-replay-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
.fr-replay-card { animation: fr-replay-in 180ms cubic-bezier(0.2, 0.7, 0.2, 1) both; }
@media (prefers-reduced-motion: reduce) { .fr-replay-card { animation: none; } }
`;

/** Plain text with `backtick` spans rendered as inline code. */
function renderBody(text: string): ReactNode[] {
  return text.split(/(`[^`\n]+`)/g).map((part, i) =>
    part.length > 2 && part.startsWith('`') && part.endsWith('`') ? (
      <code key={i} className="rounded-[5px] border border-border bg-muted px-1 py-px font-mono text-[0.88em] text-foreground">
        {part.slice(1, -1)}
      </code>
    ) : (
      part
    ),
  );
}

function IconBtn({ label, active, className, children, ...props }: { label: string; active?: boolean } & ComponentProps<typeof Button>) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={label}
          className={cn('size-8 shrink-0 text-foreground/80', active && 'bg-accent text-primary hover:text-primary', className)}
          {...props}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top">{label}</TooltipContent>
    </Tooltip>
  );
}

export function Player() {
  const active = useStore((s) => s.playback !== null);
  if (!active) return null;
  return (
    <TooltipProvider delayDuration={400}>
      <PlayerBody />
    </TooltipProvider>
  );
}

function PlayerBody() {
  const playback = useStore((s) => s.playback);
  const viewport = useStore((s) => s.viewport);
  const board = useBoard();

  const flowId = playback?.flowId ?? null;
  const flow = flowId ? board.flows.find((f) => f.id === flowId) : undefined;
  const count = flow?.steps.length ?? 0;
  const index = Math.min(playback?.index ?? 0, Math.max(count - 1, 0));
  const step: FlowStep | undefined = flow?.steps[index];
  const stepId = step?.id ?? null;
  const playing = !!playback?.playing;
  const speed = playback?.speed ?? 1;
  const total = step ? stepMs(step) : 1;
  const segmented = count <= MAX_SEGMENTS;

  const [follow, setFollow] = useState(true);
  const canFullscreen =
    typeof document !== 'undefined' && !!document.fullscreenEnabled && typeof document.documentElement.requestFullscreen === 'function';
  const [isFullscreen, setIsFullscreen] = useState(() => typeof document !== 'undefined' && !!document.fullscreenElement);
  const enteredFullscreen = useRef(false);

  // Nothing left to play (flow removed or emptied, e.g. by undo): leave playback.
  useEffect(() => {
    if (!stepId) useStore.getState().stopPlayback();
  }, [stepId]);

  // ---- camera follows the current step ----
  useEffect(() => {
    if (!follow || !stepId || !flowId) return;
    const s = useStore.getState();
    const b = getBoard();
    const st = b.flows.find((f) => f.id === flowId)?.steps.find((x) => x.id === stepId);
    if (!st) return;
    const r = boundsOf(st.targets, b.elements);
    if (r) s.fitBounds(r, { animate: true, padding: Math.min(viewport.w, viewport.h) * 0.28, maxZoom: 1.25, duration: 520 });
    else s.fitToScreen(true);
  }, [follow, flowId, stepId, index, viewport.w, viewport.h]);

  // ---- auto-advance: one rAF clock, measured in 1×-speed milliseconds ----
  const elapsed = useRef(0);
  const fillRef = useRef<HTMLElement | null>(null);
  const setFill = useCallback((el: HTMLElement | null) => {
    fillRef.current = el;
  }, []);
  const live = useRef({ index, count, segmented });
  live.current = { index, count, segmented };

  const paint = useCallback((p: number) => {
    const el = fillRef.current;
    if (!el) return;
    const { index: i, count: c, segmented: seg } = live.current;
    el.style.transform = `scaleX(${seg ? p : c ? (i + p) / c : 0})`;
  }, []);

  useLayoutEffect(() => {
    elapsed.current = 0;
  }, [index, flowId]);

  // keep the fill in step with the clock across re-renders (the node is driven outside React)
  useLayoutEffect(() => {
    paint(Math.min(elapsed.current / total, 1));
  });

  useEffect(() => {
    if (!playing || !stepId) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      // clamp long gaps (background tab, debugger) so a step is never skipped unseen
      const dt = Math.min(Math.max(now - last, 0), 250);
      last = now;
      elapsed.current += dt * speed;
      const p = Math.min(elapsed.current / total, 1);
      paint(p);
      if (p >= 1) {
        const s = useStore.getState();
        if (index >= count - 1) s.setPlaying(false);
        else s.setPlaybackIndex(index + 1);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, stepId, flowId, index, count, speed, total, paint]);

  // ---- actions ----
  const go = (i: number) => useStore.getState().setPlaybackIndex(i);

  const togglePlay = () => {
    const s = useStore.getState();
    const p = s.playback;
    if (!p) return;
    if (p.playing) {
      s.setPlaying(false);
      return;
    }
    if (p.index >= live.current.count - 1) {
      // Play on the last step starts over
      elapsed.current = 0;
      paint(0);
      s.setPlaybackIndex(0);
    }
    s.setPlaying(true);
  };

  const restart = () => {
    elapsed.current = 0;
    paint(0);
    go(0);
  };

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else {
        await document.documentElement.requestFullscreen();
        enteredFullscreen.current = true;
      }
    } catch {
      /* denied or unsupported */
    }
  };

  // The camera is left where it is; the unmount cleanup below leaves the fullscreen we entered.
  const exit = () => useStore.getState().stopPlayback();

  useEffect(() => {
    const onChange = () => {
      const fs = !!document.fullscreenElement;
      setIsFullscreen(fs);
      if (!fs) enteredFullscreen.current = false;
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      if (enteredFullscreen.current && document.fullscreenElement) {
        enteredFullscreen.current = false;
        try {
          Promise.resolve(document.exitFullscreen()).catch(() => {});
        } catch {
          /* ignore */
        }
      }
    };
  }, []);

  // ---- keyboard (capture phase, so the canvas shortcuts never see the keys handled here) ----
  const api = useRef({ togglePlay, toggleFullscreen, exit });
  api.current = { togglePlay, toggleFullscreen, exit };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target instanceof Element ? e.target : null;
      if (t?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="menu"], [role="listbox"], [role="dialog"]')) return;
      const s = useStore.getState();
      const p = s.playback;
      if (!p) return;

      // A control focused with the keyboard keeps its own Enter/Space activation.
      if (e.key === 'Enter' || e.key === ' ') {
        let keyboardFocused = false;
        try {
          keyboardFocused = !!t?.matches('button:focus-visible, a:focus-visible, [role="button"]:focus-visible');
        } catch {
          /* :focus-visible unsupported */
        }
        if (keyboardFocused) {
          e.stopPropagation();
          return;
        }
      }

      switch (e.key) {
        case 'ArrowRight':
        case 'ArrowDown':
        case 'PageDown':
        case 'Enter':
          s.setPlaybackIndex(p.index + 1);
          break;
        case 'ArrowLeft':
        case 'ArrowUp':
        case 'PageUp':
          s.setPlaybackIndex(p.index - 1);
          break;
        case 'Home':
          s.setPlaybackIndex(0);
          break;
        case 'End':
          s.setPlaybackIndex(Number.MAX_SAFE_INTEGER);
          break;
        case ' ':
          if (!e.repeat) api.current.togglePlay();
          break;
        case 'Escape':
          if (!e.repeat) api.current.exit();
          break;
        case 'f':
        case 'F':
          if (!e.repeat) void api.current.toggleFullscreen();
          break;
        default:
          return;
      }
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  if (!flow || !step) return null;

  const atStart = index === 0;
  const atEnd = index >= count - 1;

  return (
    <>
      <style>{PLAYER_CSS}</style>

      {/* explanation */}
      <div className="pointer-events-none fixed inset-x-0 bottom-[92px] z-40 flex justify-center px-3" aria-live="polite">
        <div key={`${step.id}:${index}`} className="fr-replay-card fr-surface pointer-events-auto w-full max-w-[560px] px-5 py-4 text-foreground">
          <div className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
            <span className="shrink-0 font-medium tabular-nums">
              Step {index + 1} of {count}
            </span>
            <span aria-hidden>·</span>
            <span className="min-w-0 truncate">{flow.name || 'Walkthrough'}</span>
          </div>
          <h2 className="mt-1.5 text-[16px] font-semibold leading-snug tracking-[-0.01em]">{step.title || `Step ${index + 1}`}</h2>
          {step.body && (
            <p className="mt-1.5 max-h-[min(34vh,260px)] select-text overflow-y-auto whitespace-pre-wrap text-[14px] leading-[1.55] text-foreground/80 [overflow-wrap:anywhere]">
              {renderBody(step.body)}
            </p>
          )}
        </div>
      </div>

      {/* controls */}
      <div className="pointer-events-none fixed inset-x-0 bottom-5 z-40 flex justify-center px-3">
        <div
          role="toolbar"
          aria-label="Walkthrough playback"
          className="fr-surface pointer-events-auto flex h-12 w-full max-w-[720px] items-center gap-0.5 px-1.5 text-foreground"
        >
          <IconBtn label="Previous (←)" disabled={atStart} onClick={() => go(index - 1)}>
            <SkipBack {...ICON} />
          </IconBtn>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="icon"
                aria-label={playing ? 'Pause' : atEnd && count > 1 ? 'Play again from the start' : 'Play'}
                className="mx-0.5 size-9 shrink-0 rounded-full"
                onClick={togglePlay}
              >
                {playing ? (
                  <Pause size={16} strokeWidth={1.75} fill="currentColor" />
                ) : (
                  <Play size={16} strokeWidth={1.75} fill="currentColor" className="translate-x-px" />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top">{playing ? 'Pause (Space)' : 'Play (Space)'}</TooltipContent>
          </Tooltip>
          <IconBtn label="Next (→)" disabled={atEnd} onClick={() => go(index + 1)}>
            <SkipForward {...ICON} />
          </IconBtn>

          {segmented ? (
            <div role="group" aria-label="Steps" className="mx-2 flex h-8 min-w-[48px] flex-1 items-center gap-[3px]">
              {flow.steps.map((st, i) => (
                <button
                  key={st.id}
                  type="button"
                  aria-label={`Go to step ${i + 1}${st.title ? `: ${st.title}` : ''}`}
                  aria-current={i === index ? 'step' : undefined}
                  title={st.title ? `${i + 1}. ${st.title}` : `Step ${i + 1}`}
                  onClick={() => go(i)}
                  className="group/seg flex h-full min-w-[3px] flex-1 items-center rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  <span
                    className={cn(
                      'relative block w-full overflow-hidden rounded-full transition-[height,background-color] duration-200',
                      i === index ? 'h-1.5 bg-primary/25' : 'h-1 group-hover/seg:h-1.5',
                      i < index && 'bg-primary',
                      i > index && 'bg-foreground/[0.12] group-hover/seg:bg-foreground/25',
                    )}
                  >
                    {i === index && (
                      <span ref={setFill} className="absolute inset-0 origin-left rounded-full bg-primary" style={{ transform: 'scaleX(0)' }} />
                    )}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div
              role="slider"
              tabIndex={-1}
              aria-label="Step"
              aria-valuemin={1}
              aria-valuemax={count}
              aria-valuenow={index + 1}
              className="mx-2 flex h-8 min-w-[48px] flex-1 cursor-pointer items-center"
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                if (r.width > 0) go(Math.floor(((e.clientX - r.left) / r.width) * count));
              }}
            >
              <span className="relative block h-1 w-full overflow-hidden rounded-full bg-foreground/[0.12]">
                <span ref={setFill} className="absolute inset-0 origin-left bg-primary" style={{ transform: 'scaleX(0)' }} />
              </span>
            </div>
          )}

          <span className="mr-1 shrink-0 text-[12px] tabular-nums text-muted-foreground" aria-label={`Step ${index + 1} of ${count}`}>
            {index + 1} / {count}
          </span>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Playback speed: ${speed}×`}
                title="Playback speed"
                className="h-8 min-w-[38px] shrink-0 px-1.5 text-[12px] font-medium tabular-nums text-foreground/80"
              >
                {speed}×
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="center" className="min-w-[6rem]">
              {SPEEDS.map((v) => (
                <DropdownMenuItem key={v} className="gap-2 text-[13px] tabular-nums" onSelect={() => useStore.getState().setSpeed(v)}>
                  <Check {...ICON} className={v === speed ? 'opacity-100' : 'opacity-0'} />
                  {v}×
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <IconBtn
            label={follow ? 'Following each step (click to stop moving the camera)' : 'Follow each step with the camera'}
            active={follow}
            aria-pressed={follow}
            onClick={() => setFollow((v) => !v)}
          >
            {follow ? <LocateFixed {...ICON} /> : <Locate {...ICON} />}
          </IconBtn>
          {canFullscreen && (
            <IconBtn label={isFullscreen ? 'Exit fullscreen (F)' : 'Fullscreen (F)'} className="hidden sm:inline-flex" onClick={() => void toggleFullscreen()}>
              {isFullscreen ? <Minimize {...ICON} /> : <Maximize {...ICON} />}
            </IconBtn>
          )}
          <IconBtn label="Restart" className="hidden sm:inline-flex" onClick={restart}>
            <RotateCcw {...ICON} />
          </IconBtn>
          <span aria-hidden className="mx-1 h-5 w-px shrink-0 bg-border" />
          <IconBtn label="Exit (Esc)" onClick={exit}>
            <X {...ICON} />
          </IconBtn>
        </div>
      </div>
    </>
  );
}
