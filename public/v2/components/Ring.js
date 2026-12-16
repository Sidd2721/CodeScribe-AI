import { el, svgEl } from './_dom.js';

export function Ring({ value = 0, max = 100, size = 44, label = '' } = {}) {
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  const r = (size - 6) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - pct);

  const svg = svgEl('svg', { width: size, height: size, viewBox: `0 0 ${size} ${size}`, 'aria-hidden': 'true' }, [
    svgEl('circle', { class: 'cs-ring-track', cx: size / 2, cy: size / 2, r, 'stroke-width': 4 }),
    svgEl('circle', {
      class: 'cs-ring-fill',
      cx: size / 2,
      cy: size / 2,
      r,
      'stroke-width': 4,
      'stroke-dasharray': circ.toFixed(2),
      'stroke-dashoffset': offset.toFixed(2),
      transform: `rotate(-90 ${size / 2} ${size / 2})`,
    }),
  ]);

  return el('div', { className: 'cs-ring', role: 'progressbar', 'aria-valuenow': value, 'aria-valuemax': max }, [
    svg,
    label ? el('span', { className: 'mono' }, label) : null,
  ]);
}
