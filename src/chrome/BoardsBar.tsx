import * as React from 'react';
import { Copy, MoreHorizontal, PencilLine, Plus, Trash2 } from 'lucide-react';
import {
  ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuTrigger,
} from '@/components/ui/context-menu';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { useStore } from '@/store';

const st = () => useStore.getState();

type ItemC = React.ComponentType<{
  onSelect?: (e: Event) => void;
  disabled?: boolean;
  variant?: 'default' | 'destructive';
  children?: React.ReactNode;
}>;

function RenameInput({ initial, onDone }: { initial: string; onDone: (value: string | null) => void }) {
  const ref = React.useRef<HTMLInputElement>(null);
  const done = React.useRef(false);
  const [value, setValue] = React.useState(initial);

  React.useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);

  const finish = (commit: boolean) => {
    if (done.current) return;
    done.current = true;
    onDone(commit ? value : null);
  };

  return (
    <input
      ref={ref}
      value={value}
      aria-label="Board name"
      spellCheck={false}
      autoComplete="off"
      maxLength={60}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => finish(true)}
      onKeyDown={(e) => {
        e.stopPropagation(); // canvas shortcuts must not fire while typing
        if (e.key === 'Enter') finish(true);
        else if (e.key === 'Escape') finish(false);
      }}
      onPaste={(e) => e.stopPropagation()}
      onCopy={(e) => e.stopPropagation()}
      onCut={(e) => e.stopPropagation()}
      style={{ width: `${Math.min(28, Math.max(6, value.length + 2))}ch` }}
      className="mx-1 h-6 min-w-0 rounded-[5px] border border-ring bg-background px-1.5 text-[13px] text-foreground outline-none"
    />
  );
}

function BoardTab({ id, name, active, onlyOne }: { id: string; name: string; active: boolean; onlyOne: boolean }) {
  const [editing, setEditing] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (active) ref.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [active]);

  // Start renaming only once the menu has closed and released focus, or the input would blur straight away.
  const renameSoon = () => window.setTimeout(() => setEditing(true), 0);

  const items = (Item: ItemC, Sep: React.ComponentType) => (
    <>
      <Item onSelect={renameSoon}>
        <PencilLine strokeWidth={1.75} /> Rename
      </Item>
      <Item onSelect={() => st().duplicateBoard(id)}>
        <Copy strokeWidth={1.75} /> Duplicate
      </Item>
      <Sep />
      <Item variant="destructive" disabled={onlyOne} onSelect={() => st().deleteBoard(id)}>
        <Trash2 strokeWidth={1.75} /> Delete
      </Item>
    </>
  );

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild disabled={editing}>
        <div
          ref={ref}
          className={cn(
            'group flex h-8 shrink-0 items-center rounded-md text-[13px] transition-colors',
            active ? 'bg-accent font-medium text-foreground' : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
          )}
        >
          {editing ? (
            <RenameInput
              initial={name}
              onDone={(value) => {
                setEditing(false);
                const next = value?.trim();
                if (next && next !== name) st().renameBoard(id, next);
              }}
            />
          ) : (
            <button
              type="button"
              role="tab"
              aria-selected={active}
              title={name.length > 22 ? name : undefined}
              onClick={() => st().switchBoard(id)}
              onDoubleClick={() => setEditing(true)}
              className="h-8 max-w-40 truncate rounded-md pr-1 pl-2.5 outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              {name}
            </button>
          )}
          {!editing && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label={`Options for ${name}`}
                  className={cn(
                    'mr-1 inline-flex size-5 shrink-0 items-center justify-center rounded-[5px] text-muted-foreground transition-[opacity,background-color,color] outline-none hover:bg-foreground/10 hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring/50 aria-expanded:bg-foreground/10 aria-expanded:opacity-100',
                    !active && 'opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100',
                  )}
                >
                  <MoreHorizontal size={14} strokeWidth={1.75} />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start" className="min-w-40" onCloseAutoFocus={(e) => e.preventDefault()}>
                {items(DropdownMenuItem, DropdownMenuSeparator)}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent className="min-w-40" onCloseAutoFocus={(e) => e.preventDefault()}>
        {items(ContextMenuItem, ContextMenuSeparator)}
      </ContextMenuContent>
    </ContextMenu>
  );
}

export function BoardsBar() {
  // Subscribe to ids + names only, so dragging elements around doesn't re-render the tabs.
  const key = useStore((s) => JSON.stringify(s.doc.boards.map((b) => [b.id, b.name])));
  const boards = React.useMemo(() => JSON.parse(key) as [string, string][], [key]);
  const boardId = useStore((s) => s.boardId);

  return (
    <div className="fr-surface fixed bottom-3 left-3 z-30 flex max-w-[60vw] items-center gap-0.5 p-1">
      <div
        role="tablist"
        aria-label="Boards"
        onWheel={(e) => {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY;
        }}
        className="flex min-w-0 items-center gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {boards.map(([id, name]) => (
          <BoardTab key={id} id={id} name={name} active={id === boardId} onlyOne={boards.length <= 1} />
        ))}
      </div>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label="New board"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              // commit an in-progress rename first (mousedown is suppressed, so it hasn't blurred)
              if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
              st().addBoard();
            }}
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-foreground/80 transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <Plus size={16} strokeWidth={1.75} />
          </button>
        </TooltipTrigger>
        <TooltipContent side="top">New board</TooltipContent>
      </Tooltip>
    </div>
  );
}
