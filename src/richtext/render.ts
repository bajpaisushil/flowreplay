import { generateHTML, type JSONContent } from '@tiptap/core';
import { extensions, isSafeHref, lowlight } from './extensions';

const cache = new WeakMap<object, string>();

const EMPTY_HTML = '<p><br></p>';

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* ---------- plain text / emptiness ---------- */

const TEXTBLOCKS = new Set(['paragraph', 'heading', 'codeBlock']);

function inlineText(node: JSONContent): string {
  let out = '';
  for (const child of node.content ?? []) {
    if (!child) continue;
    if (child.type === 'text') out += typeof child.text === 'string' ? child.text : '';
    else if (child.type === 'hardBreak') out += '\n';
    else if (child.content) out += inlineText(child);
  }
  return out;
}

/** Plain text of a doc, one line per block. */
export function docToPlainText(doc: JSONContent): string {
  try {
    const lines: string[] = [];
    const walk = (node: JSONContent | undefined, depth: number) => {
      if (!node || typeof node !== 'object' || depth > 64) return;
      if (node.type === 'text') {
        if (typeof node.text === 'string') lines.push(node.text);
        return;
      }
      if (node.type && TEXTBLOCKS.has(node.type)) {
        lines.push(inlineText(node));
        return;
      }
      if (Array.isArray(node.content)) for (const child of node.content) walk(child, depth + 1);
    };
    walk(doc, 0);
    return lines.join('\n').replace(/^\n+|\n+$/g, '');
  } catch {
    return '';
  }
}

/** True when the doc holds no text and nothing but (empty) paragraphs. */
export function isDocEmpty(doc: JSONContent | undefined): boolean {
  try {
    if (!doc || typeof doc !== 'object') return true;
    const blocks = doc.content;
    if (!Array.isArray(blocks) || blocks.length === 0) return true;
    return blocks.every((block) => {
      if (!block || block.type !== 'paragraph') return false;
      return (block.content ?? []).every((inline) => {
        if (!inline) return true;
        if (inline.type === 'text') return !inline.text || inline.text.trim() === '';
        return inline.type === 'hardBreak';
      });
    });
  } catch {
    return false;
  }
}

/* ---------- static HTML ---------- */

interface HastNode {
  type: string;
  value?: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

/** Tiny hast → HTML serializer. lowlight only ever emits text nodes and <span class="hljs-…">. */
function hastToHtml(nodes: HastNode[] | undefined): string {
  let out = '';
  for (const node of nodes ?? []) {
    if (!node) continue;
    if (node.type === 'text') {
      out += escapeHtml(node.value ?? '');
    } else if (node.type === 'element') {
      const raw = node.properties?.className;
      const cls = (Array.isArray(raw) ? raw : [])
        .filter((c): c is string => typeof c === 'string' && /^[\w-]+$/.test(c))
        .join(' ');
      out += `<span${cls ? ` class="${cls}"` : ''}>${hastToHtml(node.children)}</span>`;
    }
  }
  return out;
}

const SAFE_COLOR_STYLE =
  /^\s*color:\s*(#[0-9a-f]{3,8}|var\(--[a-z0-9-]+\)|rgba?\([0-9\s.,%/]+\)|hsla?\([0-9a-z\s.,%/]+\)|[a-z]{3,24})\s*;?\s*$/i;
const SAFE_SIZE_STYLE = /^\s*(min-width|width):\s*\d+(\.\d+)?px\s*;?\s*$/i;

function postProcess(html: string): string {
  const parsed = new DOMParser().parseFromString(`<!doctype html><body>${html}</body>`, 'text/html');
  const root = parsed.body;

  // Syntax-highlight code blocks the same way CodeBlockLowlight decorates them in the live editor.
  root.querySelectorAll('pre > code[class*="language-"]').forEach((code) => {
    const lang = /(?:^|\s)language-(\S+)/.exec(code.getAttribute('class') ?? '')?.[1];
    const text = code.textContent ?? '';
    if (!lang || !text) return;
    try {
      const tree = lowlight.registered(lang) ? lowlight.highlight(lang, text) : lowlight.highlightAuto(text);
      code.innerHTML = hastToHtml(tree.children as unknown as HastNode[]);
    } catch {
      /* keep the escaped plain text */
    }
  });

  // Links: http / https / mailto only.
  root.querySelectorAll('a').forEach((a) => {
    if (isSafeHref(a.getAttribute('href'))) {
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer nofollow');
    } else {
      a.removeAttribute('href');
      a.removeAttribute('target');
    }
  });

  // Inline styles: only a plain text colour (textStyle) or the pixel widths the table schema emits.
  root.querySelectorAll('[style]').forEach((el) => {
    const style = el.getAttribute('style') ?? '';
    if (!SAFE_COLOR_STYLE.test(style) && !SAFE_SIZE_STYLE.test(style)) el.removeAttribute('style');
  });

  // ProseMirror pads empty text blocks (and ones ending in a line break) with a trailing <br>;
  // mirror that so static and editing layouts have the same height.
  root.querySelectorAll('p, h1, h2, h3, pre > code').forEach((el) => {
    let last: ChildNode | null = el.lastChild;
    while (last && last.lastChild) last = last.lastChild;
    const needsBreak =
      !last || last.nodeName === 'BR' || (last.nodeType === 3 && /\n$/.test(last.nodeValue ?? ''));
    if (needsBreak) el.appendChild(parsed.createElement('br'));
  });

  return root.innerHTML;
}

function fallbackHtml(doc: unknown): string {
  const text = docToPlainText(doc as JSONContent);
  return text
    .split('\n')
    .map((line) => `<p>${escapeHtml(line) || '<br>'}</p>`)
    .join('');
}

/** Static, injection-safe HTML for a doc. Cached per doc object; never throws. */
export function renderDocHTML(doc: JSONContent): string {
  if (!doc || typeof doc !== 'object') return EMPTY_HTML;
  const hit = cache.get(doc);
  if (hit !== undefined) return hit;

  let html: string;
  try {
    html = postProcess(generateHTML(doc, extensions)) || EMPTY_HTML;
  } catch {
    try {
      html = fallbackHtml(doc) || EMPTY_HTML;
    } catch {
      html = EMPTY_HTML;
    }
  }
  try {
    cache.set(doc, html);
  } catch {
    /* not cacheable */
  }
  return html;
}
