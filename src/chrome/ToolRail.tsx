import * as React from 'react';
import {
  Circle, Diamond, Frame, Hand, Image as ImageIcon, MousePointer2, MoveUpRight, Pencil, Slash, Square, StickyNote, Type,
  type LucideIcon,
} from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { useStore } from '@/store';
import type { Tool } from '@/types';
import { pickImages } from '@/canvas/images';

const TOOLS: { id: Tool; label: string; key: string; icon: LucideIcon; sepAfter?: boolean }[] = [
  { id: 'select', label: 'Select', key: 'V', icon: MousePointer2 },
  { id: 'hand', label: 'Hand', key: 'H', icon: Hand, sepAfter: true },
  { id: 'text', label: 'Text', key: 'T', icon: Type },
  { id: 'sticky', label: 'Sticky note', key: 'N', icon: StickyNote },
  { id: 'rect', label: 'Rectangle', key: 'R', icon: Square },
  { id: 'ellipse', label: 'Ellipse', key: 'O', icon: Circle },
  { id: 'diamond', label: 'Diamond', key: 'D', icon: Diamond },
  { id: 'draw', label: 'Pen', key: 'P', icon: Pencil },
  { id: 'arrow', label: 'Arrow', key: 'A', icon: MoveUpRight },
  { id: 'line', label: 'Line', key: 'L', icon: Slash, sepAfter: true },
  { id: 'image', label: 'Image', key: 'I', icon: ImageIcon },
  { id: 'frame', label: 'Frame', key: 'F', icon: Frame },
];

function choose(id: Tool) {
  if (id !== 'image') {
    useStore.getState().setTool(id);
    return;
  }
  // The image tool opens a file picker and inserts what was chosen.
  try {
    const r: unknown = pickImages();
    if (r instanceof Promise) r.catch(() => {});
  } catch {
    /* ignore */
  }
}

export function ToolRail() {
  const tool = useStore((s) => s.tool);
  return (
    <div
      role="toolbar"
      aria-label="Tools"
      aria-orientation="vertical"
      className={cn(
        'fr-surface fixed top-1/2 left-3 z-30 flex max-h-[calc(100dvh-136px)] -translate-y-1/2 flex-col gap-0.5 overflow-y-auto p-1',
        '[scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
        // very short viewports: two columns so every tool stays visible
        '[@media(max-height:539px)]:grid [@media(max-height:539px)]:grid-cols-2',
      )}
    >
      {TOOLS.map(({ id, label, key, icon: Icon, sepAfter }) => {
        const active = tool === id;
        return (
          <React.Fragment key={id}>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label={`${label} (${key})`}
                  aria-pressed={active}
                  // keep keyboard focus on the canvas so Space-to-pan never re-triggers a tool button
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => choose(id)}
                  className={cn(
                    'inline-flex size-8 shrink-0 items-center justify-center rounded-md transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                    '[@media(min-height:540px)_and_(max-height:619px)]:size-7',
                    active
                      ? 'bg-primary/10 text-primary'
                      : 'text-foreground/80 hover:bg-accent hover:text-foreground',
                  )}
                >
                  <Icon size={16} strokeWidth={1.75} />
                </button>
              </TooltipTrigger>
              <TooltipContent side="right">
                {label}
                <kbd>{key}</kbd>
              </TooltipContent>
            </Tooltip>
            {sepAfter && (
              <Separator className="mx-auto my-0.5 w-5 [@media(max-height:539px)]:col-span-2 [@media(max-height:539px)]:w-full" />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}
