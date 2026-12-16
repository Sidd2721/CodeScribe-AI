import { el } from './_dom.js';

export function SegmentedControl({ items = [], value = null, ariaLabel = 'Options', onChange = null } = {}) {
  let current = value ?? items[0]?.value ?? null;
  const group = el('div', { className: 'cs-segmented', role: 'group', 'aria-label': ariaLabel });

  const buttons = items.map((item) => {
    const btn = el('button', {
      type: 'button',
      className: 'cs-seg-btn',
      disabled: Boolean(item.disabled),
      'aria-pressed': item.value === current ? 'true' : 'false',
      'data-testid': item.testId || null,
    }, item.label);

    btn.addEventListener('click', () => {
      if (item.disabled || current === item.value) return;
      current = item.value;
      for (const b of buttons) b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      if (typeof onChange === 'function') onChange(current);
    });
    group.appendChild(btn);
    return btn;
  });

  return group;
}
