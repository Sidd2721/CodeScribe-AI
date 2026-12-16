import { el } from './_dom.js';

export function CodeBlock({ code = '', language = 'python', title = '' } = {}) {
  const codeEl = el('code', { className: `language-${language}` }, code);
  const pre = el('pre', {}, [codeEl]);

  if (typeof window !== 'undefined' && window.hljs?.highlightElement) {
    try { window.hljs.highlightElement(codeEl); } catch { /* ignore */ }
  }

  return el('div', { className: 'cs-codeblock' }, [
    title ? el('div', { className: 'cs-codeblock-head' }, title) : null,
    pre,
  ]);
}
