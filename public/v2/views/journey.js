// View 6: Guided Journey (#/p/:job/journey) — R4
// Possible-path walkthrough with Tour/custom start, Play/Pause train, fork selector, and scrubber.

import { el } from '../components/_dom.js';
import { Button, Card, Chip, EmptyState, Scrubber } from '../components/index.js';
import { LABELS } from '../copy/strings.js';
import { buildGraphModel, buildGuidedTour } from '../engine/index.js';
import { selectCodeGraph } from '../store/selectors.js';

export async function mount(container, ctx = {}) {
  const { params = {}, store, actions, router } = ctx;
  const jobId = params.id || params.job || 'sample';
  const ac = new AbortController();
  const { signal } = ac;

  container.textContent = '';
  const root = el('div', { className: 'cs-view-stack', 'data-rep': 'R4' });
  container.appendChild(root);

  if (actions?.loadJobWorkspace && !store?.getState?.().graph) {
    try { await actions.loadJobWorkspace(jobId, { signal }); } catch { /* handled below */ }
  }
  if (signal.aborted) return () => ac.abort();

  const codeGraph = selectCodeGraph(store?.getState?.() || {});
  if (!codeGraph || !Array.isArray(codeGraph.nodes) || codeGraph.nodes.length === 0) {
    root.appendChild(EmptyState({
      title: 'No journey available',
      description: 'At least one symbol is needed to trace a guided journey.',
      actionLabel: 'Back to overview',
      onAction: () => router?.navigate?.(`/p/${encodeURIComponent(jobId)}`),
    }));
    return () => ac.abort();
  }

  const model = buildGraphModel(codeGraph);
  const normalizeStop = (s) => (typeof s === 'string' ? { id: s } : { ...s, id: s.id || s.symbolId });
  const defaultTour = buildGuidedTour(model);
  let stops = defaultTour.length > 0
    ? defaultTour.map(normalizeStop)
    : codeGraph.nodes.slice(0, 5).map((n) => ({ id: n.id }));

  let currentIdx = 0;
  let playing = false;
  let timer = null;

  const liveRegion = el('div', { className: 'sr-only', 'aria-live': 'polite' });

  const startSelect = el('select', { className: 'cs-input mono', 'aria-label': 'Journey start symbol' });
  startSelect.appendChild(el('option', { value: '__tour__' }, 'Guided 5-stop Tour (recommended)'));
  for (const n of codeGraph.nodes) {
    startSelect.appendChild(el('option', { value: n.id }, n.name || n.id));
  }

  const playBtn = Button({ label: 'Play', variant: 'primary' });
  const topBar = el('div', { className: 'cs-view-bar' }, [
    el('div', { className: 'cs-chip-row' }, [
      Chip({ label: LABELS.possiblePath, tone: 'accent' }),
      startSelect,
    ]),
    playBtn,
  ]);

  const stopListHost = el('div', { className: 'cs-journey-stop-list' });
  const anatomyHost = el('div');
  const forkHost = el('div', { className: 'cs-chip-row' });
  const scrubberHost = el('div');

  const grid = el('div', { className: 'cs-journey-grid' }, [
    Card({ title: 'Path stops', body: stopListHost }),
    Card({
      title: 'Stop anatomy & branches',
      body: el('div', { className: 'cs-view-stack' }, [anatomyHost, forkHost]),
    }),
  ]);

  root.append(el('h1', { className: 'sr-only' }, 'Guided Journey'), liveRegion, topBar, grid, scrubberHost);

  function buildPathFrom(startId) {
    if (startId === '__tour__') {
      return defaultTour.map(normalizeStop);
    }
    const visited = [];
    const seen = new Set();
    let cur = startId;
    while (cur && !seen.has(cur) && visited.length < 6) {
      seen.add(cur);
      visited.push({ id: cur });
      const nextEdge = (model.outEdges?.get?.(cur) || [])[0];
      cur = nextEdge?.target || null;
    }
    return visited;
  }

  function renderStops() {
    stopListHost.textContent = '';
    const activeStop = stops[currentIdx];
    const activeNode = model.nodesById.get(activeStop?.id) || {};
    liveRegion.textContent = `Stop ${currentIdx + 1} of ${stops.length}: ${activeNode.name || activeStop?.id || ''}`;

    stops.forEach((stop, idx) => {
      const node = model.nodesById.get(stop.id) || {};
      const item = el('div', { className: `cs-journey-stop${idx === currentIdx ? ' is-current' : ''}` }, [
        el('strong', { className: 'mono' }, `${idx + 1}. ${node.name || stop.id}`),
        el('span', { className: 'secondary' }, stop.note || `${node.module || 'module'} · Level ${node.level ?? 0}`),
      ]);
      item.addEventListener('click', () => {
        currentIdx = idx;
        renderAll();
      }, { signal });
      stopListHost.appendChild(item);
    });

    anatomyHost.textContent = '';
    anatomyHost.append(
      el('p', { className: 'mono' }, activeNode.id || activeStop?.id || ''),
      el('p', { className: 'secondary' }, `Kind: ${activeNode.kind || 'symbol'} · Rank: ${(activeNode.rank || 0).toFixed(3)}`),
      Button({
        label: 'Inspect full function',
        variant: 'secondary',
        onClick: () => router?.navigate?.(`/p/${encodeURIComponent(jobId)}/fn/${encodeURIComponent(activeStop.id)}`),
      })
    );

    forkHost.textContent = '';
    const outs = model.outEdges?.get?.(activeStop?.id) || [];
    if (outs.length > 1) {
      forkHost.appendChild(el('span', { className: 'muted' }, 'Fork branch:'));
      for (const edge of outs) {
        forkHost.appendChild(Button({
          label: `→ ${model.nodesById.get(edge.target)?.name || edge.target}`,
          variant: 'ghost',
          onClick: () => {
            stops = [...stops.slice(0, currentIdx + 1), ...buildPathFrom(edge.target)];
            currentIdx = Math.min(currentIdx + 1, stops.length - 1);
            renderAll();
          },
        }));
      }
    }

    scrubberHost.textContent = '';
    scrubberHost.appendChild(Scrubber({
      min: 0,
      max: Math.max(0, stops.length - 1),
      value: currentIdx,
      label: 'Stop',
      onChange: (val) => {
        currentIdx = val;
        renderStops();
      },
    }));
  }

  function renderAll() {
    renderStops();
  }

  function stopPlayback() {
    playing = false;
    playBtn.textContent = 'Play';
    if (timer) {
      window.clearInterval(timer);
      timer = null;
    }
  }

  playBtn.addEventListener('click', () => {
    if (playing) {
      stopPlayback();
      return;
    }
    playing = true;
    playBtn.textContent = 'Pause';
    timer = window.setInterval(() => {
      if (signal.aborted) return stopPlayback();
      currentIdx = (currentIdx + 1) % stops.length;
      renderStops();
    }, 1600);
  }, { signal });

  startSelect.addEventListener('change', () => {
    stopPlayback();
    stops = buildPathFrom(startSelect.value);
    currentIdx = 0;
    renderAll();
  }, { signal });

  renderAll();

  return () => {
    stopPlayback();
    ac.abort();
  };
}
