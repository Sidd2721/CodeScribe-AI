import { el, svgEl } from './_dom.js';

export function MiniMap({ width = 140, height = 84, viewport = { x: 20, y: 14, w: 60, h: 40 } } = {}) {
  const svg = svgEl('svg', { width, height, viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': 'Map overview' }, [
    svgEl('rect', {
      x: viewport.x,
      y: viewport.y,
      width: viewport.w,
      height: viewport.h,
      rx: 3,
      fill: 'var(--cs-accent-tint)',
      stroke: 'var(--cs-accent)',
      'stroke-width': 1.5,
    }),
  ]);
  return el('div', { className: 'cs-minimap' }, [svg]);
}
