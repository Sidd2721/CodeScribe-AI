import { svgEl } from './_dom.js';

export function Track({
  d = 'M 4 12 L 96 12',
  lineIndex = 1,
  ambiguous = false,
  cycle = false,
  width = 100,
  height = 24,
} = {}) {
  const stroke = cycle
    ? 'var(--cs-danger)'
    : `var(--cs-line-${Math.max(1, Math.min(8, lineIndex))})`;

  const attrs = {
    d,
    fill: 'none',
    stroke,
    'stroke-width': 3,
    'stroke-linecap': 'round',
  };
  if (ambiguous) attrs['stroke-dasharray'] = '6 4';

  return svgEl('svg', { width, height, viewBox: `0 0 ${width} ${height}`, 'aria-hidden': 'true' }, [
    svgEl('path', attrs),
  ]);
}
