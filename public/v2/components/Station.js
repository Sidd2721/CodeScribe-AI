import { el } from './_dom.js';

export function Station({ name = '', lineIndex = 1, active = false, onClick = null } = {}) {
  const dot = el('span', { className: 'cs-station-dot', 'aria-hidden': 'true' });
  dot.style.setProperty('border-color', `var(--cs-line-${Math.max(1, Math.min(8, lineIndex))})`);

  const btn = el('button', {
    type: 'button',
    className: 'cs-station-btn',
    'aria-current': active ? 'true' : null,
  }, [dot, name]);

  if (typeof onClick === 'function') btn.addEventListener('click', onClick);
  return btn;
}
