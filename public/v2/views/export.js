// View 9: Classic Diagrams & Export (#/p/:job/export) — R14
// Fixes D3 (depth 1-6), D4 (root-symbol picker), D5 (theme-aware Mermaid re-render).

import { el } from '../components/_dom.js';
import { Button, Card, CodeBlock, EmptyState, Scrubber, SegmentedControl } from '../components/index.js';
import { escapeHtml, renderMermaidSvg } from '../safe/index.js';
import { selectCodeGraph, selectTheme, selectTree } from '../store/selectors.js';

function loadScriptOnce(src, attr) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[${attr}]`);
    if (existing) {
      if (existing.dataset.loaded === '1') return resolve();
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error(`Failed to load ${src}`)), { once: true });
      return;
    }
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.setAttribute(attr, '1');
    s.onload = () => { s.dataset.loaded = '1'; resolve(); };
    s.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(s);
  });
}

async function ensureExportLibsLoaded() {
  if (typeof window === 'undefined') return;
  const tasks = [];
  if (!window.DOMPurify?.sanitize) tasks.push(loadScriptOnce('./vendor/purify.min.js', 'data-cs-purify'));
  if (!window.mermaid?.render) tasks.push(loadScriptOnce('./vendor/mermaid.min.js', 'data-cs-mermaid'));
  if (tasks.length) await Promise.all(tasks);
}

function collectSymbolIds(treeNode, out = []) {
  if (!treeNode) return out;
  if (treeNode.id && treeNode.kind !== 'project' && treeNode.kind !== 'module') {
    out.push(treeNode.id);
  }
  for (const child of treeNode.children || []) {
    collectSymbolIds(child, out);
  }
  return out;
}

export async function mount(container, ctx = {}) {
  const { params = {}, store, actions, client, router } = ctx;
  const jobId = params.id || params.job || 'sample';
  const ac = new AbortController();
  const { signal } = ac;

  container.textContent = '';
  const root = el('div', { className: 'cs-view-stack', 'data-rep': 'R14' });
  container.appendChild(root);

  if (actions?.loadJobWorkspace && !store?.getState?.().graph) {
    try { await actions.loadJobWorkspace(jobId, { signal }); } catch { /* handled below */ }
  }
  if (signal.aborted) return () => ac.abort();

  const state = store?.getState?.() || {};
  const tree = selectTree(state);
  const codeGraph = selectCodeGraph(state);

  if (!codeGraph && !tree) {
    root.appendChild(EmptyState({
      title: 'Nothing to export yet',
      description: 'Run an analysis first to generate diagrams and documentation exports.',
      actionLabel: 'Start new analysis',
      onAction: () => router?.navigate?.('/new'),
    }));
    return () => ac.abort();
  }

  let activeType = 'architecture';
  let activeDepth = 3;
  let activeRoot = '';
  let lastSource = '';
  const resolveEffectiveTheme = (st) => {
    const t = selectTheme(st);
    if (t === 'dark') return 'dark';
    if (t === 'system' && typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
    return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  };
  let lastTheme = resolveEffectiveTheme(state);

  const typeControl = SegmentedControl({
    items: [
      { value: 'architecture', label: 'Architecture' },
      { value: 'callflow', label: 'Call-flow' },
      { value: 'class', label: 'Class' },
    ],
    value: activeType,
    ariaLabel: 'Diagram type',
    onChange: (val) => {
      activeType = val;
      loadAndRender();
    },
  });

  const symbolIds = collectSymbolIds(tree?.root, []);
  const datalistId = `root_syms_${jobId.slice(0, 6)}`;
  const datalist = el('datalist', { id: datalistId }, symbolIds.map((id) => el('option', { value: id })));
  const rootInput = el('input', {
    type: 'search',
    list: datalistId,
    className: 'cs-input mono',
    placeholder: 'Root symbol (optional)',
    'aria-label': 'Root symbol filter',
  });
  rootInput.addEventListener('change', () => {
    activeRoot = rootInput.value.trim();
    loadAndRender();
  }, { signal });

  const depthScrubber = Scrubber({
    min: 1,
    max: 6,
    value: activeDepth,
    label: 'Depth',
    onChange: (val) => {
      activeDepth = val;
      loadAndRender();
    },
  });

  const stage = el('div', { className: 'cs-mermaid-stage' });
  const rawHost = el('div');

  const copyBtn = Button({
    label: 'Copy Mermaid',
    variant: 'secondary',
    onClick: async () => {
      if (!lastSource) return;
      try {
        await navigator.clipboard.writeText(lastSource);
        copyBtn.textContent = 'Copied';
      } catch { /* ignore */ }
    },
  });

  const downloadSvgBtn = Button({
    label: 'Download SVG',
    variant: 'secondary',
    onClick: () => {
      const svgEl = stage.querySelector('svg');
      if (!svgEl) return;
      const blob = new Blob([new XMLSerializer().serializeToString(svgEl)], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `codescribe-${activeType}.svg`;
      a.click();
      URL.revokeObjectURL(url);
    },
  });

  async function loadAndRender() {
    stage.textContent = 'Rendering diagram...';
    try {
      const data = actions?.loadDiagram
        ? await actions.loadDiagram(jobId, { type: activeType, root: activeRoot || undefined, depth: activeDepth }, { signal })
        : await client?.getDiagram?.(jobId, { type: activeType, root: activeRoot || undefined, depth: activeDepth }, { signal });
      if (signal.aborted) return;

      lastSource = data?.mermaid || '';
      rawHost.textContent = '';
      if (lastSource) {
        rawHost.appendChild(CodeBlock({ title: 'Mermaid source', code: lastSource, language: 'mermaid' }));
      }
      if (!lastSource) {
        stage.textContent = 'No diagram source available.';
        return;
      }
      const theme = resolveEffectiveTheme(store?.getState?.() || {});
      await ensureExportLibsLoaded();
      const cleanSvg = await renderMermaidSvg(`mmd_v2_${Date.now()}`, lastSource, { theme });
      if (!signal.aborted) stage.innerHTML = cleanSvg;
    } catch {
      if (!signal.aborted) stage.textContent = 'Unable to render Mermaid SVG. Inspect raw source below.';
    }
  }

  // Re-render Mermaid diagram automatically on theme change (fixes D5)
  const unsub = store?.subscribe?.((nextState) => {
    const nextTheme = resolveEffectiveTheme(nextState);
    if (nextTheme !== lastTheme) {
      lastTheme = nextTheme;
      loadAndRender();
    }
  });

  async function downloadExport(format, ext) {
    try {
      const res = await client?.exportJob?.(jobId, format, { signal });
      if (!res) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `codescribe-${jobId}.${ext}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch { /* ignore */ }
  }

  function buildStaticHtmlSummary() {
    const nodes = codeGraph?.nodes || [];
    const items = nodes.map((n) => `<li><code>${escapeHtml(n.id)}</code> (${escapeHtml(n.kind || 'symbol')})</li>`).join('\n');
    return `<!DOCTYPE html>\n<html lang="en">\n<head><meta charset="utf-8"><title>CodeScribe Export</title></head>\n<body>\n<h1>CodeScribe API Reference (${escapeHtml(jobId)})</h1>\n<ul>\n${items}\n</ul>\n</body>\n</html>\n`;
  }

  const copyHtmlBtn = Button({
    label: 'Copy HTML',
    variant: 'secondary',
    onClick: async () => {
      try {
        await navigator.clipboard.writeText(buildStaticHtmlSummary());
        copyHtmlBtn.textContent = 'Copied';
      } catch { /* ignore */ }
    },
  });

  const downloadHtmlBtn = Button({
    label: 'Download HTML',
    variant: 'secondary',
    onClick: () => {
      const blob = new Blob([buildStaticHtmlSummary()], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `codescribe-${jobId}.html`;
      a.click();
      URL.revokeObjectURL(url);
    },
  });

  const exportCards = el('div', { className: 'cs-health-grid' }, [
    Card({
      title: 'JSON bundle',
      body: el('div', { className: 'cs-view-stack' }, [
        el('p', { className: 'secondary' }, 'Machine-readable symbols, graph edges, and grounding metadata.'),
        Button({ label: 'Download JSON', variant: 'primary', onClick: () => downloadExport('json', 'json') }),
      ]),
    }),
    Card({
      title: 'Markdown docs',
      body: el('div', { className: 'cs-view-stack' }, [
        el('p', { className: 'secondary' }, 'Portable Markdown reference ready for repository docs/.'),
        Button({ label: 'Download Markdown', variant: 'secondary', onClick: () => downloadExport('md', 'zip') }),
      ]),
    }),
    Card({
      title: 'API reference & HTML',
      body: el('div', { className: 'cs-view-stack' }, [
        el('p', { className: 'secondary' }, 'Static-escaped HTML & API reference summary.'),
        el('div', { className: 'cs-chip-row' }, [copyHtmlBtn, downloadHtmlBtn]),
      ]),
    }),
  ]);

  root.append(
    el('h1', { className: 'sr-only' }, 'Diagrams and Export'),
    Card({
      title: 'Classic Mermaid diagrams',
      body: el('div', { className: 'cs-view-stack' }, [
        el('div', { className: 'cs-view-bar' }, [typeControl, rootInput, datalist]),
        depthScrubber,
        el('div', { className: 'cs-chip-row' }, [copyBtn, downloadSvgBtn]),
        stage,
        rawHost,
      ]),
    }),
    exportCards
  );

  loadAndRender();

  return () => {
    if (typeof unsub === 'function') unsub();
    ac.abort();
  };
}
