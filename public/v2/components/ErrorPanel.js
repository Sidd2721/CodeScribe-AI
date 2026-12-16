import { el } from './_dom.js';
import { Button } from './Button.js';

export function ErrorPanel({
  title = 'Something went wrong',
  detail = '',
  requestId = '',
  onRetry = null,
} = {}) {
  return el('div', { className: 'cs-error-panel', role: 'alert' }, [
    el('strong', {}, title),
    detail ? el('p', { className: 'secondary' }, detail) : null,
    requestId ? el('span', { className: 'cs-chip mono' }, `request_id: ${requestId}`) : null,
    typeof onRetry === 'function' ? Button({ label: 'Try again', variant: 'danger', onClick: onRetry }) : null,
  ]);
}
