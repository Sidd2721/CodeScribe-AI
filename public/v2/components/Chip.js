import { el } from './_dom.js';

export function Chip({
  label,
  tone = 'neutral',
  dashed = false,
  interactive = false,
  onClick = null,
  testId = null,
} = {}) {
  const classes = ['cs-chip'];
  if (tone !== 'neutral') classes.push(`cs-chip-${tone}`);
  if (dashed) classes.push('cs-chip-dashed');

  const node = el(interactive ? 'button' : 'span', {
    type: interactive ? 'button' : null,
    className: classes.join(' '),
    'data-testid': testId,
  }, label || '');

  if (interactive && typeof onClick === 'function') node.addEventListener('click', onClick);
  return node;
}
