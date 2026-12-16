import { el } from './_dom.js';

export function Toast({ message = '', tone = 'neutral', onDismiss = null } = {}) {
  const classes = ['cs-toast'];
  if (tone !== 'neutral') classes.push(`cs-toast-${tone}`);

  const dismissBtn = el('button', { type: 'button', className: 'cs-btn cs-btn-ghost', 'aria-label': 'Dismiss' }, 'Dismiss');
  const node = el('div', { className: classes.join(' '), role: tone === 'danger' ? 'alert' : 'status' }, [
    el('span', {}, message),
    dismissBtn,
  ]);
  dismissBtn.addEventListener('click', () => {
    node.hidden = true;
    if (typeof onDismiss === 'function') onDismiss();
  });
  return node;
}
