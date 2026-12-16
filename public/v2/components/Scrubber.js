import { el } from './_dom.js';

export function Scrubber({ min = 0, max = 5, value = 0, label = 'Step', onChange = null } = {}) {
  const readOut = el('span', { className: 'cs-chip mono' }, `${value} / ${max}`);
  const range = el('input', {
    type: 'range',
    min: String(min),
    max: String(max),
    value: String(value),
    'aria-label': label,
  });

  range.addEventListener('input', () => {
    readOut.textContent = `${range.value} / ${max}`;
    if (typeof onChange === 'function') onChange(Number(range.value));
  });

  return el('div', { className: 'cs-scrubber' }, [
    el('label', { className: 'mono' }, label),
    range,
    readOut,
  ]);
}
