import { useCallback, useRef, type MouseEvent, type ReactNode, type RefObject } from 'react';
import {
  ArrowDown, ArrowUp, BringToFront, ClipboardPaste, Copy, CopyPlus, FileCode, FileImage, Group, LayoutTemplate,
  Lock, LockOpen, Maximize, Play, Scissors, SendToBack, Shapes, SquareDashedMousePointer, Trash2, Ungroup, ZoomIn,
  type LucideIcon,
} from 'lucide-react';
import { copySelection, cutSelection, pasteFromClipboard } from '@/canvas/clipboard';
import {
  ContextMenu, ContextMenuCheckboxItem, ContextMenuContent, ContextMenuItem, ContextMenuSeparator,
  ContextMenuShortcut, ContextMenuTrigger,
} from '@/components/ui/context-menu';
import { exportPNG, exportSVG } from '@/export/exporters';
import { isMac, modKey } from '@/lib/utils';
import { generateSteps } from '@/replay/generate';
import { getBoard, useBoard, useStore } from '@/store';
import type { Pt } from '@/types';

const store = () => useStore.getState();

const kbd = (key: string, shift = false) =>
  isMac ? `${shift ? '⇧' : ''}${modKey}${key}` : `${modKey}+${shift ? 'Shift+' : ''}${key}`;
const DELETE_KEY = isMac ? '⌫' : 'Del';

/** Clipboard and export helpers are async and can reject (permissions, rendering); never leave that unhandled. */
async function attempt(what: string, action: () => unknown) {
  try {
    await action();
  } catch (err) {
    console.error(`FlowReplay: ${what} failed`, err);
  }
}

function createWalkthrough() {
  const s = store();
  const steps = generateSteps(s.selection, getBoard());
  s.addFlow(undefined, steps);
  s.setPanel('replay');
}

function Item({ icon: Icon, shortcut, destructive, onSelect, children }: {
  icon: LucideIcon; shortcut?: string; destructive?: boolean; onSelect: () => void; children: ReactNode;
}) {
  return (
    <ContextMenuItem onSelect={onSelect} variant={destructive ? 'destructive' : 'default'} className="whitespace-nowrap">
      <Icon size={16} strokeWidth={1.75} />
      <span className="flex-1">{children}</span>
      {shortcut && <ContextMenuShortcut>{shortcut}</ContextMenuShortcut>}
    </ContextMenuItem>
  );
}

/** Rendered only while the menu is open, so the canvas underneath is not re-rendered on every board change. */
function MenuItems({ at }: { at: RefObject<Pt | undefined> }) {
  const selection = useStore((s) => s.selection);
  const board = useBoard();
  const grid = useStore((s) => s.prefs.grid);
  const snap = useStore((s) => s.prefs.snap);

  const els = selection.map((id) => board.elements[id]).filter(Boolean);
  const paste = () => attempt('Paste', () => pasteFromClipboard(at.current));

  if (!els.length) {
    return (
      <>
        <Item icon={ClipboardPaste} shortcut={kbd('V')} onSelect={paste}>Paste</Item>
        <Item icon={SquareDashedMousePointer} shortcut={kbd('A')} onSelect={() => store().selectAll()}>Select all</Item>
        <ContextMenuSeparator />
        <ContextMenuCheckboxItem checked={grid} onCheckedChange={() => store().toggleGrid()}>
          Show grid
        </ContextMenuCheckboxItem>
        <ContextMenuCheckboxItem checked={snap} onCheckedChange={() => store().toggleSnap()}>
          Snap to grid
        </ContextMenuCheckboxItem>
        <ContextMenuSeparator />
        <Item icon={Maximize} onSelect={() => store().fitToScreen(true)}>Zoom to fit</Item>
        <Item icon={ZoomIn} onSelect={() => store().zoomTo(1)}>Zoom to 100%</Item>
        <ContextMenuSeparator />
        <Item icon={Shapes} onSelect={() => store().setPanel('library')}>Component library</Item>
        <Item icon={LayoutTemplate} onSelect={() => store().setDialog('templates')}>Templates…</Item>
      </>
    );
  }

  const grouped = els.some((el) => el.groupIds?.length);
  const allLocked = els.every((el) => el.locked);
  const hasNode = els.some((el) => el.type !== 'connector');

  return (
    <>
      <Item icon={Scissors} shortcut={kbd('X')} onSelect={() => attempt('Cut', cutSelection)}>Cut</Item>
      <Item icon={Copy} shortcut={kbd('C')} onSelect={() => attempt('Copy', copySelection)}>Copy</Item>
      <Item icon={ClipboardPaste} shortcut={kbd('V')} onSelect={paste}>Paste</Item>
      <Item icon={CopyPlus} shortcut={kbd('D')} onSelect={() => store().duplicateSelection()}>Duplicate</Item>
      <ContextMenuSeparator />
      <Item icon={BringToFront} onSelect={() => store().reorder('front')}>Bring to front</Item>
      <Item icon={ArrowUp} onSelect={() => store().reorder('forward')}>Bring forward</Item>
      <Item icon={ArrowDown} onSelect={() => store().reorder('backward')}>Send backward</Item>
      <Item icon={SendToBack} onSelect={() => store().reorder('back')}>Send to back</Item>
      <ContextMenuSeparator />
      {els.length >= 2 && (
        <Item icon={Group} shortcut={kbd('G')} onSelect={() => store().group()}>Group</Item>
      )}
      {grouped && (
        <Item icon={Ungroup} shortcut={kbd('G', true)} onSelect={() => store().ungroup()}>Ungroup</Item>
      )}
      <Item icon={allLocked ? LockOpen : Lock} onSelect={() => store().toggleLock()}>{allLocked ? 'Unlock' : 'Lock'}</Item>
      <ContextMenuSeparator />
      {hasNode && (
        <Item icon={Play} onSelect={createWalkthrough}>Create walkthrough from selection</Item>
      )}
      <Item icon={FileImage} onSelect={() => attempt('PNG export', () => exportPNG({ scope: 'selection' }))}>
        Export selection as PNG
      </Item>
      <Item icon={FileCode} onSelect={() => attempt('SVG export', () => exportSVG({ scope: 'selection' }))}>
        Export selection as SVG
      </Item>
      <ContextMenuSeparator />
      <Item icon={Trash2} shortcut={DELETE_KEY} destructive onSelect={() => store().deleteSelection()}>Delete</Item>
    </>
  );
}

/**
 * Right-click menu for the canvas. `children` must be a single element that forwards its props and ref to
 * the canvas DOM node (the trigger is merged into it with `asChild`).
 */
export function CanvasMenu({ children }: { children: ReactNode }) {
  const playing = useStore((s) => s.playback !== null);
  /** World position of the last right-click, so "Paste" lands under the cursor. */
  const at = useRef<Pt | undefined>(undefined);

  const remember = useCallback((e: MouseEvent) => {
    const s = store();
    at.current = s.screenToWorld({ x: e.clientX, y: e.clientY });
    // The menu is disabled during a walkthrough; keep the browser's own menu off the canvas as well.
    if (s.playback) e.preventDefault();
  }, []);

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild disabled={playing} onContextMenu={remember}>
        {children}
      </ContextMenuTrigger>
      <ContextMenuContent
        className="w-auto min-w-56"
        // Keys pressed in the open menu belong to the menu: without this the canvas shortcuts would also nudge
        // the selection on arrow keys, and clear it on the Escape that closes the menu.
        onKeyDown={(e) => e.stopPropagation()}
        onEscapeKeyDown={(e) => e.stopPropagation()}
      >
        <MenuItems at={at} />
      </ContextMenuContent>
    </ContextMenu>
  );
}
