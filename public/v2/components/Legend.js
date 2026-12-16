import { el } from './_dom.js';

export function Legend({ items = [] } = {}) {
  return el('div', { className: 'cs-legend', role: 'list', 'aria-label': 'Map legend' },
    items.map((item) => {
      const swatch = el('span', { className: 'cs-legend-swatch', 'aria-hidden': 'true' });
      swatch.style.setProperty('background-color', item.colorVar || 'var(--cs-line-1)');
      return el('div', { className: 'cs-legend-item', role: 'listitem' }, [
        swatch,
        el('span', { className: 'mono' }, item.label || ''),
      ]);
    })
  );
}
