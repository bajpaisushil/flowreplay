import type { Color, FillStyle } from '@/types';

const isHex = (c: Color) => c.startsWith('#');

/** CSS colour for strokes, text and icons. */
export function strokeOf(c: Color): string {
  return isHex(c) ? c : `var(--c-${c})`;
}

/** CSS fill for a colour + fill style. */
export function fillOf(c: Color, fill: FillStyle): string {
  if (fill === 'none') return 'transparent';
  if (fill === 'solid') return isHex(c) ? c : `var(--c-${c}-solid)`;
  return isHex(c) ? `color-mix(in srgb, ${c} 16%, var(--canvas))` : `var(--c-${c}-tint)`;
}

/** Text colour that reads on top of fillOf(c, fill). */
export function onFill(c: Color, fill: FillStyle): string {
  if (fill === 'solid') return isHex(c) ? '#ffffff' : `var(--c-${c}-on)`;
  return 'var(--foreground)';
}

export function stickyBg(c: Color): string {
  return `color-mix(in srgb, ${isHex(c) ? c : `var(--c-${c}-solid)`} 30%, var(--canvas))`;
}

export const COLOR_NAMES: Record<string, string> = {
  ink: 'Ink', gray: 'Gray', red: 'Red', orange: 'Orange', amber: 'Amber', green: 'Green', teal: 'Teal', blue: 'Blue', violet: 'Violet', pink: 'Pink',
};
