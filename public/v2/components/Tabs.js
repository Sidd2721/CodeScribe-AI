import { el } from './_dom.js';

export function Tabs({ items = [], activeId = null, ariaLabel = 'Tabs', onChange = null } = {}) {
  let current = activeId ?? items[0]?.id ?? null;
  const bar = el('div', { className: 'cs-tabs', role: 'tablist', 'aria-label': ariaLabel });

  const buttons = items.map((item) => {
    const btn = el('button', {
      type: 'button',
      role: 'tab',
      className: 'cs-tab-btn',
      disabled: Boolean(item.disabled),
      'aria-selected': item.id === current ? 'true' : 'false',
      'data-testid': item.testId || null,
    }, item.label);

    btn.addEventListener('click', () => {
      if (item.disabled || current === item.id) return;
      current = item.id;
      for (const b of buttons) b.setAttribute('aria-selected', b === btn ? 'true' : 'false');
      if (typeof onChange === 'function') onChange(current);
    });
    bar.appendChild(btn);
    return btn;
  });

  return bar;
}
