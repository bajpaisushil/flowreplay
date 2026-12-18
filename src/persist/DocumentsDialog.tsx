import { useCallback, useEffect, useRef, useState } from 'react';
import { Copy, FileText, LayoutTemplate, Plus, Trash2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { pickAndImportProject } from '@/export/exporters';
import { cn } from '@/lib/utils';
import { useStore } from '@/store';
import { createAndOpenDoc, deleteDoc, duplicateDoc, flushSave, listDocs, openDoc, type DocMeta } from './documents';

const DAY = 86_400_000;

/** just now / 5 min ago / 3 h ago / yesterday / 12 Mar */
function relativeTime(ts: number, now = Date.now()): string {
  const diff = Math.max(0, now - ts);
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const then = new Date(ts);
  const today = new Date(now);
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(today) - startOf(then)) / DAY);
  const hours = Math.floor(minutes / 60);
  if (days === 0 || hours < 6) return `${hours} h ago`;
  if (days === 1) return 'yesterday';
  return then.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    ...(then.getFullYear() !== today.getFullYear() ? { year: 'numeric' as const } : {}),
  });
}

const errorText = (err: unknown) => (err instanceof Error && err.message ? err.message : 'Something went wrong.');

export function DocumentsDialog() {
  const open = useStore((s) => s.dialog === 'documents');
  const setDialog = useStore((s) => s.setDialog);
  const currentId = useStore((s) => s.doc.id);
  const currentTitle = useStore((s) => s.doc.title);

  const [docs, setDocs] = useState<DocMeta[] | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const confirmTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const requestSeq = useRef(0);
  const creating = useRef(false);

  const refresh = useCallback(async () => {
    const seq = ++requestSeq.current;
    await flushSave(); // so the open document's row (title, edited time) is current
    const list = await listDocs();
    if (seq === requestSeq.current) setDocs(list);
  }, []);

  const clearConfirm = useCallback(() => {
    clearTimeout(confirmTimer.current);
    confirmTimer.current = undefined;
    setConfirmId(null);
  }, []);

  useEffect(() => {
    if (open) {
      setError(null);
      void refresh();
    } else {
      clearConfirm();
    }
  }, [open, refresh, clearConfirm]);

  useEffect(() => () => clearTimeout(confirmTimer.current), []);

  const close = () => setDialog(null);

  const onNew = async () => {
    if (creating.current) return;
    creating.current = true;
    try {
      const before = useStore.getState().doc.id;
      await createAndOpenDoc();
      if (useStore.getState().doc.id !== before) close();
    } catch (err) {
      setError(errorText(err));
    } finally {
      creating.current = false;
    }
  };

  const onImport = async () => {
    const before = useStore.getState().doc.id;
    await pickAndImportProject(); // reports its own failures
    // Close once a document was actually imported; a cancelled picker leaves the dialog as it was.
    if (useStore.getState().doc.id !== before && useStore.getState().dialog === 'documents') close();
  };

  const onOpen = async (id: string) => {
    setError(null);
    try {
      if (await openDoc(id)) { close(); return; }
      setError('That document could not be opened.');
      await refresh();
    } catch (err) {
      setError(errorText(err));
    }
  };

  const onDuplicate = async (id: string) => {
    setError(null);
    try {
      await duplicateDoc(id);
    } catch (err) {
      setError(errorText(err));
    }
    await refresh();
  };

  const onDelete = async (id: string) => {
    if (confirmId !== id) {
      // first click only arms the button; it disarms itself after 3 seconds
      clearTimeout(confirmTimer.current);
      setConfirmId(id);
      confirmTimer.current = setTimeout(() => setConfirmId(null), 3000);
      return;
    }
    clearConfirm();
    setError(null);
    try {
      await deleteDoc(id);
    } catch (err) {
      setError(errorText(err));
    }
    await refresh();
  };

  const hasOthers = !!docs && docs.some((d) => d.id !== currentId);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // only clear the dialog if it is still ours (it may already have moved on to "templates")
        if (!next && useStore.getState().dialog === 'documents') setDialog(null);
      }}
    >
      <DialogContent className="gap-0 overflow-hidden p-0 text-[13px] sm:max-w-[560px]">
        <DialogHeader className="px-5 pt-5 pb-4">
          <DialogTitle>Documents</DialogTitle>
          <DialogDescription>Saved automatically in this browser.</DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2 px-5 pb-4">
          <Button onClick={onNew}>
            <Plus className="size-3.5" strokeWidth={2} />
            New document
          </Button>
          <Button variant="outline" onClick={() => setDialog('templates')}>
            <LayoutTemplate className="size-3.5" strokeWidth={1.75} />
            From template…
          </Button>
          <Button variant="outline" onClick={onImport}>
            <Upload className="size-3.5" strokeWidth={1.75} />
            Import JSON…
          </Button>
        </div>

        <div className="border-t border-border">
          <div className="flex items-center justify-between px-5 pt-3 pb-1.5">
            <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Recent</span>
            {error && <span role="alert" className="truncate pl-3 text-[12px] text-destructive">{error}</span>}
          </div>

          <div className="max-h-[60vh] overflow-y-auto px-2 pb-2">
            {docs === null && <p className="px-3 py-6 text-center text-[13px] text-muted-foreground">Loading…</p>}

            {docs?.map((d) => {
              const isCurrent = d.id === currentId;
              const title = (isCurrent ? currentTitle : d.title).trim() || 'Untitled';
              const arming = confirmId === d.id;
              return (
                <div
                  key={d.id}
                  className="group flex items-center gap-1 rounded-md pr-1.5 transition-colors hover:bg-accent focus-within:bg-accent"
                >
                  <button
                    type="button"
                    onClick={() => void onOpen(d.id)}
                    className="flex min-w-0 flex-1 items-center gap-3 rounded-md px-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                  >
                    <FileText className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-[13px] leading-5 font-medium text-foreground">{title}</span>
                        {isCurrent && (
                          <span className="shrink-0 rounded-full border border-border bg-background px-1.5 text-[10px] leading-4 font-medium text-muted-foreground">
                            Current
                          </span>
                        )}
                      </span>
                      <span className="block truncate text-[12px] leading-4 text-muted-foreground">
                        Edited {relativeTime(d.updatedAt)} · {d.boardCount} {d.boardCount === 1 ? 'board' : 'boards'}
                      </span>
                    </span>
                  </button>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        aria-label={`Duplicate ${title}`}
                        onClick={() => void onDuplicate(d.id)}
                        className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors outline-none hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
                      >
                        <Copy className="size-3.5" strokeWidth={1.75} />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent>Duplicate</TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        aria-label={arming ? `Confirm deleting ${title}` : `Delete ${title}`}
                        onClick={() => void onDelete(d.id)}
                        className={cn(
                          'inline-flex h-7 shrink-0 items-center justify-center rounded-md transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                          arming
                            ? 'bg-destructive px-2 text-[12px] font-medium text-white hover:bg-destructive/90'
                            : 'w-7 text-muted-foreground hover:bg-background hover:text-destructive',
                        )}
                      >
                        {arming ? 'Delete?' : <Trash2 className="size-3.5" strokeWidth={1.75} />}
                      </button>
                    </TooltipTrigger>
                    <TooltipContent>{arming ? 'Click again to delete permanently' : 'Delete'}</TooltipContent>
                  </Tooltip>
                </div>
              );
            })}

            {docs !== null && !hasOthers && (
              <p className="px-3 py-6 text-center text-[13px] leading-5 text-muted-foreground">
                No other documents yet. Start a new one, pick a template, or import a JSON project.
              </p>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
