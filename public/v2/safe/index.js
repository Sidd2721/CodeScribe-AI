// Safe HTML/SVG/Markdown/Mermaid helpers for CodeScribe v2.
// Never uses setAttribute('style'); enforces strict Mermaid mode and DOMPurify sanitization.

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

export function sanitizeHtml(html, options = {}) {
  const raw = String(html ?? '');
  if (typeof window !== 'undefined' && window.DOMPurify?.sanitize) {
    return window.DOMPurify.sanitize(raw, options);
  }
  return escapeHtml(raw);
}

export function sanitizeSvg(svg) {
  const raw = String(svg ?? '');
  if (typeof window !== 'undefined' && window.DOMPurify?.sanitize) {
    return window.DOMPurify.sanitize(raw, {
      USE_PROFILES: { svg: true, svgFilters: true },
      ADD_TAGS: ['foreignObject'],
    });
  }
  return '';
}

export function renderMarkdownInto(targetEl, rawMarkdown) {
  if (!targetEl) return;
  const text = String(rawMarkdown ?? '');
  if (typeof window !== 'undefined' && window.marked?.parse && window.DOMPurify?.sanitize) {
    const parsed = window.marked.parse(text, { breaks: true });
    targetEl.innerHTML = sanitizeHtml(parsed);
    return;
  }
  targetEl.textContent = text;
}

let lastMermaidTheme = null;

export function initMermaid(theme = 'light', themeVariables = undefined) {
  if (typeof window === 'undefined' || !window.mermaid?.initialize) return false;
  const mmdTheme = theme === 'dark' ? 'dark' : 'base';
  if (lastMermaidTheme === mmdTheme && !themeVariables) return true;
  window.mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: mmdTheme,
    ...(themeVariables ? { themeVariables } : {}),
  });
  lastMermaidTheme = mmdTheme;
  return true;
}

export async function renderMermaidSvg(renderId, definition, options = {}) {
  if (typeof window === 'undefined' || !window.mermaid?.render) {
    throw new Error('Mermaid library not loaded');
  }
  initMermaid(options.theme || 'light', options.themeVariables);
  const { svg } = await window.mermaid.render(renderId, String(definition ?? ''));
  return sanitizeSvg(svg);
}
