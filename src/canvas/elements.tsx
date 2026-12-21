import { memo, useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react';
import type { ComponentEl, ConnectorEl, DrawEl, El, FrameEl, Head, ImageEl, Pt, ShapeEl, StickyEl, TextEl } from '@/types';
import { currentBoard, getBoard, playbackRole, useElement, useStore } from '@/store';
import { connectorSlots, drawPath, resolveConnector, shapePath } from '@/lib/geometry';
import { fillOf, onFill, stickyBg, strokeOf } from '@/lib/colors';
import { CATALOG_BY_ID } from '@/library/catalog';
import { BrandLogo, logoSize, logoTile } from '@/library/BrandLogo';
import { useBrand } from '@/library/brands';
import { RichTextEditor, isDocEmpty, renderDocHTML } from '@/richtext';
import { cn } from '@/lib/utils';
import { Box, Lock } from 'lucide-react';

const PLAINTEXT =
  typeof document !== 'undefined' &&
  (() => {
    const d = document.createElement('div');
    d.setAttribute('contenteditable', 'plaintext-only');
    return d.contentEditable === 'plaintext-only';
  })();

function dashOf(style: string, sw: number): string | undefined {
  if (style === 'dashed') return `${sw * 3.5} ${sw * 2.8}`;
  if (style === 'dotted') return `0.1 ${sw * 2.4}`;
  return undefined;
}

/** Plain-text label that turns into an inline editor while `editing`. */
function Label({
  id, text, editing, style, className, singleLine, placeholder,
}: { id: string; text: string; editing: boolean; style?: CSSProperties; className?: string; singleLine?: boolean; placeholder?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!editing) return;
    const node = ref.current;
    if (!node) return;
    node.textContent = text;
    node.focus({ preventScroll: true });
    const range = document.createRange();
    range.selectNodeContents(node);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    useStore.getState().beginGesture();
    return () => useStore.getState().endGesture();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  if (!editing) {
    if (!text && !placeholder) return null;
    return (
      <div className={cn('fr-label', className)} style={{ pointerEvents: text ? 'auto' : 'none', opacity: text ? undefined : 0.45, ...style }}>
        {text || placeholder}
      </div>
    );
  }
  const finish = () => useStore.getState().setEditing(null);
  return (
    <div
      ref={ref}
      className={cn('fr-label fr-editing', className)}
      style={{ pointerEvents: 'auto', minWidth: 12, ...style }}
      contentEditable={PLAINTEXT ? 'plaintext-only' : true}
      suppressContentEditableWarning
      spellCheck={false}
      onInput={(e) => {
        const raw = (e.currentTarget.innerText ?? '').replace(/\n$/, '');
        useStore.getState().patchSilent(id, { text: singleLine ? raw.replace(/\n/g, ' ') : raw });
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape' || e.key === 'Tab' || (e.key === 'Enter' && (singleLine || e.metaKey || e.ctrlKey))) {
          e.preventDefault();
          finish();
        }
      }}
      onKeyUp={(e) => e.stopPropagation()}
      onPaste={(e) => {
        e.stopPropagation();
        if (PLAINTEXT) return;
        e.preventDefault();
        document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
      }}
      onCopy={(e) => e.stopPropagation()}
      onCut={(e) => e.stopPropagation()}
    />
  );
}

/** Grow an element's stored height when its content needs more room. */
function useAutoGrow(ref: React.RefObject<HTMLElement | null>, id: string, extra: number) {
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const check = () => {
      const el = getBoard().elements[id];
      const need = Math.ceil(node.offsetHeight + extra);
      if (el && need > el.h + 0.5) useStore.getState().patchSilent(id, { h: need });
    };
    const ro = new ResizeObserver(check);
    ro.observe(node);
    return () => ro.disconnect();
  }, [id, extra, ref]);
}

function ShapeView({ el, editing }: { el: ShapeEl; editing: boolean }) {
  const stroke = strokeOf(el.color);
  const d = shapePath(el.shape, el.w, el.h);
  const padX = el.shape === 'diamond' ? el.w * 0.2 : el.shape === 'ellipse' ? el.w * 0.12 : el.shape === 'rect' ? 10 : 22;
  const padY = el.shape === 'diamond' ? el.h * 0.2 : el.shape === 'ellipse' ? el.h * 0.12 : 6;
  const inner = useRef<HTMLDivElement>(null);
  useAutoGrow(inner, el.id, padY * 2 + 4);
  const ry = Math.min(el.h * 0.15, 14);
  return (
    <>
      <svg width={el.w} height={el.h} style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
        <path
          d={d} fill={fillOf(el.color, el.fill)} stroke={stroke} strokeWidth={el.strokeWidth} strokeLinejoin="round" strokeLinecap="round"
          strokeDasharray={dashOf(el.strokeStyle, el.strokeWidth)} style={{ pointerEvents: 'all' }}
        />
        {el.shape === 'cylinder' && (
          <path d={`M0 ${ry} A${el.w / 2} ${ry} 0 0 0 ${el.w} ${ry}`} fill="none" stroke={stroke} strokeWidth={el.strokeWidth} />
        )}
        <path d={d} fill="none" stroke="transparent" strokeWidth={14} style={{ pointerEvents: 'stroke' }} />
      </svg>
      <div
        style={{
          position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: `${padY}px ${padX}px`, paddingTop: el.shape === 'cylinder' ? padY + ry : padY,
        }}
      >
        <div ref={inner} style={{ maxWidth: '100%' }}>
          <Label
            id={el.id} text={el.text} editing={editing}
            style={{
              fontSize: el.fontSize, fontWeight: 500,
              color: el.fill === 'solid' ? onFill(el.color, el.fill) : `color-mix(in srgb, ${stroke} 62%, var(--foreground))`,
            }}
          />
        </div>
      </div>
    </>
  );
}

function StickyView({ el, editing }: { el: StickyEl; editing: boolean }) {
  const inner = useRef<HTMLDivElement>(null);
  useAutoGrow(inner, el.id, 32);
  return (
    <div
      style={{
        position: 'absolute', inset: 0, background: stickyBg(el.color), borderRadius: 4, pointerEvents: 'auto',
        boxShadow: '0 1px 2px rgb(0 0 0 / 0.08), 0 6px 14px -6px rgb(0 0 0 / 0.22)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
      }}
    >
      <div ref={inner} style={{ maxWidth: '100%' }}>
        <Label id={el.id} text={el.text} editing={editing} placeholder="Note" style={{ fontSize: el.fontSize, fontWeight: 500, color: 'var(--foreground)' }} />
      </div>
    </div>
  );
}

function TextView({ el, editing }: { el: TextEl; editing: boolean }) {
  const ref = useRef<HTMLDivElement>(null);

  // keep the stored size in sync with the rendered size
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const sync = () => {
      const cur = getBoard().elements[el.id] as TextEl | undefined;
      if (!cur) return;
      const w = node.offsetWidth, h = node.offsetHeight;
      const patch: Record<string, number> = {};
      if (cur.autoWidth && Math.abs(cur.w - w) > 0.5) patch.w = w;
      if (Math.abs(cur.h - h) > 0.5) patch.h = h;
      if (Object.keys(patch).length) useStore.getState().patchSilent(el.id, patch);
    };
    const ro = new ResizeObserver(sync);
    ro.observe(node);
    return () => ro.disconnect();
  }, [el.id]);

  useEffect(() => {
    if (!editing) return;
    useStore.getState().beginGesture();
    return () => {
      const s = useStore.getState();
      const cur = currentBoard(s).elements[el.id] as TextEl | undefined;
      if (cur && isDocEmpty(cur.doc)) s.deleteElements([el.id]);
      s.endGesture();
    };
  }, [editing, el.id]);

  return (
    <div
      ref={ref}
      className={editing ? 'fr-editing' : undefined}
      style={{
        width: el.autoWidth ? 'max-content' : el.w, maxWidth: el.autoWidth ? 620 : undefined, minWidth: 12,
        color: strokeOf(el.color), fontSize: el.fontSize, pointerEvents: 'auto',
      }}
    >
      {editing ? (
        <RichTextEditor
          doc={el.doc}
          onChange={(doc) => useStore.getState().patchSilent(el.id, { doc })}
          onExit={() => useStore.getState().setEditing(null)}
        />
      ) : (
        <div className="fr-rt" dangerouslySetInnerHTML={{ __html: renderDocHTML(el.doc) }} />
      )}
    </div>
  );
}

function DrawView({ el }: { el: DrawEl }) {
  const d = drawPath(el.points);
  return (
    <svg width={Math.max(el.w, 1)} height={Math.max(el.h, 1)} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}>
      <path d={d} fill="none" stroke={strokeOf(el.color)} strokeWidth={el.strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      <path d={d} fill="none" stroke="transparent" strokeWidth={Math.max(14, el.strokeWidth + 8)} strokeLinecap="round" style={{ pointerEvents: 'stroke' }} />
    </svg>
  );
}

function headPath(head: Head, p: Pt, angle: number, sw: number): { d: string; filled: boolean } | null {
  if (head === 'none') return null;
  const len = 7 + sw * 2.2;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const tip = { x: p.x + cos * sw * 0.6, y: p.y + sin * sw * 0.6 };
  if (head === 'dot') {
    const r = 2.5 + sw;
    return { d: `M${p.x - r} ${p.y} a${r} ${r} 0 1 0 ${r * 2} 0 a${r} ${r} 0 1 0 ${-r * 2} 0 Z`, filled: true };
  }
  const bx = tip.x - cos * len, by = tip.y - sin * len;
  const wing = len * (head === 'triangle' ? 0.42 : 0.5);
  const l = { x: bx - sin * wing, y: by + cos * wing }, r = { x: bx + sin * wing, y: by - cos * wing };
  if (head === 'triangle') return { d: `M${tip.x} ${tip.y} L${l.x} ${l.y} L${r.x} ${r.y} Z`, filled: true };
  return { d: `M${l.x} ${l.y} L${tip.x} ${tip.y} L${r.x} ${r.y}`, filled: false };
}

function ConnectorView({ el, editing }: { el: ConnectorEl; editing: boolean }) {
  const a = useStore((s) => (el.from.bind ? currentBoard(s).elements[el.from.bind] : undefined));
  const b = useStore((s) => (el.to.bind ? currentBoard(s).elements[el.to.bind] : undefined));
  const map: Record<string, El> = {};
  if (a) map[a.id] = a;
  if (b) map[b.id] = b;
  // fan-out offsets depend on sibling connectors; a string keeps the subscription cheap to compare
  const slotKey = useStore((s) => {
    const sl = connectorSlots(currentBoard(s).elements)[el.id];
    return sl ? `${sl[0]},${sl[1]}` : '0,0';
  });
  const [s0, s1] = slotKey.split(',').map(Number);
  const r = resolveConnector(el, map, [s0, s1]);
  const stroke = strokeOf(el.color);
  const start = headPath(el.startHead, r.p1, r.startAngle, el.strokeWidth);
  const end = headPath(el.endHead, r.p2, r.endAngle, el.strokeWidth);
  return (
    <>
      <svg width={1} height={1} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}>
        <path d={r.d} fill="none" stroke="transparent" strokeWidth={Math.max(16, el.strokeWidth + 12)} style={{ pointerEvents: 'stroke' }} />
        <path
          className="fr-conn-line" d={r.d} fill="none" stroke={stroke} strokeWidth={el.strokeWidth} strokeLinecap="round" strokeLinejoin="round"
          strokeDasharray={dashOf(el.strokeStyle, el.strokeWidth)}
        />
        {[start, end].map((h, i) => h && (
          <path key={i} d={h.d} fill={h.filled ? stroke : 'none'} stroke={stroke} strokeWidth={h.filled ? 1 : el.strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
        ))}
      </svg>
      {(el.text || editing) && (
        <div style={{ position: 'absolute', left: r.mid.x, top: r.mid.y, transform: 'translate(-50%, -50%)', width: 'max-content', maxWidth: 220 }}>
          <Label
            id={el.id} text={el.text} editing={editing} singleLine
            style={{
              fontSize: 12.5, fontWeight: 500, color: `color-mix(in srgb, ${stroke} 70%, var(--foreground))`,
              background: 'var(--canvas)', padding: '1px 6px', borderRadius: 6,
            }}
          />
        </div>
      )}
    </>
  );
}

function ImageView({ el }: { el: ImageEl }) {
  return (
    <img
      src={el.src} alt="" draggable={false}
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'fill', borderRadius: 6, pointerEvents: 'auto' }}
    />
  );
}

function FrameView({ el, editing }: { el: FrameEl; editing: boolean }) {
  const stroke = strokeOf(el.color);
  return (
    <>
      <svg width={el.w} height={el.h} style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
        <rect
          width={el.w} height={el.h} rx={14} fill={`color-mix(in srgb, ${stroke} 5%, transparent)`}
          stroke={`color-mix(in srgb, ${stroke} 45%, transparent)`} strokeWidth={1.5}
        />
        <rect width={el.w} height={el.h} rx={14} fill="none" stroke="transparent" strokeWidth={14} style={{ pointerEvents: 'stroke' }} />
      </svg>
      <div style={{ position: 'absolute', left: 4, bottom: '100%', marginBottom: 6, width: 'max-content', maxWidth: Math.max(el.w, 120) }}>
        <Label
          id={el.id} text={el.text} editing={editing} singleLine placeholder="Section"
          style={{ fontSize: 13, fontWeight: 600, textAlign: 'left', color: `color-mix(in srgb, ${stroke} 75%, var(--foreground))`, pointerEvents: 'auto' }}
        />
      </div>
    </>
  );
}

/** Icon-only components draw just their logo; a label, when given, sits underneath. */
function ComponentIconView({ el, editing }: { el: ComponentEl; editing: boolean }) {
  const item = CATALOG_BY_ID[el.kind];
  const Icon = item?.icon ?? Box;
  const brand = useBrand(el.icon);
  const side = Math.min(el.w, el.h);
  return (
    <>
      <div
        style={{
          position: 'absolute', inset: 0, pointerEvents: 'auto', display: 'grid', placeItems: 'center',
          borderRadius: Math.min(16, side * 0.25), background: brand?.glyph.tile ?? '#fff',
          boxShadow: '0 0 0 1px rgb(0 0 0 / 0.08), 0 1px 2px rgb(0 0 0 / 0.06), 0 6px 14px -6px rgb(0 0 0 / 0.18)',
        }}
      >
        {brand
          ? <BrandLogo glyph={brand.glyph} size={logoSize(brand.glyph, side) * 0.92} />
          : <Icon size={side * 0.5} strokeWidth={1.6} color={strokeOf(el.color)} />}
      </div>
      {(el.text || el.sub || editing) && (
        <div
          style={{
            position: 'absolute', top: '100%', left: '50%', transform: 'translateX(-50%)', marginTop: 8,
            width: 'max-content', maxWidth: Math.max(el.w * 2.5, 160), textAlign: 'center', pointerEvents: 'none',
          }}
        >
          <Label
            id={el.id} text={el.text} editing={editing}
            style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.25, textAlign: 'center', color: 'var(--foreground)', pointerEvents: 'auto' }}
          />
          {el.sub && (
            <div style={{ fontSize: 11.5, lineHeight: 1.3, marginTop: 1, color: 'var(--muted-foreground)', overflowWrap: 'anywhere' }}>{el.sub}</div>
          )}
        </div>
      )}
    </>
  );
}

function ComponentView(props: { el: ComponentEl; editing: boolean }) {
  return props.el.variant === 'icon' ? <ComponentIconView {...props} /> : <ComponentCardView {...props} />;
}

function ComponentCardView({ el, editing }: { el: ComponentEl; editing: boolean }) {
  const item = CATALOG_BY_ID[el.kind];
  const Icon = item?.icon ?? Box;
  const brand = useBrand(el.icon);
  const stroke = strokeOf(el.color);
  const solid = el.fill === 'solid';
  const fg = onFill(el.color, el.fill);
  const tile = el.variant === 'tile';
  const inner = useRef<HTMLDivElement>(null);
  useAutoGrow(inner, el.id, 4);
  return (
    <div
      style={{
        position: 'absolute', inset: 0, pointerEvents: 'auto', borderRadius: 12,
        border: `1.5px solid ${el.fill === 'none' ? stroke : `color-mix(in srgb, ${stroke} ${solid ? 100 : 55}%, transparent)`}`,
        background: el.fill === 'none' ? 'var(--canvas)' : fillOf(el.color, el.fill),
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}
    >
      <div
        ref={inner}
        style={{
          display: 'flex', flexDirection: tile ? 'column' : 'row', alignItems: 'center', gap: tile ? 6 : 10,
          padding: tile ? '10px 8px' : '8px 12px', width: '100%', boxSizing: 'border-box',
        }}
      >
        <div
          style={{
            flex: 'none', width: tile ? 36 : 32, height: tile ? 36 : 32, borderRadius: 9, display: 'grid', placeItems: 'center',
            ...(brand
              ? logoTile(brand.glyph)
              : { background: solid ? 'rgb(255 255 255 / 0.18)' : `color-mix(in srgb, ${stroke} 16%, var(--canvas))`, color: solid ? fg : stroke }),
          }}
        >
          {brand ? <BrandLogo glyph={brand.glyph} size={logoSize(brand.glyph, tile ? 34 : 31)} /> : <Icon size={tile ? 20 : 18} strokeWidth={1.8} />}
        </div>
        <div style={{ minWidth: 0, flex: tile ? 'none' : 1, maxWidth: '100%' }}>
          <Label
            id={el.id} text={el.text} editing={editing}
            style={{ fontSize: 13.5, fontWeight: 600, lineHeight: 1.25, textAlign: tile ? 'center' : 'left', color: fg }}
          />
          {el.sub && (
            <div
              style={{
                fontSize: 11.5, lineHeight: 1.3, marginTop: 1, textAlign: tile ? 'center' : 'left', overflowWrap: 'anywhere',
                color: solid ? fg : 'var(--muted-foreground)', opacity: solid ? 0.8 : 1,
              }}
            >
              {el.sub}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export const ElementView = memo(function ElementView({ id }: { id: string }) {
  const el = useElement(id);
  const editing = useStore((s) => s.editingId === id);
  const role = useStore((s) => playbackRole(s, id));
  const selectedLocked = useStore((s) => !!el?.locked && s.selection.includes(id));
  if (!el) return null;
  const isConn = el.type === 'connector';
  const isText = el.type === 'text';
  const style: CSSProperties = isConn
    ? { left: 0, top: 0, width: 0, height: 0, pointerEvents: 'none' }
    : { left: el.x, top: el.y, width: isText ? undefined : el.w, height: isText ? undefined : el.h, pointerEvents: 'none' };
  if (el.opacity != null && el.opacity < 1) style.opacity = el.opacity;
  return (
    <div className="fr-el" data-el-id={id} data-el-type={el.type} data-role={role ?? undefined} style={style}>
      {el.type === 'shape' && <ShapeView el={el} editing={editing} />}
      {el.type === 'text' && <TextView el={el} editing={editing} />}
      {el.type === 'sticky' && <StickyView el={el} editing={editing} />}
      {el.type === 'draw' && <DrawView el={el} />}
      {el.type === 'connector' && <ConnectorView el={el} editing={editing} />}
      {el.type === 'image' && <ImageView el={el} />}
      {el.type === 'frame' && <FrameView el={el} editing={editing} />}
      {el.type === 'component' && <ComponentView el={el} editing={editing} />}
      {selectedLocked && !isConn && (
        <div data-export-ignore style={{ position: 'absolute', right: -6, top: -6, color: 'var(--sel)', background: 'var(--background)', borderRadius: 6, padding: 2, border: '1px solid var(--border)' }}>
          <Lock size={11} />
        </div>
      )}
    </div>
  );
});
