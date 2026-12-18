import { useEffect } from 'react';
import { LayoutTemplate, Shapes } from 'lucide-react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { currentBoard, useStore } from '@/store';
import { Canvas } from '@/canvas/Canvas';
import { CanvasMenu } from '@/chrome/CanvasMenu';
import { TopBar } from '@/chrome/TopBar';
import { ToolRail } from '@/chrome/ToolRail';
import { StyleBar } from '@/chrome/StyleBar';
import { BoardsBar } from '@/chrome/BoardsBar';
import { ShortcutsDialog } from '@/chrome/ShortcutsDialog';
import { LibraryPanel } from '@/library/LibraryPanel';
import { TemplateGallery } from '@/library/TemplateGallery';
import { ReplayPanel } from '@/replay/ReplayPanel';
import { Player } from '@/replay/Player';
import { DocumentsDialog } from '@/persist/DocumentsDialog';

/** Quiet starting points on an empty board. Disappears with the first element. */
function EmptyHint() {
  const empty = useStore((s) => currentBoard(s).order.length === 0);
  const tool = useStore((s) => s.tool);
  const panel = useStore((s) => s.panel);
  if (!empty || tool !== 'select' || panel) return null;
  const btn = 'pointer-events-auto inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-[13px] font-medium text-foreground transition-colors hover:bg-accent';
  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col items-center justify-center gap-4 px-6 text-center">
      <div>
        <p className="text-[15px] font-medium text-foreground">Double-click anywhere to start writing</p>
        <p className="mt-1 text-[13px] text-muted-foreground">
          Pick a tool on the left to draw, or press <kbd className="rounded border border-border bg-muted px-1 font-mono text-[11px]">C</kbd> for architecture components.
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <button className={btn} onClick={() => useStore.getState().setDialog('templates')}>
          <LayoutTemplate size={15} strokeWidth={1.75} /> Start from a template
        </button>
        <button className={btn} onClick={() => useStore.getState().setPanel('library')}>
          <Shapes size={15} strokeWidth={1.75} /> Component library
        </button>
      </div>
    </div>
  );
}

export default function App() {
  const theme = useStore((s) => s.prefs.theme);
  const playing = useStore((s) => !!s.playback);
  const title = useStore((s) => s.doc.title);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    document.title = title ? `${title} — FlowReplay` : 'FlowReplay';
  }, [title]);

  return (
    <TooltipProvider delayDuration={350} skipDelayDuration={200}>
      <CanvasMenu>
        <Canvas />
      </CanvasMenu>
      {!playing && (
        <>
          <EmptyHint />
          <TopBar />
          <ToolRail />
          <StyleBar />
          <BoardsBar />
          <LibraryPanel />
          <ReplayPanel />
        </>
      )}
      <Player />
      <DocumentsDialog />
      <TemplateGallery />
      <ShortcutsDialog />
    </TooltipProvider>
  );
}
