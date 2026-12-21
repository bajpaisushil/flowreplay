import { useId, useMemo, type CSSProperties } from 'react';
import type { BrandGlyph } from './brands';

/** Gradient and clip-path ids inside a logo must be unique on the page, or a second copy can render blank. */
function scopeIds(body: string, suffix: string): string {
  if (!body.includes('id="')) return body;
  let out = body;
  for (const [, id] of body.matchAll(/\sid="([^"]+)"/g)) {
    const esc = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out
      .replace(new RegExp(`id="${esc}"`, 'g'), `id="${id}-${suffix}"`)
      .replace(new RegExp(`#${esc}(?=[)"'])`, 'g'), `#${id}-${suffix}`);
  }
  return out;
}

/** A brand logo drawn inline (so PNG/SVG export keeps it), fitted into a `size` square. */
export function BrandLogo({ glyph, size, style }: { glyph: BrandGlyph; size: number; style?: CSSProperties }) {
  const suffix = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const html = useMemo(() => scopeIds(glyph.body, suffix), [glyph, suffix]);
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${glyph.w} ${glyph.h}`}
      aria-hidden="true"
      style={{ flex: 'none', display: 'block', color: glyph.color ?? '#1f2328', ...style }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

/** Logos are drawn for light backgrounds, so they sit on a white tile in both themes. */
export const LOGO_TILE: CSSProperties = {
  background: '#fff',
  boxShadow: 'inset 0 0 0 1px rgb(0 0 0 / 0.08)',
};
