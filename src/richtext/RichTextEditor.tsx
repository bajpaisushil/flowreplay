import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import type { JSONContent } from '@tiptap/core';
import {
  Baseline,
  BetweenHorizontalEnd,
  BetweenVerticalEnd,
  Bold,
  Check,
  ChevronDown,
  Code,
  Columns3,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  ListTodo,
  Rows3,
  SquareCode,
  Strikethrough,
  Table as TableIcon,
  TextQuote,
  Trash2,
  Type,
  Underline as UnderlineIcon,
  Unlink,
} from 'lucide-react';
import { extensions, isSafeHref } from './extensions';
import { isDocEmpty } from './render';

export interface RichTextEditorProps {
  doc: JSONContent;
  onChange: (doc: JSONContent) => void;
  onExit: () => void;
}

type PopoverId = 'block' | 'link' | 'color' | null;

/** Events that must never reach the canvas while a text block is being edited. */
const STOPPED_EVENTS = ['pointerdown', 'mousedown', 'dblclick', 'keydown', 'keyup', 'copy', 'cut', 'paste'] as const;

const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();

function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export function RichTextEditor(props: RichTextEditorProps) {
  const wrapRef = useRef<HTMLDivElement>(null);

  // Latest callbacks without re-creating the editor.
  const latest = useRef(props);
  useLayoutEffect(() => {
    latest.current = props;
  });

  const [popover, setPopoverState] = useState<PopoverId>(null);
  const popoverRef = useRef<PopoverId>(null);
  const setPopover = useCallback((next: PopoverId) => {
    popoverRef.current = next;
    setPopoverState(next);
  }, []);

  // Captured once: the doc prop is only the initial content, and stable option identities keep
  // useEditor from re-applying options on every parent render.
  const [initial] = useState(() => ({
    content: props.doc,
    autofocus: (isDocEmpty(props.doc) ? true : 'end') as boolean | 'end',
    editorProps: {
      attributes: { class: 'fr-rt' },
      // The canvas is a transformed, overflow-hidden surface: never let ProseMirror scroll it.
      handleScrollToSelection: () => true,
      handleKeyDown: (_view: unknown, event: KeyboardEvent) => {
        if (event.key !== 'Escape' || event.isComposing) return false;
        event.preventDefault();
        if (popoverRef.current) setPopover(null);
        else latest.current.onExit();
        return true;
      },
    },
  }));

  const editor = useEditor(
    {
      extensions,
      content: initial.content,
      autofocus: initial.autofocus,
      editorProps: initial.editorProps,
      shouldRerenderOnTransaction: false,
      onUpdate: ({ editor: ed }) => latest.current.onChange(ed.getJSON()),
    },
    [],
  );

  // Native listeners as well as React ones: the canvas may listen natively on an ancestor, and a
  // React stopPropagation only takes effect once the event has already bubbled to the root.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const handler = (e: Event) => e.stopPropagation();
    STOPPED_EVENTS.forEach((type) => el.addEventListener(type, handler));
    return () => STOPPED_EVENTS.forEach((type) => el.removeEventListener(type, handler));
  }, []);

  const exit = useCallback(() => latest.current.onExit(), []);

  return (
    <div
      ref={wrapRef}
      className="fr-rt-editor"
      onPointerDown={stop}
      onMouseDown={stop}
      onDoubleClick={stop}
      onKeyDown={stop}
      onKeyUp={stop}
      onCopy={stop}
      onCut={stop}
      onPaste={stop}
    >
      <EditorContent editor={editor} />
      {/* Rendered inside the wrapper so the portal's React events are stopped by the handlers above. */}
      {editor && (
        <FormatToolbar editor={editor} anchorRef={wrapRef} popover={popover} setPopover={setPopover} onExit={exit} />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Toolbar                                                            */
/* ------------------------------------------------------------------ */

type BlockType = 'text' | 'h1' | 'h2' | 'h3' | 'bullet' | 'ordered' | 'task' | 'code' | 'quote';

const BLOCKS: Array<{ id: BlockType; label: string; icon: ReactNode }> = [
  { id: 'text', label: 'Text', icon: <Type size={16} /> },
  { id: 'h1', label: 'Heading 1', icon: <Heading1 size={16} /> },
  { id: 'h2', label: 'Heading 2', icon: <Heading2 size={16} /> },
  { id: 'h3', label: 'Heading 3', icon: <Heading3 size={16} /> },
  { id: 'bullet', label: 'Bullet list', icon: <List size={16} /> },
  { id: 'ordered', label: 'Numbered list', icon: <ListOrdered size={16} /> },
  { id: 'task', label: 'Checklist', icon: <ListTodo size={16} /> },
  { id: 'code', label: 'Code block', icon: <SquareCode size={16} /> },
  { id: 'quote', label: 'Quote', icon: <TextQuote size={16} /> },
];

const COLORS: Array<{ label: string; value: string }> = [
  { label: 'Red', value: 'var(--c-red)' },
  { label: 'Orange', value: 'var(--c-orange)' },
  { label: 'Amber', value: 'var(--c-amber)' },
  { label: 'Green', value: 'var(--c-green)' },
  { label: 'Teal', value: 'var(--c-teal)' },
  { label: 'Blue', value: 'var(--c-blue)' },
  { label: 'Violet', value: 'var(--c-violet)' },
  { label: 'Pink', value: 'var(--c-pink)' },
];

const LANGUAGES: Array<{ value: string; label: string }> = [
  { value: 'plaintext', label: 'Plain text' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'python', label: 'Python' },
  { value: 'json', label: 'JSON' },
  { value: 'bash', label: 'Bash' },
  { value: 'sql', label: 'SQL' },
  { value: 'go', label: 'Go' },
  { value: 'rust', label: 'Rust' },
  { value: 'java', label: 'Java' },
  { value: 'yaml', label: 'YAML' },
  { value: 'xml', label: 'HTML / XML' },
  { value: 'css', label: 'CSS' },
];

const LANGUAGE_ALIASES: Record<string, string> = {
  '': 'plaintext', text: 'plaintext', txt: 'plaintext', plain: 'plaintext',
  js: 'javascript', jsx: 'javascript', mjs: 'javascript', cjs: 'javascript',
  ts: 'typescript', tsx: 'typescript',
  py: 'python', sh: 'bash', shell: 'bash', zsh: 'bash',
  golang: 'go', rs: 'rust', yml: 'yaml', html: 'xml', svg: 'xml',
};

/** Innermost block type around the selection. */
function currentBlock(editor: Editor): BlockType {
  const { $from } = editor.state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth);
    switch (node.type.name) {
      case 'heading':
        return node.attrs.level === 1 ? 'h1' : node.attrs.level === 2 ? 'h2' : 'h3';
      case 'codeBlock':
        return 'code';
      case 'taskList':
        return 'task';
      case 'bulletList':
        return 'bullet';
      case 'orderedList':
        return 'ordered';
      case 'blockquote':
        return 'quote';
      default:
    }
  }
  return 'text';
}

const isList = (b: BlockType) => b === 'bullet' || b === 'ordered' || b === 'task';

function applyBlock(editor: Editor, target: BlockType) {
  const current = currentBlock(editor);
  if (current === target) {
    editor.commands.focus();
    return;
  }
  let chain = editor.chain().focus();
  // List → list is converted in place by toggleList; everything else is normalised to paragraphs first.
  if (!(isList(current) && isList(target))) chain = chain.clearNodes();
  switch (target) {
    case 'h1':
      chain = chain.setHeading({ level: 1 });
      break;
    case 'h2':
      chain = chain.setHeading({ level: 2 });
      break;
    case 'h3':
      chain = chain.setHeading({ level: 3 });
      break;
    case 'bullet':
      chain = chain.toggleBulletList();
      break;
    case 'ordered':
      chain = chain.toggleOrderedList();
      break;
    case 'task':
      chain = chain.toggleTaskList();
      break;
    case 'code':
      chain = chain.setCodeBlock();
      break;
    case 'quote':
      chain = chain.setBlockquote();
      break;
    default:
  }
  chain.run();
}

/** '' = empty (remove the link), null = not an acceptable URL. */
function normalizeHref(raw: string): string | null {
  const value = raw.trim();
  if (!value) return '';
  if (isSafeHref(value)) return value;
  if (/^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/.test(value)) return `mailto:${value}`;
  // Some other scheme (javascript:, data:, ftp: …) — refuse. "host:3000" is not a scheme.
  if (/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(value)) return null;
  const guess = `https://${value.replace(/^\/+/, '')}`;
  return isSafeHref(guess) && !/\s/.test(value) ? guess : null;
}

const isRealInput = (target: EventTarget | null) =>
  target instanceof HTMLElement && !!target.closest('input, select, textarea');

interface ToolbarProps {
  editor: Editor;
  anchorRef: RefObject<HTMLDivElement | null>;
  popover: PopoverId;
  setPopover: (next: PopoverId) => void;
  onExit: () => void;
}

function FormatToolbar({ editor, anchorRef, popover, setPopover, onExit }: ToolbarProps) {
  const barRef = useRef<HTMLDivElement>(null);
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const [dropUp, setDropUp] = useState(false);

  // Reflect selection / formatting changes.
  useEffect(() => {
    const update = () => rerender();
    editor.on('transaction', update);
    return () => {
      editor.off('transaction', update);
    };
  }, [editor]);

  // Follow the editor: the canvas can pan / zoom underneath, so re-measure every frame.
  useLayoutEffect(() => {
    let raf = 0;
    let lastX = NaN;
    let lastY = NaN;
    let lastUp: boolean | null = null;
    const GAP = 10;
    const PAD = 8;
    const tick = () => {
      const bar = barRef.current;
      const anchor = anchorRef.current;
      if (bar && anchor) {
        const r = anchor.getBoundingClientRect();
        const bw = bar.offsetWidth;
        const bh = bar.offsetHeight;
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        let y = r.top - bh - GAP;
        if (y < PAD) {
          const below = r.bottom + GAP;
          y = below + bh + PAD <= vh ? below : PAD;
        }
        y = Math.round(Math.max(PAD, Math.min(y, vh - bh - PAD)));
        const x = Math.round(Math.max(PAD, Math.min(r.left + r.width / 2 - bw / 2, vw - bw - PAD)));
        if (x !== lastX || y !== lastY) {
          lastX = x;
          lastY = y;
          bar.style.left = `${x}px`;
          bar.style.top = `${y}px`;
          bar.style.visibility = 'visible';
        }
        const up = y + bh + 330 > vh && y > 330;
        if (up !== lastUp) {
          lastUp = up;
          setDropUp(up);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [anchorRef]);

  // Close an open popover when pressing anywhere outside the toolbar (capture: the editor stops bubbling).
  useEffect(() => {
    if (!popover) return;
    const onDown = (e: PointerEvent) => {
      const bar = barRef.current;
      if (bar && e.target instanceof Node && bar.contains(e.target)) return;
      setPopover(null);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [popover, setPopover]);

  const block = currentBlock(editor);
  const blockMeta = BLOCKS.find((b) => b.id === block) ?? BLOCKS[0];
  const inCode = editor.isActive('codeBlock');
  const inTable = editor.isActive('table');
  const color = (editor.getAttributes('textStyle').color as string | undefined) || undefined;
  const linkHref = (editor.getAttributes('link').href as string | undefined) || '';
  const rawLang = String(editor.getAttributes('codeBlock').language ?? '').toLowerCase();
  const lang = LANGUAGE_ALIASES[rawLang] ?? rawLang;

  const toggle = (id: Exclude<PopoverId, null>) => setPopover(popover === id ? null : id);
  const act = (fn: () => void) => () => {
    fn();
    setPopover(null);
  };
  const popPos = dropUp ? 'bottom-full mb-2' : 'top-full mt-2';

  return createPortal(
    <div
      ref={barRef}
      data-fr-ui=""
      role="toolbar"
      aria-label="Text formatting"
      className="fr-surface fixed left-0 top-0 flex max-w-[calc(100vw-16px)] flex-wrap items-center gap-0.5 p-1 text-[13px] leading-none text-foreground select-none"
      style={{ zIndex: 40, visibility: 'hidden' }}
      onMouseDown={(e) => {
        // Keep focus (and the selection) in the editor; only real inputs may take it.
        if (!isRealInput(e.target)) e.preventDefault();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          setPopover(null);
          editor.commands.focus();
        }
      }}
    >
      {/* block type */}
      <div className="relative">
        <button
          type="button"
          title="Block type"
          aria-haspopup="listbox"
          aria-expanded={popover === 'block'}
          onClick={() => toggle('block')}
          className={cx(
            'inline-flex h-8 min-w-[124px] items-center justify-between gap-1.5 rounded-md pl-2 pr-1.5 text-[13px] transition-colors',
            popover === 'block' ? 'bg-accent' : 'hover:bg-accent',
          )}
        >
          <span className="inline-flex items-center gap-1.5">
            <span className="text-muted-foreground">{blockMeta.icon}</span>
            {blockMeta.label}
          </span>
          <ChevronDown size={14} className="text-muted-foreground" />
        </button>
        {popover === 'block' && (
          <div role="listbox" className={cx('fr-surface absolute left-0 z-10 w-[184px] p-1', popPos)}>
            {BLOCKS.map((b) => (
              <button
                key={b.id}
                type="button"
                role="option"
                aria-selected={b.id === block}
                onClick={act(() => applyBlock(editor, b.id))}
                className={cx(
                  'flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[13px] transition-colors',
                  b.id === block ? 'bg-primary/10 text-primary' : 'hover:bg-accent',
                )}
              >
                <span className={b.id === block ? '' : 'text-muted-foreground'}>{b.icon}</span>
                <span className="flex-1">{b.label}</span>
                {b.id === block && <Check size={14} />}
              </button>
            ))}
          </div>
        )}
      </div>

      <Divider />

      {/* inline marks */}
      <ToolButton
        title="Bold"
        active={editor.isActive('bold')}
        disabled={inCode}
        onClick={act(() => editor.chain().focus().toggleBold().run())}
      >
        <Bold size={16} />
      </ToolButton>
      <ToolButton
        title="Italic"
        active={editor.isActive('italic')}
        disabled={inCode}
        onClick={act(() => editor.chain().focus().toggleItalic().run())}
      >
        <Italic size={16} />
      </ToolButton>
      <ToolButton
        title="Underline"
        active={editor.isActive('underline')}
        disabled={inCode}
        onClick={act(() => editor.chain().focus().toggleUnderline().run())}
      >
        <UnderlineIcon size={16} />
      </ToolButton>
      <ToolButton
        title="Strikethrough"
        active={editor.isActive('strike')}
        disabled={inCode}
        onClick={act(() => editor.chain().focus().toggleStrike().run())}
      >
        <Strikethrough size={16} />
      </ToolButton>
      <ToolButton
        title="Inline code"
        active={editor.isActive('code')}
        disabled={inCode}
        onClick={act(() => editor.chain().focus().toggleCode().run())}
      >
        <Code size={16} />
      </ToolButton>

      <Divider />

      {/* link */}
      <div className="relative">
        <ToolButton
          title="Link"
          active={editor.isActive('link') || popover === 'link'}
          disabled={inCode}
          onClick={() => toggle('link')}
        >
          <LinkIcon size={16} />
        </ToolButton>
        {popover === 'link' && (
          <LinkPopover
            editor={editor}
            initial={linkHref}
            className={cx('fr-surface absolute left-1/2 z-10 -translate-x-1/2 p-1.5', popPos)}
            onClose={() => setPopover(null)}
          />
        )}
      </div>

      {/* text colour */}
      <div className="relative">
        <ToolButton title="Text colour" active={popover === 'color'} disabled={inCode} onClick={() => toggle('color')}>
          <Baseline size={16} style={color ? { color } : undefined} />
        </ToolButton>
        {popover === 'color' && (
          <div className={cx('fr-surface absolute left-1/2 z-10 w-[148px] -translate-x-1/2 p-2', popPos)}>
            <div className="grid grid-cols-4 gap-1.5">
              {COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  title={c.label}
                  aria-label={c.label}
                  aria-pressed={color === c.value}
                  onClick={act(() => editor.chain().focus().setColor(c.value).run())}
                  className="flex h-7 w-7 items-center justify-center rounded-full transition-transform hover:scale-110"
                  style={{
                    background: c.value,
                    boxShadow: color === c.value ? `0 0 0 2px var(--popover), 0 0 0 4px ${c.value}` : undefined,
                  }}
                >
                  {color === c.value && <Check size={14} color="#fff" strokeWidth={3} />}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={act(() => editor.chain().focus().unsetColor().run())}
              className={cx(
                'mt-2 flex h-7 w-full items-center justify-center rounded-md text-[12px] transition-colors',
                color ? 'hover:bg-accent' : 'bg-primary/10 text-primary',
              )}
            >
              Default
            </button>
          </div>
        )}
      </div>

      <Divider />

      {/* table */}
      <ToolButton
        title="Insert table"
        active={inTable}
        disabled={inCode || inTable}
        onClick={act(() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run())}
      >
        <TableIcon size={16} />
      </ToolButton>
      {inTable && (
        <>
          <ToolButton title="Add row below" onClick={act(() => editor.chain().focus().addRowAfter().run())}>
            <BetweenHorizontalEnd size={16} />
          </ToolButton>
          <ToolButton title="Add column right" onClick={act(() => editor.chain().focus().addColumnAfter().run())}>
            <BetweenVerticalEnd size={16} />
          </ToolButton>
          <ToolButton title="Delete row" danger onClick={act(() => editor.chain().focus().deleteRow().run())}>
            <Rows3 size={16} />
          </ToolButton>
          <ToolButton title="Delete column" danger onClick={act(() => editor.chain().focus().deleteColumn().run())}>
            <Columns3 size={16} />
          </ToolButton>
          <ToolButton title="Delete table" danger onClick={act(() => editor.chain().focus().deleteTable().run())}>
            <Trash2 size={16} />
          </ToolButton>
        </>
      )}

      {/* code language */}
      {inCode && (
        <select
          aria-label="Code language"
          title="Code language"
          value={lang}
          onChange={(e) => {
            editor.chain().focus().updateAttributes('codeBlock', { language: e.target.value }).run();
            setPopover(null);
          }}
          className="ml-0.5 h-8 rounded-md border border-border bg-popover px-1.5 text-[12px] text-foreground outline-none focus-visible:border-primary"
        >
          {!LANGUAGES.some((l) => l.value === lang) && <option value={lang}>{lang}</option>}
          {LANGUAGES.map((l) => (
            <option key={l.value} value={l.value}>
              {l.label}
            </option>
          ))}
        </select>
      )}

      <Divider />

      <button
        type="button"
        title="Done (Esc)"
        aria-label="Done"
        onClick={onExit}
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground transition-opacity hover:opacity-90"
      >
        <Check size={16} strokeWidth={2.5} />
      </button>
    </div>,
    document.body,
  );
}

function Divider() {
  return <span aria-hidden className="mx-1 h-5 w-px shrink-0 bg-border" />;
}

function ToolButton(props: {
  title: string;
  active?: boolean;
  disabled?: boolean;
  danger?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={props.title}
      aria-label={props.title}
      aria-pressed={props.active || undefined}
      disabled={props.disabled}
      onClick={props.onClick}
      className={cx(
        'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md transition-colors disabled:opacity-35',
        props.active
          ? 'bg-primary/10 text-primary'
          : props.danger
            ? 'text-foreground/80 enabled:hover:bg-destructive/10 enabled:hover:text-destructive'
            : 'text-foreground/80 enabled:hover:bg-accent enabled:hover:text-foreground',
      )}
    >
      {props.children}
    </button>
  );
}

function LinkPopover(props: { editor: Editor; initial: string; className: string; onClose: () => void }) {
  const { editor, onClose } = props;
  const [value, setValue] = useState(props.initial);
  const [invalid, setInvalid] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.focus({ preventScroll: true });
    input.select();
  }, []);

  const apply = () => {
    const href = normalizeHref(value);
    if (href === null) {
      setInvalid(true);
      return;
    }
    if (href === '') {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
    } else if (editor.state.selection.empty && !editor.isActive('link')) {
      // Nothing selected: insert the address itself as the link text.
      editor
        .chain()
        .focus()
        .insertContent({ type: 'text', text: value.trim(), marks: [{ type: 'link', attrs: { href } }] })
        .run();
    } else {
      editor.chain().focus().extendMarkRange('link').setLink({ href }).run();
    }
    onClose();
  };

  const remove = () => {
    editor.chain().focus().extendMarkRange('link').unsetLink().run();
    onClose();
  };

  return (
    <div className={cx(props.className, 'flex items-center gap-1')}>
      <input
        ref={inputRef}
        type="text"
        inputMode="url"
        spellCheck={false}
        autoComplete="off"
        placeholder="Paste or type a link…"
        aria-label="Link URL"
        aria-invalid={invalid || undefined}
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setInvalid(false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            apply();
          }
        }}
        className={cx(
          'h-8 w-[220px] rounded-md border bg-transparent px-2 text-[13px] text-foreground outline-none placeholder:text-muted-foreground',
          invalid ? 'border-destructive' : 'border-border focus:border-primary',
        )}
      />
      <ToolButton title="Apply link" onClick={apply}>
        <Check size={16} />
      </ToolButton>
      {props.initial && (
        <ToolButton title="Remove link" danger onClick={remove}>
          <Unlink size={16} />
        </ToolButton>
      )}
    </div>
  );
}
