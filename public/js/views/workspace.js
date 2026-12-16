// Job workspace view: embeds progress polling until done and renders 3-pane tree/doc/tools.

import { mountProgress } from './progress.js';
import { createTreeComponent } from '../components/tree.js';
import { renderDocPanel } from '../components/docPanel.js';
import { createDiagramComponent } from '../components/diagram.js';
import { renderInsightsPanel } from '../components/insights.js';
import { renderExportPanel } from '../components/exportPanel.js';

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = v;
    else if (k === 'hidden') node.hidden = Boolean(v);
    else node.setAttribute(k, String(v));
  }
  if (text) node.textContent = text;
  return node;
}

export async function mount(container, ctx) {
  const { params, api, router, state, ui } = ctx;
  const jobId = params.id;
  let selectedSymbolId = params.symbolId || null;

  let destroyed = false;
  let cleanupProgress = null;
  let treeApi = null;
  let structureLoaded = false;
  let activeRightTab = 'diagrams';
  let overviewCache = null;
  let insightsCache = null;

  container.textContent = '';

  const root = el('div', { style: 'display:flex;flex-direction:column;gap:var(--sp-4);' });

  // Job header bar
  const jobBar = el('div', {
    style: 'display:flex;justify-content:space-between;align-items:center;gap:var(--sp-3);flex-wrap:wrap;'
  });
  const titleWrap = el('div', { style: 'display:flex;align-items:center;gap:var(--sp-3);flex-wrap:wrap;' });
  const jobTitle = el('h1', { style: 'margin:0;font-size:18px;font-weight:500;' }, 'Job workspace');
  const sourceBadge = el('span', { className: 'badge mono' }, jobId.slice(0, 8));
  titleWrap.append(jobTitle, sourceBadge);

  const backBtn = el('button', { type: 'button', className: 'btn btn-ghost btn-sm' }, 'New analysis');
  backBtn.addEventListener('click', () => router.navigate('/'));
  jobBar.append(titleWrap, backBtn);

  // Warnings banner (e.g. SECRETS_REDACTED)
  const warningsBanner = el('div', { className: 'banner banner-warning', hidden: true });
  const lastWarnings = state.getState().lastJobWarnings;
  if (Array.isArray(lastWarnings)) {
    const red = lastWarnings.find((w) => w.code === 'SECRETS_REDACTED');
    if (red) {
      const wb = el('div', { className: 'banner-body' });
      wb.appendChild(el('div', { className: 'banner-title' }, 'Secrets redacted'));
      wb.appendChild(el('div', { className: 'banner-text' },
        `${red.count} potential secret${red.count === 1 ? '' : 's'} detected and redacted before storage or AI calls.`));
      warningsBanner.appendChild(wb);
      warningsBanner.hidden = false;
    }
  }

  const progressHost = el('div');

  // 3-pane workspace grid
  const grid = el('div', { className: 'workspace-grid', hidden: true });

  const treePane = el('aside', { className: 'workspace-pane', 'aria-label': 'Symbol tree' });
  const docPane = el('main', { className: 'workspace-pane', 'aria-label': 'Symbol documentation' });
  const rightPane = el('aside', { className: 'workspace-pane', 'aria-label': 'Diagrams, insights, and export' });

  // Right pane header tabs
  const rightTabs = el('div', { className: 'tabs', style: 'padding:var(--sp-2) var(--sp-3) 0;' });
  const tabDiagrams = el('button', {
    type: 'button',
    className: 'tab-btn',
    'aria-selected': 'true',
    'data-testid': 'tab-diagrams'
  }, 'Diagrams');
  const tabInsights = el('button', {
    type: 'button',
    className: 'tab-btn',
    'aria-selected': 'false',
    'data-testid': 'tab-insights'
  }, 'Insights');
  const tabExport = el('button', {
    type: 'button',
    className: 'tab-btn',
    'aria-selected': 'false',
    'data-testid': 'tab-export'
  }, 'Export');
  rightTabs.append(tabDiagrams, tabInsights, tabExport);

  const rightBody = el('div', { style: 'padding:var(--sp-4);' });
  rightPane.append(rightTabs, rightBody);

  grid.append(treePane, docPane, rightPane);
  root.append(jobBar, warningsBanner, progressHost, grid);
  container.appendChild(root);

  async function selectSymbol(symbolId, pushRoute = true) {
    if (!symbolId || destroyed) return;
    selectedSymbolId = symbolId;
    if (treeApi) treeApi.setSelected(symbolId);
    if (pushRoute) {
      router.replace(`/job/${encodeURIComponent(jobId)}/s/${encodeURIComponent(symbolId)}`);
    }
    try {
      const sym = await api.getSymbol(jobId, symbolId);
      if (destroyed) return;
      renderDocPanel(docPane, {
        symbol: sym,
        overview: overviewCache,
        onSelectSymbol: (id) => selectSymbol(id, true)
      });
    } catch (err) {
      if (!destroyed) ui.showError(err);
    }
  }

  function renderRightTab() {
    tabDiagrams.setAttribute('aria-selected', String(activeRightTab === 'diagrams'));
    tabInsights.setAttribute('aria-selected', String(activeRightTab === 'insights'));
    tabExport.setAttribute('aria-selected', String(activeRightTab === 'export'));

    if (activeRightTab === 'diagrams') {
      createDiagramComponent(rightBody, {
        jobId,
        api,
        onSelectSymbol: (id) => selectSymbol(id, true)
      });
    } else if (activeRightTab === 'insights') {
      renderInsightsPanel(rightBody, {
        insights: insightsCache,
        onSelectSymbol: (id) => selectSymbol(id, true)
      });
    } else {
      renderExportPanel(rightBody, { jobId, api, router, ui });
    }
  }

  tabDiagrams.addEventListener('click', () => { activeRightTab = 'diagrams'; renderRightTab(); });
  tabInsights.addEventListener('click', () => { activeRightTab = 'insights'; renderRightTab(); });
  tabExport.addEventListener('click', () => { activeRightTab = 'export'; renderRightTab(); });

  async function loadStructure() {
    if (structureLoaded || destroyed) return;
    structureLoaded = true;
    grid.hidden = false;

    try {
      const [treeData, overview, insights] = await Promise.all([
        api.getTree(jobId),
        api.getOverview(jobId).catch(() => null),
        api.getInsights(jobId).catch(() => null)
      ]);
      if (destroyed) return;

      overviewCache = overview;
      insightsCache = insights;

      treeApi = createTreeComponent(treePane, {
        treeData,
        selectedId: selectedSymbolId,
        onSelect: (id) => selectSymbol(id, true)
      });

      if (selectedSymbolId) {
        await selectSymbol(selectedSymbolId, false);
      } else {
        renderDocPanel(docPane, {
          symbol: null,
          overview: overviewCache,
          onSelectSymbol: (id) => selectSymbol(id, true)
        });
      }

      renderRightTab();
    } catch (err) {
      if (!destroyed) ui.showError(err, () => { structureLoaded = false; loadStructure(); });
    }
  }

  try {
    const initialJob = await api.getJob(jobId);
    if (destroyed) return;

    if (initialJob.source?.label) {
      sourceBadge.textContent = `${initialJob.source.kind}: ${initialJob.source.label}`;
    }

    cleanupProgress = mountProgress(progressHost, {
      jobId,
      initialJob,
      api,
      onPlanned: () => loadStructure(),
      onDone: async () => {
        if (!structureLoaded) {
          await loadStructure();
        } else {
          // Refresh tree & insights once all docs finish
          try {
            const [treeData, insights] = await Promise.all([
              api.getTree(jobId),
              api.getInsights(jobId).catch(() => insightsCache)
            ]);
            if (destroyed) return;
            insightsCache = insights;
            treeApi = createTreeComponent(treePane, {
              treeData,
              selectedId: selectedSymbolId,
              onSelect: (id) => selectSymbol(id, true)
            });
            if (activeRightTab === 'insights') renderRightTab();
          } catch { /* non-fatal refresh */ }
        }
      }
    });
  } catch (err) {
    if (!destroyed) ui.showError(err, () => mount(container, ctx));
  }

  return () => {
    destroyed = true;
    if (cleanupProgress) cleanupProgress();
  };
}
