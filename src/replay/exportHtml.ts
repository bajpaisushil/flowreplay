import { captureSvg } from '@/export/exporters';
import { elBounds } from '@/lib/geometry';
import { downloadBlob, slugify } from '@/lib/utils';
import { COLOR_TOKENS } from '@/types';
import { getBoard, useStore } from '@/store';

type RectTuple = [number, number, number, number];

interface ExportData {
  flow: string;
  steps: { title: string; body: string; targets: string[] }[];
  /** Element rectangles in stage coordinates: id -> [x, y, w, h]. */
  rects: Record<string, RectTuple>;
  /** Stage size in px. */
  size: [number, number];
  /** Highlight glow colour. */
  glow: string;
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** JSON that is safe inside a <script> element: `</script>`, `<!--` and raw line separators cannot occur. */
const safeJson = (v: unknown) =>
  JSON.stringify(v)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');

/** Keep a computed colour value harmless inside a stylesheet. */
const cssValue = (v: string) => v.replace(/[^#\w\s(),.%/-]/g, '').trim();

const round = (n: number) => Math.round(n * 10) / 10;

// Icons (lucide geometry) used by the standalone player.
const svgIcon = (inner: string, filled = false) =>
  `<svg width="16" height="16" viewBox="0 0 24 24" fill="${filled ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
const ICON_PLAY = svgIcon('<polygon points="6 3 20 12 6 21 6 3"/>', true);
const ICON_PAUSE = svgIcon('<rect x="14" y="4" width="4" height="16" rx="1"/><rect x="6" y="4" width="4" height="16" rx="1"/>', true);
const ICON_PREV = svgIcon('<polygon points="19 20 9 12 19 4 19 20"/><line x1="5" x2="5" y1="19" y2="5"/>');
const ICON_NEXT = svgIcon('<polygon points="5 4 15 12 5 20 5 4"/><line x1="19" x2="19" y1="5" y2="19"/>');

/**
 * The standalone player. Plain ES5, and deliberately free of backslashes, backticks and template
 * placeholders so it can live in a template literal without any escaping.
 */
const PLAYER_JS = `
(function () {
  'use strict';
  var D = JSON.parse(document.getElementById('fx-data').textContent);
  var steps = D.steps, rects = D.rects, size = D.size;
  var TICK = String.fromCharCode(96), NL = String.fromCharCode(10);
  var $ = function (id) { return document.getElementById(id); };
  var stage = $('fx-stage'), dock = $('fx-dock'), card = $('fx-card'), track = $('fx-track');
  var playBtn = $('fx-play'), prevBtn = $('fx-prev'), nextBtn = $('fx-next'), speedSel = $('fx-speed');
  var ICON_PLAY = playBtn.innerHTML, ICON_PAUSE = $('fx-pause-icon').innerHTML;

  stage.style.width = size[0] + 'px';
  stage.style.height = size[1] + 'px';
  var pic = stage.querySelector('svg');
  if (pic) {
    pic.style.display = 'block';
    pic.style.maxWidth = 'none';
    pic.style.width = size[0] + 'px';
    pic.style.height = size[1] + 'px';
  }

  // every element of the board, by id
  var nodes = {};
  Array.prototype.forEach.call(stage.querySelectorAll('[data-el-id]'), function (n) {
    var id = n.getAttribute('data-el-id');
    var o = parseFloat(n.style.opacity);
    n.fxOpacity = isNaN(o) ? 1 : o;
    n.style.transition = 'opacity .35s ease, filter .35s ease';
    (nodes[id] = nodes[id] || []).push(n);
  });

  var idx = 0, playing = false, speed = 1, elapsed = 0, last = 0, raf = 0, fill = null;

  function fitRect(x1, y1, x2, y2, share, instant) {
    var vw = window.innerWidth, vh = window.innerHeight;
    // the area that is not covered by the card and the controls
    var free = Math.max(vh - (dock.offsetHeight + 32), vh * 0.4);
    var w = Math.max(x2 - x1, 1), h = Math.max(y2 - y1, 1);
    var s = Math.max(Math.min(vw * share / w, free * share / h, 1.4), 0.05);
    var tx = vw / 2 - (x1 + w / 2) * s, ty = free / 2 - (y1 + h / 2) * s;
    if (instant) stage.classList.add('fx-instant'); else stage.classList.remove('fx-instant');
    stage.style.transform = 'translate(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px) scale(' + s.toFixed(4) + ')';
  }

  function camera(instant) {
    var st = steps[idx], x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    (st ? st.targets : []).forEach(function (id) {
      var r = rects[id];
      if (!r) return;
      x1 = Math.min(x1, r[0]); y1 = Math.min(y1, r[1]);
      x2 = Math.max(x2, r[0] + r[2]); y2 = Math.max(y2, r[1] + r[3]);
    });
    if (x1 === Infinity) fitRect(0, 0, size[0], size[1], 0.92, instant);
    else fitRect(x1, y1, x2, y2, 0.55, instant);
  }

  function renderBody(el, text) {
    el.textContent = '';
    var buf = '', i = 0;
    function flush() { if (buf) { el.appendChild(document.createTextNode(buf)); buf = ''; } }
    while (i < text.length) {
      if (text.charAt(i) === TICK) {
        var j = text.indexOf(TICK, i + 1);
        var inner = j > i + 1 ? text.slice(i + 1, j) : '';
        if (inner && inner.indexOf(NL) < 0) {
          flush();
          var c = document.createElement('code');
          c.className = 'fx-code';
          c.textContent = inner;
          el.appendChild(c);
          i = j + 1;
          continue;
        }
      }
      buf += text.charAt(i);
      i++;
    }
    flush();
  }

  if (!steps.length) {
    dock.style.display = 'none';
    camera(true);
    window.addEventListener('resize', function () { camera(true); });
    return;
  }

  var segs = steps.map(function (st, i) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'fx-seg';
    b.title = (i + 1) + '. ' + (st.title || 'Step ' + (i + 1));
    b.setAttribute('aria-label', 'Go to step ' + (i + 1));
    var bar = document.createElement('i'), f = document.createElement('b');
    bar.appendChild(f);
    b.appendChild(bar);
    b.fxFill = f;
    b.addEventListener('click', function (e) { show(i); if (e.detail) b.blur(); });
    track.appendChild(b);
    return b;
  });

  function show(i, instant) {
    idx = Math.max(0, Math.min(steps.length - 1, i));
    elapsed = 0;
    var st = steps[idx], active = {}, visited = {}, k;
    st.targets.forEach(function (id) { active[id] = 1; });
    for (k = 0; k < idx; k++) steps[k].targets.forEach(function (id) { visited[id] = 1; });
    Object.keys(nodes).forEach(function (id) {
      var f = active[id] ? 1 : visited[id] ? 0.55 : 0.16;
      nodes[id].forEach(function (n) {
        n.style.opacity = String(n.fxOpacity * f);
        n.style.filter = active[id] ? 'drop-shadow(0 0 10px ' + D.glow + ')' : 'none';
      });
    });

    $('fx-meta').textContent = 'Step ' + (idx + 1) + ' of ' + steps.length;
    $('fx-flow').textContent = D.flow;
    $('fx-title').textContent = st.title || 'Step ' + (idx + 1);
    renderBody($('fx-body'), st.body);
    card.classList.remove('fx-in');
    void card.offsetWidth;
    card.classList.add('fx-in');

    segs.forEach(function (b, j) {
      b.className = 'fx-seg' + (j < idx ? ' fx-done' : j === idx ? ' fx-cur' : '');
      b.fxFill.style.transform = 'scaleX(0)';
    });
    fill = segs[idx].fxFill;
    $('fx-count').textContent = (idx + 1) + ' / ' + steps.length;
    prevBtn.disabled = idx === 0;
    nextBtn.disabled = idx === steps.length - 1;
    camera(instant);
  }

  function duration(st) { return 2600 + 38 * (st.title.length + st.body.length); }

  function tick(now) {
    var dt = Math.min(Math.max(now - last, 0), 250);
    last = now;
    elapsed += dt * speed;
    var p = Math.min(elapsed / duration(steps[idx]), 1);
    if (fill) fill.style.transform = 'scaleX(' + p + ')';
    if (p >= 1) {
      if (idx >= steps.length - 1) { setPlaying(false); return; }
      show(idx + 1);
    }
    raf = requestAnimationFrame(tick);
  }

  function setPlaying(on) {
    playing = on;
    playBtn.innerHTML = on ? ICON_PAUSE : ICON_PLAY;
    playBtn.setAttribute('aria-label', on ? 'Pause' : 'Play');
    cancelAnimationFrame(raf);
    if (on) { last = performance.now(); raf = requestAnimationFrame(tick); }
  }

  function toggle() {
    if (playing) { setPlaying(false); return; }
    if (idx >= steps.length - 1) show(0);
    setPlaying(true);
  }

  function onClick(btn, fn) {
    btn.addEventListener('click', function (e) { fn(); if (e.detail) btn.blur(); });
  }
  onClick(prevBtn, function () { show(idx - 1); });
  onClick(nextBtn, function () { show(idx + 1); });
  onClick(playBtn, toggle);
  speedSel.addEventListener('change', function () { speed = parseFloat(speedSel.value) || 1; speedSel.blur(); });

  document.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var t = e.target, tag = t && t.tagName, k = e.key;
    if (tag === 'SELECT') return;
    if (tag === 'BUTTON' && (k === ' ' || k === 'Enter')) return;
    if (k === 'ArrowRight' || k === 'ArrowDown' || k === 'PageDown' || k === 'Enter') show(idx + 1);
    else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'PageUp') show(idx - 1);
    else if (k === 'Home') show(0);
    else if (k === 'End') show(steps.length - 1);
    else if (k === ' ') { if (!e.repeat) toggle(); }
    else return;
    e.preventDefault();
  });

  window.addEventListener('resize', function () { camera(true); });
  show(0, true);
})();
`;

function buildHtml(opts: { title: string; svg: string; data: ExportData; vars: string }): string {
  const { title, svg, data, vars } = opts;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="FlowReplay">
<title>${escapeHtml(title)}</title>
<style>
:root { ${vars} }
html, body { height: 100%; margin: 0; }
body { overflow: hidden; background: var(--canvas); color: var(--foreground); -webkit-font-smoothing: antialiased; }
#fx-viewport { position: fixed; inset: 0; overflow: hidden; }
#fx-stage { position: absolute; left: 0; top: 0; transform-origin: 0 0; transition: transform 500ms cubic-bezier(0.65, 0, 0.35, 1); }
#fx-stage.fx-instant { transition: none; }
#fx-dock { position: fixed; left: 50%; bottom: 20px; transform: translateX(-50%); width: min(560px, calc(100vw - 24px)); display: flex; flex-direction: column; gap: 10px; pointer-events: none; font: 14px/1.5 Inter, 'Inter Variable', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif; color: var(--foreground); }
#fx-dock * { box-sizing: border-box; }
.fx-surface { pointer-events: auto; background: var(--popover); border: 1px solid var(--border); border-radius: 12px; box-shadow: 0 1px 2px rgb(0 0 0 / 0.06), 0 8px 24px rgb(0 0 0 / 0.14); }
#fx-card { padding: 16px 20px; }
#fx-card.fx-in { animation: fx-in 180ms cubic-bezier(0.2, 0.7, 0.2, 1) both; }
@keyframes fx-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
.fx-meta { display: flex; gap: 6px; font-size: 12px; color: var(--muted-foreground); }
.fx-meta #fx-meta { font-weight: 500; font-variant-numeric: tabular-nums; white-space: nowrap; }
.fx-meta #fx-flow { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fx-meta #fx-flow:not(:empty)::before { content: '·'; margin-right: 6px; }
#fx-title { margin: 6px 0 0; font-size: 16px; font-weight: 600; line-height: 1.35; letter-spacing: -0.01em; }
#fx-body { margin: 6px 0 0; max-height: min(34vh, 260px); overflow-y: auto; font-size: 14px; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; color: var(--foreground); opacity: 0.82; }
#fx-body:empty { display: none; }
.fx-code { padding: 1px 4px; border: 1px solid var(--border); border-radius: 5px; background: var(--muted); font: 0.88em ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
#fx-bar { display: flex; align-items: center; gap: 2px; height: 48px; padding: 0 6px; }
.fx-btn { display: inline-grid; place-items: center; flex: none; width: 32px; height: 32px; padding: 0; border: 0; border-radius: 8px; background: transparent; color: inherit; cursor: pointer; transition: background-color 120ms ease, opacity 120ms ease; }
.fx-btn:hover { background: var(--accent); }
.fx-btn:disabled { opacity: 0.35; cursor: default; background: transparent; }
.fx-btn:focus-visible, .fx-seg:focus-visible, #fx-speed:focus-visible { outline: 2px solid var(--primary); outline-offset: 1px; }
.fx-btn.fx-primary { width: 36px; height: 36px; margin: 0 2px; border-radius: 50%; background: var(--primary); color: var(--primary-foreground); }
.fx-btn.fx-primary:hover { background: var(--primary); opacity: 0.9; }
#fx-track { display: flex; flex: 1; align-items: center; gap: 3px; min-width: 40px; height: 32px; margin: 0 8px; }
.fx-seg { display: flex; flex: 1; align-items: center; min-width: 2px; height: 100%; padding: 0; border: 0; border-radius: 3px; background: none; cursor: pointer; }
.fx-seg i { position: relative; display: block; width: 100%; height: 4px; overflow: hidden; border-radius: 99px; background: color-mix(in srgb, var(--foreground) 14%, transparent); transition: height 200ms ease, background-color 200ms ease; }
.fx-seg:hover i { height: 6px; }
.fx-seg.fx-done i { background: var(--primary); }
.fx-seg.fx-cur i { height: 6px; background: color-mix(in srgb, var(--primary) 28%, transparent); }
.fx-seg b { position: absolute; inset: 0; display: none; border-radius: 99px; background: var(--primary); transform: scaleX(0); transform-origin: 0 50%; }
.fx-seg.fx-cur b { display: block; }
#fx-count { flex: none; margin-right: 4px; font-size: 12px; font-variant-numeric: tabular-nums; white-space: nowrap; color: var(--muted-foreground); }
#fx-speed { flex: none; height: 28px; padding: 0 4px; border: 1px solid var(--border); border-radius: 8px; background: var(--popover); color: inherit; font: inherit; font-size: 12px; cursor: pointer; }
@media (prefers-reduced-motion: reduce) { #fx-stage { transition: none; } #fx-card.fx-in { animation: none; } }
</style>
</head>
<body>
<div id="fx-viewport"><div id="fx-stage" class="fx-instant">${svg}</div></div>
<div id="fx-dock">
  <div id="fx-card" class="fx-surface" aria-live="polite">
    <div class="fx-meta"><span id="fx-meta"></span><span id="fx-flow"></span></div>
    <h1 id="fx-title"></h1>
    <p id="fx-body"></p>
  </div>
  <div id="fx-bar" class="fx-surface" role="toolbar" aria-label="Walkthrough playback">
    <button type="button" class="fx-btn" id="fx-prev" aria-label="Previous step" title="Previous (←)">${ICON_PREV}</button>
    <button type="button" class="fx-btn fx-primary" id="fx-play" aria-label="Play" title="Play / pause (Space)">${ICON_PLAY}</button>
    <button type="button" class="fx-btn" id="fx-next" aria-label="Next step" title="Next (→)">${ICON_NEXT}</button>
    <div id="fx-track"></div>
    <span id="fx-count"></span>
    <select id="fx-speed" aria-label="Playback speed" title="Playback speed">
      <option value="0.5">0.5×</option>
      <option value="1" selected>1×</option>
      <option value="1.5">1.5×</option>
      <option value="2">2×</option>
    </select>
  </div>
</div>
<template id="fx-pause-icon">${ICON_PAUSE}</template>
<script type="application/json" id="fx-data">${safeJson(data)}</script>
<script>${PLAYER_JS}</script>
</body>
</html>
`;
}

/** Theme colours of the running app, baked into the file so it looks the same offline. */
function themeVars(): { vars: string; glow: string } {
  const root = document.querySelector('.dark') ?? document.documentElement;
  const cs = getComputedStyle(root);
  const read = (name: string) => cssValue(cs.getPropertyValue(name));
  const fallbacks: Record<string, string> = {
    '--canvas': '#fafafb',
    '--popover': '#ffffff',
    '--foreground': '#1a1a1e',
    '--muted-foreground': '#6f6f78',
    '--border': '#e5e5ea',
    '--primary': '#5b5bd6',
    '--primary-foreground': '#ffffff',
    '--muted': '#f3f3f5',
    '--accent': '#efeff2',
  };
  const pairs: string[] = [];
  for (const [name, fallback] of Object.entries(fallbacks)) pairs.push(`${name}: ${read(name) || fallback};`);
  // The rest of the app's tokens, in case the captured picture still refers to any of them.
  const extra = ['--background', '--card', '--card-foreground', '--popover-foreground', '--secondary', '--secondary-foreground', '--accent-foreground', '--destructive', '--input', '--ring', '--canvas-dot', '--sel'];
  for (const c of COLOR_TOKENS) extra.push(`--c-${c}`, `--c-${c}-tint`, `--c-${c}-solid`, `--c-${c}-on`);
  for (const name of extra) {
    const v = read(name);
    if (v) pairs.push(`${name}: ${v};`);
  }
  const glowBase = read('--sel') || read('--primary') || fallbacks['--primary'];
  return { vars: pairs.join(' '), glow: `color-mix(in srgb, ${glowBase} 55%, transparent)` };
}

/** Export a walkthrough as one standalone .html file that plays offline. */
export async function exportWalkthroughHTML(flowId: string): Promise<void> {
  const board = getBoard();
  const flow = board.flows.find((f) => f.id === flowId);
  if (!flow) return;
  const doc = useStore.getState().doc;

  const { svg, rect } = await captureSvg(null, 64);

  const rects: Record<string, RectTuple> = {};
  for (const id of board.order) {
    const el = board.elements[id];
    if (!el) continue;
    const b = elBounds(el, board.elements);
    rects[id] = [round(b.x - rect.x), round(b.y - rect.y), round(b.w), round(b.h)];
  }

  const { vars, glow } = themeVars();
  const html = buildHtml({
    title: `${flow.name} · ${doc.title}`,
    svg,
    vars,
    data: {
      flow: flow.name,
      steps: flow.steps.map((st) => ({ title: st.title, body: st.body, targets: st.targets })),
      rects,
      size: [Math.ceil(rect.w), Math.ceil(rect.h)],
      glow,
    },
  });

  downloadBlob(new Blob([html], { type: 'text/html' }), slugify(doc.title + '-' + flow.name) + '.html');
}
