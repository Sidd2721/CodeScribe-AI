// View 7: Function Detail (#/p/:job/fn/:id) — R5, R6, R9, R15
// Animated Function anatomy (plays once per function per session), Grounding facts-vs-claims, 1-2 hop Neighbourhood.

import { el, svgEl } from '../components/_dom.js';
import { Button, Card, Chip, CodeBlock, EmptyState, ErrorPanel } from '../components/index.js';
import { LABELS } from '../copy/strings.js';
import { buildGraphModel } from '../engine/index.js';
import { renderMarkdownInto } from '../safe/index.js';
import { selectActiveJob, selectCodeGraph } from '../store/selectors.js';

function hasPlayedAnatomy(symbolId) {
  try {
    return window.sessionStorage.getItem(`cs2:anat:${symbolId}`) === '1';
  } catch { return false; }
}

function markPlayedAnatomy(symbolId) {
  try {
    window.sessionStorage.setItem(`cs2:anat:${symbolId}`, '1');
  } catch { /* ignore */ }
}

function buildAnatomySvg(symbol, animate) {
  const params = Array.isArray(symbol?.params) ? symbol.params : [];
  const raises = Array.isArray(symbol?.raises) ? symbol.raises : [];
  const sideEffects = Array.isArray(symbol?.sideEffects) ? symbol.sideEffects : [];
  const cls = (delay) => (animate ? `cs-anatomy-stage ${delay}` : '');

  const svg = svgEl('svg', {
    class: 'cs-anatomy-svg',
    viewBox: '0 0 640 210',
    role: 'img',
    'aria-label': `Function anatomy for ${symbol?.name || 'symbol'}`,
  });

  // Params lane
  const gParams = svgEl('g', { class: cls('') });
  gParams.appendChild(svgEl('rect', { x: 14, y: 36, width: 160, height: 110, rx: 8, fill: 'var(--cs-surface-2)', stroke: 'var(--cs-line-1)', 'stroke-width': 2 }));
  const pTitle = svgEl('text', { x: 26, y: 58, 'font-size': 11, 'font-weight': 700, fill: 'var(--cs-text-muted)', class: 'mono' });
  pTitle.textContent = `INPUTS (${params.length})`;
  gParams.appendChild(pTitle);
  params.slice(0, 4).forEach((p, i) => {
    const t = svgEl('text', { x: 26, y: 80 + i * 18, 'font-size': 11, fill: 'var(--cs-text)', class: 'mono' });
    t.textContent = typeof p === 'string' ? p : (p.name || 'arg');
    gParams.appendChild(t);
  });

  // Core box
  const gBox = svgEl('g', { class: cls('d1') });
  gBox.appendChild(svgEl('line', { x1: 174, y1: 91, x2: 224, y2: 91, stroke: 'var(--cs-line-1)', 'stroke-width': 2.5 }));
  gBox.appendChild(svgEl('rect', { x: 224, y: 24, width: 192, height: 134, rx: 10, fill: 'var(--cs-surface-elevated)', stroke: 'var(--cs-accent)', 'stroke-width': 2.5 }));
  const bTitle = svgEl('text', { x: 320, y: 86, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700, fill: 'var(--cs-text)', class: 'mono' });
  bTitle.textContent = symbol?.name || 'function';
  const bSub = svgEl('text', { x: 320, y: 108, 'text-anchor': 'middle', 'font-size': 11, fill: 'var(--cs-text-secondary)', class: 'mono' });
  bSub.textContent = `${sideEffects.length} side-effect plug${sideEffects.length === 1 ? '' : 's'}`;
  gBox.append(bTitle, bSub);

  // Return lane
  const gRet = svgEl('g', { class: cls('d2') });
  gRet.appendChild(svgEl('line', { x1: 416, y1: 91, x2: 466, y2: 91, stroke: 'var(--cs-ok)', 'stroke-width': 2.5 }));
  gRet.appendChild(svgEl('rect', { x: 466, y: 36, width: 160, height: 64, rx: 8, fill: 'var(--cs-ok-bg)', stroke: 'var(--cs-ok)', 'stroke-width': 2 }));
  const rTitle = svgEl('text', { x: 478, y: 58, 'font-size': 11, 'font-weight': 700, fill: 'var(--cs-ok)', class: 'mono' });
  rTitle.textContent = 'RETURNS';
  const rVal = svgEl('text', { x: 478, y: 80, 'font-size': 11, fill: 'var(--cs-text)', class: 'mono' });
  rVal.textContent = symbol?.returns || 'None / inferred';
  gRet.append(rTitle, rVal);

  // Raises exit lane
  const gRaise = svgEl('g', { class: cls('d3') });
  gRaise.appendChild(svgEl('rect', { x: 466, y: 112, width: 160, height: 56, rx: 8, fill: 'var(--cs-warn-bg)', stroke: 'var(--cs-warn)', 'stroke-width': 2, 'stroke-dasharray': '5 3' }));
  const eTitle = svgEl('text', { x: 478, y: 134, 'font-size': 11, 'font-weight': 700, fill: 'var(--cs-warn)', class: 'mono' });
  eTitle.textContent = `RAISES (${raises.length})`;
  const eVal = svgEl('text', { x: 478, y: 154, 'font-size': 11, fill: 'var(--cs-text)', class: 'mono' });
  eVal.textContent = raises[0] ? String(raises[0]) : 'None detected';
  gRaise.append(eTitle, eVal);

  svg.append(gParams, gBox, gRet, gRaise);
  return svg;
}

export async function mount(container, ctx = {}) {
  const { params = {}, store, actions, router } = ctx;
  const jobId = params.job || 'sample';
  const symbolId = params.id || params.symbolId || params.fn || '';
  const ac = new AbortController();
  const { signal } = ac;

  container.textContent = '';
  const root = el('div', { className: 'cs-view-stack', 'data-rep': 'R5 R6 R9 R15' });
  container.appendChild(root);

  if (actions?.loadJobWorkspace && !store?.getState?.().graph) {
    try { await actions.loadJobWorkspace(jobId, { signal }); } catch { /* handled below */ }
  }
  if (signal.aborted) return () => ac.abort();

  let symbol = null;
  if (actions?.selectSymbol && symbolId) {
    try {
      symbol = await actions.selectSymbol(jobId, symbolId, { signal });
    } catch { symbol = null; }
  } else {
    symbol = store?.getState?.()?.selectedSymbol || null;
  }
  if (signal.aborted) return () => ac.abort();

  const state = store?.getState?.() || {};
  const job = selectActiveJob(state);
  const codeGraph = selectCodeGraph(state);

  if (!symbol) {
    root.appendChild(ErrorPanel({
      title: 'Symbol not found',
      detail: `Could not load details for "${symbolId || 'unknown'}".`,
      onRetry: () => router?.navigate?.(`/p/${encodeURIComponent(jobId)}/map`),
    }));
    return () => ac.abort();
  }

  const animate = !hasPlayedAnatomy(symbol.id || symbolId);
  if (animate) markPlayedAnatomy(symbol.id || symbolId);

  const model = codeGraph?.nodes?.length ? buildGraphModel(codeGraph) : null;
  const orderedIds = (codeGraph?.nodes || []).map((n) => n.id);
  const idx = orderedIds.indexOf(symbol.id || symbolId);
  const prevId = idx > 0 ? orderedIds[idx - 1] : null;
  const nextId = idx >= 0 && idx < orderedIds.length - 1 ? orderedIds[idx + 1] : null;
  const callers = model?.inEdges?.get?.(symbol.id || symbolId) || [];
  const hood = model?.getNeighbourhood?.(symbol.id || symbolId, 2) || { nodes: [], edges: [] };

  const navBar = el('div', { className: 'cs-view-bar' }, [
    el('div', { className: 'cs-chip-row' }, [
      Button({ label: 'Back to map', variant: 'ghost', onClick: () => router?.navigate?.(`/p/${encodeURIComponent(jobId)}/map`) }),
      Chip({ label: `used by ${callers.length}`, tone: 'accent' }),
      job?.status === 'done_degraded' || symbol.docStatus === 'degraded'
        ? Chip({ label: LABELS.degradedTitle, tone: 'warn' })
        : Chip({ label: 'Grounded', tone: 'ok' }),
    ]),
    el('div', { className: 'cs-chip-row' }, [
      Button({
        label: 'Prev',
        variant: 'secondary',
        disabled: !prevId,
        onClick: () => prevId && router?.navigate?.(`/p/${encodeURIComponent(jobId)}/fn/${encodeURIComponent(prevId)}`),
      }),
      Button({
        label: 'Next',
        variant: 'secondary',
        disabled: !nextId,
        onClick: () => nextId && router?.navigate?.(`/p/${encodeURIComponent(jobId)}/fn/${encodeURIComponent(nextId)}`),
      }),
    ]),
  ]);

  const summaryEl = el('div', { className: 'secondary' });
  renderMarkdownInto(summaryEl, symbol.summary || 'Deterministic signature and call facts extracted from Python AST.');

  const leftCol = el('div', { className: 'cs-view-stack' }, [
    Card({ title: `Anatomy · ${symbol.name || symbolId}`, body: buildAnatomySvg(symbol, animate) }),
    Card({ title: 'Plain-English summary', body: summaryEl }),
    symbol.example
      ? CodeBlock({ title: 'Usage example', code: symbol.example, language: 'python' })
      : null,
  ]);

  const rawScore = symbol.grounding?.score;
  const scorePct = typeof rawScore === 'number'
    ? (rawScore <= 1 ? Math.round(rawScore * 100) : Math.round(rawScore))
    : 100;
  const groundingTone = symbol.grounding?.status === 'red' ? 'danger' : symbol.grounding?.status === 'amber' ? 'warn' : 'ok';
  const hoodChips = hood.nodes.length > 0
    ? el('div', { className: 'cs-chip-row' }, hood.nodes.slice(0, 12).map((n) => {
        const nid = typeof n === 'string' ? n : n.id;
        return Chip({
          label: model?.nodesById?.get?.(nid)?.name || nid,
          interactive: true,
          onClick: () => router?.navigate?.(`/p/${encodeURIComponent(jobId)}/fn/${encodeURIComponent(nid)}`),
        });
      }))
    : EmptyState({ title: 'Isolated symbol', description: 'No 1–2 hop callers or callees found in this graph.' });

  const rightCol = el('div', { className: 'cs-view-stack' }, [
    Card({
      title: 'Grounding (facts vs claims)',
      body: el('div', { className: 'cs-fn-meta-list' }, [
        Chip({ label: `Score: ${scorePct}%`, tone: groundingTone }),
        el('span', { className: 'mono muted' }, `${symbol.file || 'source.py'}:${symbol.line ?? 1}`),
      ]),
    }),
    Card({ title: '1–2 hop neighbourhood', body: hoodChips }),
  ]);

  root.append(el('h1', { className: 'sr-only' }, `Function: ${symbol.name || symbolId}`), navBar, el('div', { className: 'cs-fn-grid' }, [leftCol, rightCol]));
  return () => ac.abort();
}
