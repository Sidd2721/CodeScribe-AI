import { el } from './_dom.js';

export function GlossaryTerm({ term, definition, open = false } = {}) {
  const tipId = `tip_${Math.random().toString(36).slice(2, 8)}`;
  const tip = el('div', { id: tipId, role: 'tooltip', className: 'cs-tooltip', hidden: !open }, definition);
  const trigger = el('button', {
    type: 'button',
    className: 'cs-glossary-trigger',
    'aria-describedby': tipId,
    'aria-expanded': open ? 'true' : 'false',
  }, term);

  const toggle = (next) => {
    tip.hidden = !next;
    trigger.setAttribute('aria-expanded', next ? 'true' : 'false');
  };
  trigger.addEventListener('click', () => toggle(tip.hidden));
  trigger.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') toggle(false);
  });

  return el('span', { className: 'cs-glossary-wrap' }, [trigger, tip]);
}
