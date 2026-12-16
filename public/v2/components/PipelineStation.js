import { el } from './_dom.js';

export function PipelineStation({ label = '', status = 'pending', count = '' } = {}) {
  const statusClass = status === 'active'
    ? 'is-active'
    : status === 'done'
      ? 'is-done'
      : status === 'error'
        ? 'is-error'
        : '';

  return el('li', { className: `cs-pipeline-station ${statusClass}`.trim() }, [
    el('span', { className: 'mono' }, label),
    count ? el('span', { className: 'cs-chip mono' }, count) : null,
  ]);
}
