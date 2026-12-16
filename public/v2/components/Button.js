import { el } from './_dom.js';

export function Button({
  label,
  variant = 'secondary',
  disabled = false,
  loading = false,
  pressed = false,
  error = false,
  onClick = null,
  testId = null,
  type = 'button',
} = {}) {
  const classes = ['cs-btn', `cs-btn-${variant}`];
  if (pressed) classes.push('is-pressed');
  if (loading) classes.push('is-loading');
  if (error) classes.push('is-error');

  const children = [];
  if (loading) {
    children.push(el('span', { className: 'cs-spinner', 'aria-hidden': 'true' }));
  }
  children.push(label || 'Action');

  const btn = el('button', {
    type,
    className: classes.join(' '),
    disabled: disabled || loading,
    'aria-busy': loading ? 'true' : null,
    'aria-pressed': pressed ? 'true' : null,
    'data-testid': testId,
  }, children);

  if (typeof onClick === 'function') btn.addEventListener('click', onClick);
  return btn;
}
