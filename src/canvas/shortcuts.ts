import type { Tool } from '@/types';
import { GRID, currentBoard, useStore } from '@/store';
import { flushSave } from '@/persist/documents';
import { pickImages } from './images';

export function isEditable(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  if (!el || !el.tagName) return false;
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable;
}

const TOOL_KEYS: Record<string, Tool> = {
  v: 'select', h: 'hand', t: 'text', n: 'sticky', r: 'rect', o: 'ellipse', d: 'diamond', p: 'draw', a: 'arrow', l: 'line', f: 'frame',
};

/** Global keyboard shortcuts for the workspace. Returns a cleanup function. */
export function installShortcuts(): () => void {
  const onKey = (e: KeyboardEvent) => {
    const s = useStore.getState();
    if (s.playback) return; // the player owns the keyboard
    if (isEditable(e.target)) return;
    // A menu, popover or dialog that already consumed the key (e.g. Escape to close) owns it.
    if (e.defaultPrevented) return;
    if (document.querySelector('[role="dialog"],[role="menu"],[role="listbox"]')) return;
    const mod = e.metaKey || e.ctrlKey;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const done = () => { e.preventDefault(); e.stopPropagation(); };

    if (mod) {
      switch (key) {
        case 'z': done(); if (e.shiftKey) s.redo(); else s.undo(); return;
        case 'y': done(); s.redo(); return;
        case 'a': done(); s.selectAll(); return;
        case 'd': done(); s.duplicateSelection(); return;
        case 'g': done(); if (e.shiftKey) s.ungroup(); else s.group(); return;
        case 'l': if (e.shiftKey) { done(); s.toggleLock(); } return;
        case 's': done(); void flushSave(); return;
        case '=': case '+': done(); s.zoomBy(1.2); return;
        case '-': done(); s.zoomBy(1 / 1.2); return;
        case '0': done(); s.zoomTo(1); return;
        case 'Enter': {
          done();
          const flows = currentBoard(s).flows.filter((f) => f.steps.length);
          const flow = flows.find((f) => f.id === s.activeFlowId) ?? flows[0];
          if (flow) s.startPlayback(flow.id); else s.setPanel('replay');
          return;
        }
        default: return;
      }
    }
    if (e.altKey) return;

    switch (key) {
      case 'Delete': case 'Backspace': done(); s.deleteSelection(); return;
      case 'Escape':
        if (s.editingId) s.setEditing(null);
        else if (s.tool !== 'select') s.setTool('select');
        else if (s.selection.length) s.select([]);
        else if (s.panel) s.setPanel(null);
        return;
      case 'Enter': {
        if (s.selection.length !== 1) return;
        const el = currentBoard(s).elements[s.selection[0]];
        if (el && !el.locked && el.type !== 'image' && el.type !== 'draw') { done(); s.setEditing(el.id); }
        return;
      }
      case 'ArrowLeft': case 'ArrowRight': case 'ArrowUp': case 'ArrowDown': {
        if (!s.selection.length) return;
        done();
        const step = s.prefs.snap ? GRID : e.shiftKey ? 10 : 1;
        const dx = key === 'ArrowLeft' ? -step : key === 'ArrowRight' ? step : 0;
        const dy = key === 'ArrowUp' ? -step : key === 'ArrowDown' ? step : 0;
        const b = currentBoard(s);
        s.moveBy(s.selection.filter((id) => !b.elements[id]?.locked), dx, dy);
        return;
      }
      case ']': done(); s.reorder('forward'); return;
      case '[': done(); s.reorder('backward'); return;
      case '}': done(); s.reorder('front'); return;
      case '{': done(); s.reorder('back'); return;
      case '!': done(); s.fitToScreen(true); return;
      case '?': done(); s.setDialog('shortcuts'); return;
      case '+': case '=': done(); s.zoomBy(1.2); return;
      case '-': done(); s.zoomBy(1 / 1.2); return;
      case 'g': done(); s.toggleGrid(); return;
      case 'c': done(); s.setPanel(s.panel === 'library' ? null : 'library'); return;
      case 'w': done(); s.setPanel(s.panel === 'replay' ? null : 'replay'); return;
      case 'i': done(); pickImages(); return;
      default:
        if (!e.shiftKey && TOOL_KEYS[key]) { done(); s.setTool(TOOL_KEYS[key]); }
    }
  };
  window.addEventListener('keydown', onKey);
  return () => window.removeEventListener('keydown', onKey);
}
