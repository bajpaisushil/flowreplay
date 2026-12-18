import type { CSSProperties } from 'react';
import type { ConnectorEl, El, Rect } from '@/types';
import { useBoard, useStore } from '@/store';
import { BINDABLE, boundsOf, rectOf, resolveConnector } from '@/lib/geometry';

const CURSORS: Record<string, string> = {
  nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize', n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize',
};

const iz = (px: number) => `calc(${px}px * var(--iz))`;

function outline(r: Rect, weight = 1.5, extra: CSSProperties = {}): CSSProperties {
  return {
    position: 'absolute', left: r.x, top: r.y, width: r.w, height: r.h, pointerEvents: 'none',
    boxShadow: `0 0 0 ${iz(weight)} var(--sel)`, borderRadius: iz(2), ...extra,
  };
}

export function Overlay({ marquee, bindHover }: { marquee: Rect | null; bindHover: string | null }) {
  const board = useBoard();
  const selection = useStore((s) => s.selection);
  const editingId = useStore((s) => s.editingId);
  const tool = useStore((s) => s.tool);
  const playback = useStore((s) => s.playback);
  if (playback) return null;

  const els = selection.map((id) => board.elements[id]).filter(Boolean) as El[];
  const boxed = els.filter((e) => e.type !== 'connector');
  const conns = els.filter((e) => e.type === 'connector') as ConnectorEl[];
  const box = boxed.length ? boundsOf(boxed.map((e) => e.id), board.elements) : null;
  const single = els.length === 1 ? els[0] : null;
  const canResize = !!box && !editingId && tool === 'select' && boxed.some((e) => !e.locked);
  const textOnly = boxed.length > 0 && boxed.every((e) => e.type === 'text');
  const handles = textOnly ? ['e', 'w'] : ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
  const showPorts = !!single && BINDABLE.has(single.type) && !editingId && tool === 'select' && !single.locked;
  const hover = bindHover ? board.elements[bindHover] : null;

  const pos = (h: string, r: Rect) => ({
    left: h.includes('w') ? r.x : h.includes('e') ? r.x + r.w : r.x + r.w / 2,
    top: h.includes('n') ? r.y : h.includes('s') ? r.y + r.h : r.y + r.h / 2,
  });

  return (
    <div data-export-ignore style={{ position: 'absolute', left: 0, top: 0, width: 0, height: 0, pointerEvents: 'none' }}>
      {boxed.length > 1 && boxed.map((e) => <div key={e.id} style={outline(rectOf(e), 1, { opacity: 0.55 })} />)}
      {box && <div style={outline(box, 1.5)} />}

      {conns.map((c) => {
        const r = resolveConnector(c, board.elements);
        return (
          <svg key={c.id} width={1} height={1} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none' }}>
            <path d={r.d} fill="none" stroke="var(--sel)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" opacity={0.7} />
          </svg>
        );
      })}
      {single?.type === 'connector' && !editingId && tool === 'select' && !single.locked && (() => {
        const r = resolveConnector(single, board.elements);
        return (['from', 'to'] as const).map((end) => {
          const p = end === 'from' ? r.p1 : r.p2;
          return (
            <div
              key={end} className="fr-handle round" data-handle={end} data-of={single.id}
              style={{ left: p.x, top: p.y, transform: 'scale(var(--iz))', cursor: 'move' }}
            />
          );
        });
      })()}

      {canResize && box && handles.map((h) => (
        <div key={h} className="fr-handle" data-handle={h} style={{ ...pos(h, box), transform: 'scale(var(--iz))', cursor: CURSORS[h] }} />
      ))}

      {showPorts && single && (['t', 'r', 'b', 'l'] as const).map((side) => {
        const r = rectOf(single);
        const p = {
          t: { left: r.x + r.w / 2, top: r.y, tx: '0px', ty: iz(-22) },
          b: { left: r.x + r.w / 2, top: r.y + r.h, tx: '0px', ty: iz(22) },
          l: { left: r.x, top: r.y + r.h / 2, tx: iz(-22), ty: '0px' },
          r: { left: r.x + r.w, top: r.y + r.h / 2, tx: iz(22), ty: '0px' },
        }[side];
        return (
          <div
            key={side} className="fr-port" data-handle="port" data-of={single.id} data-side={side}
            title="Drag to connect · click to add a connected copy"
            style={{ left: p.left, top: p.top, transform: `translate(${p.tx}, ${p.ty}) scale(var(--iz))` }}
          />
        );
      })}

      {hover && (
        <div style={outline({ x: hover.x - 3, y: hover.y - 3, w: hover.w + 6, h: hover.h + 6 }, 2, { borderRadius: 12, background: 'color-mix(in srgb, var(--sel) 8%, transparent)' })} />
      )}

      {marquee && (
        <div
          style={{
            position: 'absolute', left: marquee.x, top: marquee.y, width: marquee.w, height: marquee.h,
            background: 'color-mix(in srgb, var(--sel) 10%, transparent)', boxShadow: `0 0 0 ${iz(1)} var(--sel)`,
          }}
        />
      )}
    </div>
  );
}
