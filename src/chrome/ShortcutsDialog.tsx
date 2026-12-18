import * as React from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn, isMac, modKey } from '@/lib/utils';
import { useStore } from '@/store';

const M = modKey;
const SHIFT = isMac ? '⇧' : 'Shift';
const ALT = isMac ? '⌥' : 'Alt';

/** One row: a label and one or more alternative key combos (each combo is the keys pressed together). */
interface Row { label: string; combos: string[][] }
interface Group { title: string; hint?: string; mono?: boolean; rows: Row[] }

const r = (label: string, ...combos: string[][]): Row => ({ label, combos });

const GROUPS: Group[] = [
  {
    title: 'Tools',
    rows: [
      r('Select', ['V']),
      r('Hand', ['H']),
      r('Text', ['T']),
      r('Sticky note', ['N']),
      r('Rectangle', ['R']),
      r('Ellipse', ['O']),
      r('Diamond', ['D']),
      r('Pen', ['P']),
      r('Arrow', ['A']),
      r('Line', ['L']),
      r('Image', ['I']),
      r('Frame', ['F']),
    ],
  },
  {
    title: 'Edit',
    rows: [
      r('Undo', [M, 'Z']),
      r('Redo', [SHIFT, M, 'Z']),
      r('Copy', [M, 'C']),
      r('Cut', [M, 'X']),
      r('Paste', [M, 'V']),
      r('Duplicate', [M, 'D']),
      r('Delete', ['Delete'], ['Backspace']),
      r('Select all', [M, 'A']),
      r('Group', [M, 'G']),
      r('Ungroup', [SHIFT, M, 'G']),
      r('Bring forward', [']']),
      r('Send backward', ['[']),
      r('Bring to front', [SHIFT, ']']),
      r('Send to back', [SHIFT, '[']),
      r('Nudge', ['←', '↑', '↓', '→']),
      r('Nudge by 10px', [SHIFT, 'Arrow']),
      r('Edit text', ['Enter']),
      r('Finish editing / deselect', ['Esc']),
      r('Lock / unlock', [SHIFT, M, 'L']),
    ],
  },
  {
    title: 'Canvas',
    rows: [
      r('Pan', ['Space', 'Drag'], ['Scroll']),
      r('Zoom', [M, 'Scroll'], ['Pinch']),
      r('Zoom in', [M, '=']),
      r('Zoom out', [M, '-']),
      r('Zoom to 100%', [M, '0']),
      r('Zoom to fit', [SHIFT, '1']),
      r('Toggle grid', ['G']),
      r('Duplicate while dragging', [ALT, 'Drag']),
      r('Constrain while dragging', [SHIFT, 'Drag']),
      r('Write on the canvas', ['Double-click']),
    ],
  },
  {
    title: 'Panels',
    rows: [
      r('Component library', ['C']),
      r('Walkthrough panel', ['W']),
      r('Present', [M, 'Enter']),
      r('Keyboard shortcuts', ['?']),
    ],
  },
  {
    title: 'Walkthrough playback',
    rows: [
      r('Previous / next step', ['←'], ['→']),
      r('Play / pause', ['Space']),
      r('Exit', ['Esc']),
    ],
  },
  {
    title: 'Writing',
    hint: 'Markdown shortcuts — type them in any text block.',
    mono: true,
    rows: [
      r('Headings', ['#'], ['##'], ['###']),
      r('Bullet list', ['-']),
      r('Numbered list', ['1.']),
      r('Checklist', ['[ ]']),
      r('Code block', ['```']),
      r('Quote', ['>']),
      r('Bold', ['**bold**']),
      r('Italic', ['*italic*']),
      r('Inline code', ['`code`']),
    ],
  },
];

function Kbd({ children, mono }: { children: React.ReactNode; mono?: boolean }) {
  return (
    <kbd
      className={cn(
        'inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] border border-border bg-muted px-1 text-[11px] leading-none font-medium whitespace-pre text-foreground/80',
        mono ? 'font-mono' : 'font-sans',
      )}
    >
      {children}
    </kbd>
  );
}

function Keys({ row, mono }: { row: Row; mono?: boolean }) {
  return (
    <span className="flex shrink-0 items-center gap-1.5">
      {row.combos.map((combo, i) => (
        <React.Fragment key={i}>
          {i > 0 && <span className="text-[11px] text-muted-foreground">/</span>}
          <span className="flex items-center gap-0.5">
            {combo.map((k, j) => (
              <Kbd key={j} mono={mono}>{k}</Kbd>
            ))}
          </span>
        </React.Fragment>
      ))}
    </span>
  );
}

export function ShortcutsDialog() {
  const open = useStore((s) => s.dialog === 'shortcuts');
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) useStore.getState().setDialog(null); }}>
      <DialogContent
        className="grid-rows-[auto_minmax(0,1fr)] gap-0 p-0 sm:max-w-[760px]"
        // focus the dialog itself rather than the close button, so opening with "?" doesn't flash a focus ring
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.target as HTMLElement | null)?.focus?.();
        }}
      >
        <DialogHeader className="border-b border-border px-5 pt-4 pb-3.5">
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>Everything on the canvas can be driven from the keyboard.</DialogDescription>
        </DialogHeader>
        {/* the scroller and the multi-column box must be separate: a height-constrained column box overflows sideways */}
        <div className="min-h-0 overflow-y-auto px-5 pt-4 pb-1">
          <div className="columns-1 gap-x-10 sm:columns-2">
            {GROUPS.map((g) => (
              <section key={g.title} className="mb-5 break-inside-avoid">
                <h3 className="mb-1 text-[11px] font-semibold tracking-[0.06em] text-muted-foreground uppercase">{g.title}</h3>
                {g.hint && <p className="mb-1 text-xs text-muted-foreground">{g.hint}</p>}
                <ul>
                  {g.rows.map((row) => (
                    <li key={row.label} className="flex min-h-7 items-center justify-between gap-4 text-[13px]">
                      <span className="min-w-0 truncate text-foreground">{row.label}</span>
                      <Keys row={row} mono={g.mono} />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
