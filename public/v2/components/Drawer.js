import { el } from './_dom.js';

export function Drawer({ title = '', body = null, open = true, onClose = null } = {}) {
  const backdrop = el('div', { className: 'cs-drawer-backdrop', hidden: !open });
  const closeBtn = el('button', { type: 'button', className: 'cs-btn cs-btn-ghost', 'aria-label': 'Close drawer' }, 'Close');
  const panel = el('aside', { className: 'cs-drawer', role: 'dialog', 'aria-modal': 'true', 'aria-label': title || 'Details' }, [
    el('div', { className: 'cs-drawer-head' }, [
      el('h3', { className: 'cs-card-title' }, title),
      closeBtn,
    ]),
    el('div', { className: 'cs-drawer-body' }, body ? [body] : []),
  ]);
  backdrop.appendChild(panel);

  const close = () => {
    backdrop.hidden = true;
    if (typeof onClose === 'function') onClose();
  };
  closeBtn.addEventListener('click', close);
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
  return backdrop;
}
