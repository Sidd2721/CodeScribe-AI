import { el } from './_dom.js';

export function Card({ title = '', body = null, actions = null, error = false } = {}) {
  const card = el('section', { className: `cs-card${error ? ' is-error' : ''}` });
  if (title || actions) {
    const header = el('div', { className: 'cs-card-header' }, [
      title ? el('h3', { className: 'cs-card-title' }, title) : null,
      actions || null,
    ]);
    card.appendChild(header);
  }
  const bodyEl = el('div', { className: 'cs-card-body' }, body ? [body] : []);
  card.appendChild(bodyEl);
  return card;
}
