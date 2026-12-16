import { el } from './_dom.js';
import { Button } from './Button.js';

export function EmptyState({ title = 'Nothing here yet', description = '', actionLabel = '', onAction = null } = {}) {
  return el('div', { className: 'cs-empty' }, [
    el('h3', { className: 'cs-card-title' }, title),
    description ? el('p', { className: 'secondary' }, description) : null,
    actionLabel ? Button({ label: actionLabel, variant: 'primary', onClick: onAction }) : null,
  ]);
}
