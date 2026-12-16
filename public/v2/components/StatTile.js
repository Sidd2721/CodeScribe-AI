import { el } from './_dom.js';

export function StatTile({ label = '', value = '0', note = '' } = {}) {
  return el('div', { className: 'cs-stat-tile' }, [
    el('span', { className: 'cs-stat-label' }, label),
    el('span', { className: 'cs-stat-value' }, String(value)),
    note ? el('span', { className: 'muted' }, note) : null,
  ]);
}
