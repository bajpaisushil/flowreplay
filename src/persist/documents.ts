import type { Camera, Doc } from '@/types';
import { useStore } from '@/store';
import { makeDoc } from '@/lib/factory';
import { uid } from '@/lib/utils';
import { db, type DocRow } from './db';

export interface DocMeta { id: string; title: string; updatedAt: number; createdAt: number; boardCount: number }

const LAST_KEY = 'flowreplay:last';
const CHANNEL = 'flowreplay';
const DEBOUNCE_MS = 500;
const RETRY_MS = 2000;
const tabId = uid('tab');

// ---- module state ----

/** True while this module swaps a document into the store itself (so the subscription ignores it). */
let suppress = false;
/** The open document has content changes that are not in the database yet. */
let dirty = false;
/** The write in flight, if any. Never more than one. */
let saving: Promise<void> | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let reloadTimer: ReturnType<typeof setTimeout> | undefined;
let channel: BroadcastChannel | null = null;
/** Identity of what was last written or loaded; lets a forced save skip when not even the camera moved. */
let lastSaved: { doc: Doc; boardId: string; camera: Camera } | null = null;
/** Ids deleted by this tab. They are never written again, even if an edit sneaks in before the next doc opens. */
const deleted = new Set<string>();
let booting: Promise<void> | null = null;

// ---- helpers ----

function warn(what: string, err: unknown) {
  console.warn(`[flowreplay] ${what}`, err);
}

function toRow(doc: Doc): DocRow {
  return { id: doc.id, title: doc.title, createdAt: doc.createdAt, updatedAt: doc.updatedAt, boardCount: doc.boards.length, doc };
}

/** Enough structure for `loadDoc` and the canvas not to crash on it. */
function usable(doc: unknown): doc is Doc {
  const d = doc as Doc | null | undefined;
  return !!d && typeof d.id === 'string' && Array.isArray(d.boards) && d.boards.length > 0
    && d.boards.every((b) => !!b && typeof b.id === 'string' && !!b.elements && Array.isArray(b.order) && Array.isArray(b.flows));
}

function hashDocId(): string | null {
  const m = /^#\/d\/([^/?#]+)/.exec(location.hash);
  if (!m) return null;
  try { return decodeURIComponent(m[1]); } catch { return null; }
}

function remember(id: string) {
  try { localStorage.setItem(LAST_KEY, id); } catch { /* storage blocked */ }
  try {
    const hash = '#/d/' + encodeURIComponent(id);
    if (location.hash !== hash) history.replaceState(history.state, '', hash);
  } catch { /* sandboxed history */ }
}

function clearTimer() {
  if (timer !== undefined) { clearTimeout(timer); timer = undefined; }
}

function schedule(ms: number) {
  clearTimer();
  timer = setTimeout(() => { timer = undefined; void runSave(false); }, ms);
}

function markDirty() {
  dirty = true;
  const st = useStore.getState();
  if (st.saveState !== 'dirty') st.setSaveState('dirty');
  schedule(DEBOUNCE_MS);
}

function announce(docId: string) {
  try { channel?.postMessage({ docId, tabId }); } catch { /* channel closed */ }
}

function markClean() {
  const st = useStore.getState();
  lastSaved = { doc: st.doc, boardId: st.boardId, camera: st.camera };
}

/** Swap a document into the store without it counting as an edit. */
function applyDoc(doc: Doc) {
  clearTimer();
  dirty = false;
  suppress = true;
  try { useStore.getState().loadDoc(doc); } finally { suppress = false; }
  markClean();
}

function activate(doc: Doc) {
  applyDoc(doc);
  remember(doc.id);
}

// ---- saving ----

async function doSave(): Promise<void> {
  const st = useStore.getState();
  const hadChanges = dirty;
  if (deleted.has(st.doc.id)) { dirty = false; return; }
  // Forced save with nothing new at all (same doc, same board, same camera): skip the write.
  if (!hadChanges && lastSaved && lastSaved.doc === st.doc && lastSaved.boardId === st.boardId && lastSaved.camera === st.camera) return;

  const snapshot = st.getDocForSave();
  const mark = { doc: st.doc, boardId: st.boardId, camera: st.camera };
  dirty = false;
  if (hadChanges) st.setSaveState('saving');
  try {
    await saveDoc(snapshot);
  } catch (err) {
    warn('save failed', err);
    if (hadChanges) dirty = true;
    if (dirty) {
      const now = useStore.getState();
      if (now.saveState !== 'dirty') now.setSaveState('dirty');
      schedule(RETRY_MS);
    }
    return;
  }
  announce(snapshot.id);
  const now = useStore.getState();
  if (now.doc.id !== snapshot.id) return; // another document was swapped in meanwhile; its state is its own
  lastSaved = mark;
  if (dirty) {
    // A change landed while writing: stay dirty and make sure the follow-up save is queued.
    if (timer === undefined) schedule(DEBOUNCE_MS);
  } else if (now.saveState !== 'saved') {
    now.setSaveState('saved');
  }
}

/** Write the open document. `force` also writes when only the camera changed. Never rejects, never overlaps another save. */
async function runSave(force: boolean): Promise<void> {
  clearTimer();
  while (saving) { try { await saving; } catch { /* handled by its owner */ } }
  if (!dirty && !force) return;
  const p = doSave();
  saving = p;
  try { await p; } catch (err) { warn('save failed', err); } finally { if (saving === p) saving = null; }
}

/** Persist the open document before it is replaced. False when it could not be saved and the user chose to stay. */
async function leaveCurrent(): Promise<boolean> {
  await runSave(true);
  if (!dirty) return true;
  return window.confirm('The current document could not be saved in this browser.\n\nContinue anyway? Its unsaved changes will be lost.');
}

// ---- public API ----

/** Newest first. Metadata only. Resolves to an empty list when storage is unavailable. */
export async function listDocs(): Promise<DocMeta[]> {
  const out: DocMeta[] = [];
  try {
    await db.docs.orderBy('updatedAt').reverse().each((r) => {
      out.push({ id: r.id, title: r.title, updatedAt: r.updatedAt, createdAt: r.createdAt, boardCount: r.boardCount });
    });
  } catch (err) {
    warn('could not list documents', err);
  }
  return out;
}

export async function saveDoc(doc: Doc): Promise<void> {
  await db.docs.put(toRow(doc));
}

/** Immediately write the current doc if it has unsaved changes. */
export function flushSave(): Promise<void> {
  return runSave(false);
}

export async function openDoc(id: string): Promise<boolean> {
  if (useStore.getState().doc.id === id && !deleted.has(id)) { remember(id); return true; }
  if (!(await leaveCurrent())) return false;
  let row: DocRow | undefined;
  try { row = await db.docs.get(id); } catch (err) { warn('could not open document', err); return false; }
  if (!row || !usable(row.doc)) return false;
  await runSave(false); // anything edited while the read was in flight
  activate(row.doc);
  return true;
}

export async function createAndOpenDoc(doc?: Doc): Promise<void> {
  if (!(await leaveCurrent())) return;
  let next = doc ?? makeDoc();
  // A new document must never overwrite an existing one (e.g. a template object reused with a fixed id).
  let taken = next.id === useStore.getState().doc.id;
  if (!taken) { try { taken = (await db.docs.where('id').equals(next.id).count()) > 0; } catch { /* storage unavailable */ } }
  if (taken) next = { ...next, id: uid('doc') };

  let stored = true;
  try { await saveDoc(next); } catch (err) { stored = false; warn('could not store new document', err); }
  await runSave(false);
  activate(next);
  if (!stored) markDirty(); // keep retrying; the UI honestly shows it as unsaved
}

export async function deleteDoc(id: string): Promise<void> {
  const wasOpen = useStore.getState().doc.id === id;
  const wasDirty = dirty;
  deleted.add(id);
  if (wasOpen) { clearTimer(); dirty = false; }
  try {
    // Let a write in flight land first so it cannot resurrect the row.
    while (saving) { try { await saving; } catch { /* ignore */ } }
    await db.docs.delete(id);
  } catch (err) {
    deleted.delete(id);
    if (wasOpen && wasDirty && useStore.getState().doc.id === id) markDirty();
    throw err;
  }
  try { if (localStorage.getItem(LAST_KEY) === id) localStorage.removeItem(LAST_KEY); } catch { /* storage blocked */ }
  if (useStore.getState().doc.id !== id) return;

  let next: DocRow | undefined;
  try { next = await db.docs.orderBy('updatedAt').last(); } catch (err) { warn('could not read documents', err); }
  if (next && usable(next.doc)) { activate(next.doc); return; }
  const fresh = makeDoc();
  let stored = true;
  try { await saveDoc(fresh); } catch (err) { stored = false; warn('could not store new document', err); }
  activate(fresh);
  if (!stored) markDirty();
}

export async function duplicateDoc(id: string): Promise<void> {
  if (useStore.getState().doc.id === id) await flushSave(); // copy the latest edits, not a stale row
  const row = await db.docs.get(id);
  if (!row) return;
  const now = Date.now();
  const copy: Doc = { ...structuredClone(row.doc), id: uid('doc'), title: `${row.doc.title || 'Untitled'} copy`, createdAt: now, updatedAt: now };
  await saveDoc(copy);
}

async function doBoot(): Promise<void> {
  try {
    let doc: Doc | undefined;
    const candidates: string[] = [];
    const fromHash = hashDocId();
    if (fromHash) candidates.push(fromHash);
    try {
      const last = localStorage.getItem(LAST_KEY);
      if (last && last !== fromHash) candidates.push(last);
    } catch { /* storage blocked */ }

    for (const id of candidates) {
      const row = await db.docs.get(id);
      if (row && usable(row.doc)) { doc = row.doc; break; }
    }
    if (!doc) {
      // most recently updated document that is still loadable
      const rows = await db.docs.orderBy('updatedAt').reverse().limit(5).toArray();
      doc = rows.find((r) => usable(r.doc))?.doc;
    }
    if (!doc) {
      doc = makeDoc('Untitled');
      await saveDoc(doc);
    }
    activate(doc);
  } catch (err) {
    // IndexedDB unavailable (private mode, blocked storage…): keep the app usable with an in-memory document.
    warn('storage unavailable — working in memory', err);
    try { applyDoc(makeDoc('Untitled')); } catch (e) { warn('could not create a blank document', e); }
  }
}

/** Load the startup document. Safe to call more than once (e.g. React StrictMode); never throws. */
export function boot(): Promise<void> {
  if (!booting) booting = doBoot();
  return booting;
}

/** Another tab saved the open document: pick up its version, keeping this tab's own view. */
async function reloadFromDb(id: string): Promise<void> {
  clearTimeout(reloadTimer);
  const busy = () => {
    const s = useStore.getState();
    return s.doc.id !== id || dirty || saving !== null || s.saveState !== 'saved';
  };
  if (busy()) return;
  if (useStore.getState().editingId) {
    // Don't pull the document out from under an open text editor; look again shortly.
    reloadTimer = setTimeout(() => { void reloadFromDb(id); }, 800);
    return;
  }
  let row: DocRow | undefined;
  try { row = await db.docs.get(id); } catch { return; }
  if (!row || !usable(row.doc) || busy()) return;
  const st = useStore.getState();
  if (st.editingId) { reloadTimer = setTimeout(() => { void reloadFromDb(id); }, 800); return; }
  if (row.doc.updatedAt <= st.doc.updatedAt) return; // camera-only save, or nothing newer than what we have

  const view = { boardId: st.boardId, camera: st.camera };
  clearTimer();
  dirty = false;
  suppress = true;
  try {
    st.loadDoc(row.doc);
    const now = useStore.getState();
    if (now.doc.boards.some((b) => b.id === view.boardId)) {
      if (now.boardId !== view.boardId) now.switchBoard(view.boardId);
      useStore.setState({ pendingFit: false });
      now.setCamera(view.camera);
    }
  } finally {
    suppress = false;
  }
  markClean();
}

/** Wire up autosave, unload protection, hash navigation and multi-tab sync. Returns a cleanup function. */
export function initAutosave(): () => void {
  const unsubscribe = useStore.subscribe(
    (s) => s.doc,
    (doc, prev) => {
      if (suppress) return; // our own loadDoc
      if (doc.id !== prev.id) {
        // Someone else swapped a document in directly: track it and make sure it reaches the database.
        remember(doc.id);
      }
      markDirty();
    },
  );

  const onVisibility = () => { if (document.visibilityState === 'hidden') void runSave(true); };
  const onPageHide = () => { void runSave(true); };
  const onBeforeUnload = (e: BeforeUnloadEvent) => {
    if (useStore.getState().saveState === 'saved') return;
    void runSave(false);
    e.preventDefault();
    e.returnValue = '';
  };
  const onHashChange = () => {
    const id = hashDocId();
    const current = useStore.getState().doc.id;
    if (!id || id === current) return;
    openDoc(id)
      .then((ok) => { if (!ok) remember(useStore.getState().doc.id); }) // unknown id: put the real one back
      .catch((err) => warn('could not open document', err));
  };

  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', onPageHide);
  window.addEventListener('beforeunload', onBeforeUnload);
  window.addEventListener('hashchange', onHashChange);

  let ch: BroadcastChannel | null = null;
  try {
    ch = new BroadcastChannel(CHANNEL);
    ch.onmessage = (e: MessageEvent) => {
      const msg = e.data as { docId?: unknown; tabId?: unknown } | null;
      if (!msg || typeof msg.docId !== 'string' || msg.tabId === tabId) return;
      if (msg.docId !== useStore.getState().doc.id) return;
      void reloadFromDb(msg.docId);
    };
    channel = ch;
  } catch {
    ch = null; // BroadcastChannel unsupported: single-tab behaviour
  }

  return () => {
    unsubscribe();
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pagehide', onPageHide);
    window.removeEventListener('beforeunload', onBeforeUnload);
    window.removeEventListener('hashchange', onHashChange);
    clearTimeout(reloadTimer);
    if (ch) {
      ch.onmessage = null;
      ch.close();
      if (channel === ch) channel = null;
    }
    // A pending debounce still has to land; write it now rather than drop it.
    if (dirty) void runSave(false); else clearTimer();
  };
}
