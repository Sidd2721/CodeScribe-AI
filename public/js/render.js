/**
 * Safe rendering helpers: HTML escaping, DOMPurify-sanitized Markdown,
 * strict-mode Mermaid rendering, and highlight.js code highlighting.
 */

let mermaidInitialized = false;

export function escapeHtml(value) {
  const str = String(value ?? "");
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function renderMarkdownSafe(markdownText) {
  const raw = String(markdownText ?? "");
  if (!raw.trim()) return "";
  const html = window.marked ? window.marked.parse(raw) : `<p>${escapeHtml(raw)}</p>`;
  if (window.DOMPurify) {
    return window.DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
  }
  return `<p>${escapeHtml(raw)}</p>`;
}

export async function renderMermaidSafe(container, mermaidCode) {
  if (!container) return;
  const code = String(mermaidCode ?? "").trim();
  if (!code) {
    container.innerHTML = "<p>No diagram available.</p>";
    return;
  }
  if (!window.mermaid) {
    container.innerHTML = `<pre class="code-block">${escapeHtml(code)}</pre>`;
    return;
  }
  if (!mermaidInitialized) {
    window.mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      theme: "default",
    });
    mermaidInitialized = true;
  }
  try {
    const id = `mmd-${Math.random().toString(36).slice(2, 10)}`;
    const { svg } = await window.mermaid.render(id, code);
    container.innerHTML = window.DOMPurify
      ? window.DOMPurify.sanitize(svg, { USE_PROFILES: { svg: true, svgFilters: true } })
      : svg;
  } catch (err) {
    container.innerHTML = `<p class="badge badge-amber">Diagram render fallback</p><pre class="code-block">${escapeHtml(code)}</pre>`;
  }
}

export function highlightCodeBlock(el) {
  if (el && window.hljs) {
    window.hljs.highlightElement(el);
  }
}
