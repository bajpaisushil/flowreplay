# FlowReplay

A visual workspace for software thinking: draw, write, connect and **explain** systems on one infinite canvas — then replay the explanation step by step.

**Open → Think → Draw → Write → Connect → Explain.**

Frontend-only. No backend, no account, no external services. Everything is stored locally in your browser (IndexedDB).

## What it does

- **Infinite canvas** — pan, zoom, multi-select, drag, resize, group, align/distribute, snap to grid, copy/paste, duplicate, undo/redo, right-click menu, multiple boards per document.
- **Drawing tools** — select, hand, text, sticky note, rectangle, ellipse, diamond, pen, arrow, line, image, frame/section. Every tool has a single-key shortcut.
- **Writing is first-class** — double-click anywhere and type. Rich text blocks with headings, lists, checklists, inline code, syntax-highlighted code blocks, tables, links, colours and Markdown shortcuts (`#`, `-`, `1.`, `[ ]`, ```` ``` ````, `>`).
- **Architecture component library** — frontend, backend, gateway, database, cache, queue, auth, CDN, load balancer, AI model, vector DB, RAG pipeline parts and more, plus ready-made patterns (three-tier app, cache-aside, pub/sub, RAG…).
- **Connectors that stay attached** — straight, elbow or curved; arrowheads, labels, dashed/dotted lines. Drag from the dots on a selected node to connect, or click a dot to add a connected copy.
- **Workflow builder** — start/end, action, decision, input/output and custom nodes with labelled conditional branches.
- **FlowReplay walkthroughs** — turn any diagram into a step-by-step explanation. Generate steps from the connections automatically or author them by hand, reorder them, then play: the active components and connectors light up, everything else dims, the camera follows, with previous / next / play / pause and adjustable speed.
- **Templates** — system architecture, microservices, RAG pipeline, auth flow, API request lifecycle, database schema, CI/CD pipeline, user journey, decision tree, blank.
- **Export** — PNG and SVG (whole board or just the selection/section), project JSON (import/export), and a walkthrough as a standalone, offline HTML presentation.
- **Local-first** — autosave to IndexedDB, recent documents, multi-tab safe, light and dark themes.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check + production build in dist/
npm run preview  # serve the production build
```

## Deploy

The app is a static Vite build. On Vercel, import the GitHub repository — the included `vercel.json` sets the framework preset, build command (`npm run build`) and output directory (`dist`).

## Shortcuts

Press `?` in the app for the full list. The essentials:

| Action | Keys |
| --- | --- |
| Tools | `V` select · `H` hand · `T` text · `N` note · `R` rect · `O` ellipse · `D` diamond · `P` pen · `A` arrow · `L` line · `I` image · `F` frame |
| Pan / zoom | `Space`+drag, scroll · `⌘/Ctrl`+scroll, pinch · `⇧1` fit · `⌘/Ctrl 0` 100% |
| Edit | `⌘/Ctrl Z` · `⇧⌘Z` · `⌘C/X/V` · `⌘D` · `⌘G` / `⇧⌘G` · `[` `]` layer order · arrows nudge |
| Panels | `C` component library · `W` walkthrough · `⌘/Ctrl Enter` present |

## Tech

React 19 · TypeScript · Vite · Tailwind CSS v4 · shadcn/ui (Radix) · Zustand · Tiptap · Dexie (IndexedDB) · Lucide · html-to-image.

The canvas is a purpose-built DOM/SVG engine (`src/canvas`) rather than a node-graph library, so rich text, freehand strokes, free-floating and attached connectors, frames and architecture components can share one surface and one undo history.

```
src/
  types.ts, store.ts     document model + Zustand store (history, selection, camera, flows)
  lib/                   geometry (routing, bounds), factories, colours
  canvas/                canvas engine, element views, selection overlay, shortcuts, clipboard
  richtext/              Tiptap editor + static renderer
  library/               component catalogue, workflow nodes, patterns, templates
  replay/                walkthrough editor, player, HTML export
  persist/               IndexedDB (Dexie), autosave, documents
  export/                PNG / SVG / JSON
  chrome/                toolbars, panels, menus
```
