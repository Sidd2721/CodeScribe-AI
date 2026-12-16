import { el } from './_dom.js';
import { Button } from './Button.js';

export function Dialog({
  title = 'Confirm action',
  message = '',
  confirmText = 'DELETE',
  confirmLabel = 'Confirm',
  open = true,
  onConfirm = null,
  onCancel = null,
} = {}) {
  const backdrop = el('div', { className: 'cs-dialog-backdrop', hidden: !open });
  const input = el('input', {
    type: 'text',
    className: 'cs-input mono',
    placeholder: `Type ${confirmText} to confirm`,
    'aria-label': `Type ${confirmText} to confirm`,
  });
  const confirmBtn = Button({ label: confirmLabel, variant: 'danger', disabled: true });
  const cancelBtn = Button({ label: 'Cancel', variant: 'ghost', onClick: () => {
    backdrop.hidden = true;
    if (typeof onCancel === 'function') onCancel();
  } });

  input.addEventListener('input', () => {
    confirmBtn.disabled = input.value.trim() !== confirmText;
  });
  confirmBtn.addEventListener('click', () => {
    if (input.value.trim() !== confirmText) return;
    backdrop.hidden = true;
    if (typeof onConfirm === 'function') onConfirm();
  });

  const dialog = el('div', { className: 'cs-dialog', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': title }, [
    el('h3', { className: 'cs-card-title' }, title),
    el('p', { className: 'secondary' }, message),
    input,
    el('div', { className: 'cs-tabs' }, [cancelBtn, confirmBtn]),
  ]);
  backdrop.appendChild(dialog);
  return backdrop;
}
