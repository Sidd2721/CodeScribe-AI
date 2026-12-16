import { el } from './_dom.js';

export function Skeleton({ width = '100%', height = '16px', label = 'Loading' } = {}) {
  const node = el('span', { className: 'cs-skeleton', role: 'status', 'aria-label': label });
  node.style.setProperty('width', width);
  node.style.setProperty('height', height);
  return node;
}
