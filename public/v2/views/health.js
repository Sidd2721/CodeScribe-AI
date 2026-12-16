// View 8: Codebase Health (#/p/:job/health) — R7, R11, R12
// Coverage ring, grounding mix bar, degraded count, cycle gallery, importance leaderboard,
// possibly unused list, client-side risk hotspots, and modules x modules dependency matrix.

import { el, svgEl } from '../components/_dom.js';
import { Card, Chip, EmptyState, StatTile } from '../components/index.js';
import { buildGraphModel } from '../engine/index.js';
import { selectActiveJob, selectCodeGraph, selectCycleNodeIds, selectDeadCodeIds } from '../store/selectors.js';

export async function mount(container, ctx = {}) {
  const { params = {}, store, actions, router } = ctx;
  const jobId = params.id || params.job || 'sample';
  const ac = new AbortController();
  const { signal } = ac;

  container.textContent = '';
  const root = el('div', { className: 'cs-view-stack', 'data-rep': 'R7 R11 R12' });
  container.appendChild(root);

  if (actions?.loadJobWorkspace && !store?.getState?.().graph) {
    try { await actions.loadJobWorkspace(jobId, { signal }); } catch { /* handled below */ }
  }
  if (signal.aborted) return () => ac.abort();

  const state = store?.getState?.() || {};
  const job = selectActiveJob(state);
  const codeGraph = selectCodeGraph(state);
  const insights = state.insights || {};

  if (!codeGraph || !Array.isArray(codeGraph.nodes) || codeGraph.nodes.length === 0) {
    root.appendChild(EmptyState({
      title: 'No health metrics available',
      description: 'Analyze a Python repository to inspect coverage, cycles, and dependency health.',
      actionLabel: 'Start new analysis',
      onAction: () => router?.navigate?.('/new'),
    }));
    return () => ac.abort();
  }

  const model = buildGraphModel(codeGraph);
  const nodes = codeGraph.nodes;
  const cycleIds = selectCycleNodeIds(state);
  const deadIds = selectDeadCodeIds(state);

  // Grounding mix counts
  let okCount = 0;
  let warnCount = 0;
  let dangerCount = 0;
  for (const n of nodes) {
    if (n.docStatus === 'degraded') warnCount += 1;
    else if (n.grounding?.status === 'red') dangerCount += 1;
    else okCount += 1;
  }
  const total = Math.max(1, nodes.length);
  const coveragePct = Math.round(((okCount + warnCount) / total) * 100);
  const degradedCount = warnCount;

  // Multi-segment donut ring (grounded ok, fallback warn, flagged danger)
  const size = 56;
  const r = 22;
  const circ = 2 * Math.PI * r;
  const segs = [
    { count: okCount, color: 'var(--cs-ok)' },
    { count: warnCount, color: 'var(--cs-warn)' },
    { count: dangerCount, color: 'var(--cs-danger)' },
  ];
  let acc = 0;
  const arcs = segs.filter((s) => s.count > 0).map((s) => {
    const len = (s.count / total) * circ;
    const circle = svgEl('circle', {
      cx: size / 2,
      cy: size / 2,
      r,
      fill: 'none',
      stroke: s.color,
      'stroke-width': 6,
      'stroke-dasharray': `${len.toFixed(2)} ${(circ - len).toFixed(2)}`,
      'stroke-dashoffset': (-acc).toFixed(2),
      transform: `rotate(-90 ${size / 2} ${size / 2})`,
    });
    acc += len;
    return circle;
  });
  const donutSvg = svgEl('svg', { width: size, height: size, viewBox: `0 0 ${size} ${size}`, 'aria-hidden': 'true' }, [
    svgEl('circle', { cx: size / 2, cy: size / 2, r, fill: 'none', stroke: 'var(--cs-border)', 'stroke-width': 6 }),
    ...arcs,
  ]);
  const donutRow = el('div', { className: 'cs-ring', role: 'img', 'aria-label': `${coveragePct}% documented (${okCount} grounded, ${warnCount} fallback, ${dangerCount} flagged)` }, [
    donutSvg,
    el('span', { className: 'mono' }, `${coveragePct}% covered`),
  ]);

  // Mix bar
  const mixBar = el('div', { className: 'cs-mix-bar', role: 'img', 'aria-label': `Grounding mix: ${okCount} ok, ${warnCount} fallback, ${dangerCount} ungrounded` });
  const segOk = el('div', { className: 'cs-mix-seg-ok' });
  segOk.style.setProperty('width', `${(okCount / total) * 100}%`);
  const segWarn = el('div', { className: 'cs-mix-seg-warn' });
  segWarn.style.setProperty('width', `${(warnCount / total) * 100}%`);
  const segDanger = el('div', { className: 'cs-mix-seg-danger' });
  segDanger.style.setProperty('width', `${(dangerCount / total) * 100}%`);
  mixBar.append(segOk, segWarn, segDanger);

  const summaryRow = el('div', { className: 'cs-health-grid' }, [
    Card({
      title: 'Documentation coverage',
      body: el('div', { className: 'cs-view-stack' }, [
        donutRow,
        mixBar,
        el('div', { className: 'cs-chip-row' }, [
          Chip({ label: `Grounded: ${okCount}`, tone: 'ok' }),
          Chip({ label: `Fallback: ${warnCount}`, tone: 'warn' }),
          Chip({ label: `Flagged: ${dangerCount}`, tone: 'danger' }),
        ]),
      ]),
    }),
    StatTile({ label: 'Fallback / degraded', value: degradedCount, note: job?.degradedCount ? `Job reported ${job.degradedCount} degraded` : 'Deterministic AST docs used' }),
    StatTile({ label: 'Dependency cycles', value: (codeGraph.cycles || []).length, note: `${cycleIds.size} symbols involved` }),
  ]);

  // Cycle Gallery (R7)
  const cycles = codeGraph.cycles || [];
  const cycleBody = cycles.length > 0
    ? el('div', { className: 'cs-view-stack' }, cycles.map((cyc, idx) =>
        el('div', { className: 'cs-chip-row' }, [
          Chip({ label: `Cycle ${idx + 1}`, tone: 'danger' }),
          ...cyc.map((id) => Chip({
            label: model.nodesById.get(id)?.name || id,
            interactive: true,
            onClick: () => router?.navigate?.(`/p/${encodeURIComponent(jobId)}/fn/${encodeURIComponent(id)}`),
          })),
        ])
      ))
    : EmptyState({ title: 'No dependency cycles', description: 'Your module call graph is acyclic.' });

  // Importance Leaderboard
  const topNodes = [...nodes].sort((a, b) => (b.rank || 0) - (a.rank || 0)).slice(0, 8);
  const leaderboard = el('div', { className: 'cs-chip-row' }, topNodes.map((n) =>
    Chip({
      label: `${n.name || n.id} (${(n.rank || 0).toFixed(3)})`,
      tone: 'accent',
      interactive: true,
      onClick: () => router?.navigate?.(`/p/${encodeURIComponent(jobId)}/fn/${encodeURIComponent(n.id)}`),
    })
  ));

  // Possibly Unused
  const unusedList = Array.from(deadIds);
  const unusedBody = unusedList.length > 0
    ? el('div', { className: 'cs-view-stack' }, [
        el('p', { className: 'muted' }, 'Static-analysis caveat: dynamic calls, CLI entry points, or reflection may invoke these at runtime.'),
        el('div', { className: 'cs-chip-row' }, unusedList.slice(0, 12).map((id) =>
          Chip({
            label: model.nodesById.get(id)?.name || id,
            dashed: true,
            interactive: true,
            onClick: () => router?.navigate?.(`/p/${encodeURIComponent(jobId)}/fn/${encodeURIComponent(id)}`),
          })
        )),
      ])
    : el('p', { className: 'secondary' }, 'No unreferenced symbols detected.');

  // Risk Hotspots (high rank AND amber/red)
  const hotspots = nodes.filter((n) => (n.rank || 0) >= 0.1 && (n.docStatus === 'degraded' || n.grounding?.status === 'amber' || n.grounding?.status === 'red'));
  const hotspotBody = hotspots.length > 0
    ? el('div', { className: 'cs-view-stack' }, [
        el('p', { className: 'muted' }, 'Client-side heuristic: high centrality combined with fallback or flagged grounding.'),
        el('div', { className: 'cs-chip-row' }, hotspots.map((n) =>
          Chip({
            label: `${n.name || n.id} (${(n.rank || 0).toFixed(2)})`,
            tone: 'warn',
            interactive: true,
            onClick: () => router?.navigate?.(`/p/${encodeURIComponent(jobId)}/fn/${encodeURIComponent(n.id)}`),
          })
        )),
      ])
    : el('p', { className: 'secondary' }, 'No high-centrality symbols with degraded or flagged documentation.');

  // Dependency Matrix (R12: modules x modules)
  const modules = Array.isArray(model.modules)
    ? model.modules.map((m) => m.name)
    : Array.from(model.modules?.keys?.() || []);
  const counts = new Map();
  for (const e of codeGraph.edges || []) {
    const sm = model.nodesById.get(e.source)?.module;
    const tm = model.nodesById.get(e.target)?.module;
    if (!sm || !tm) continue;
    const key = `${sm}->${tm}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const matrixTable = el('table', { className: 'cs-matrix-table' });
  const thead = el('thead', {}, [
    el('tr', {}, [el('th', {}, 'From \\ To'), ...modules.map((m) => el('th', {}, m))]),
  ]);
  const tbody = el('tbody', {}, modules.map((sm) =>
    el('tr', {}, [
      el('th', {}, sm),
      ...modules.map((tm) => el('td', {}, String(counts.get(`${sm}->${tm}`) || 0))),
    ])
  ));
  matrixTable.append(thead, tbody);

  const isExpert = state.level === 'expert' || insights?.hotspots?.length > 0;
  const matrixDetails = el('details', { open: isExpert || modules.length <= 12 ? '' : null }, [
    el('summary', { className: 'cs-btn cs-btn-ghost' }, `▾ Module dependency matrix (${modules.length} × ${modules.length})`),
    el('div', { className: 'cs-matrix-wrap' }, [matrixTable]),
  ]);

  root.append(
    el('h1', { className: 'sr-only' }, 'Project Health'),
    summaryRow,
    el('div', { className: 'cs-health-grid' }, [
      Card({ title: 'Cycle gallery', body: cycleBody }),
      Card({ title: 'Importance leaderboard', body: leaderboard }),
      Card({ title: 'Possibly unused', body: unusedBody }),
      Card({ title: 'Risk hotspots (heuristic)', body: hotspotBody }),
    ]),
    Card({ title: 'Dependency matrix', body: matrixDetails })
  );

  return () => ac.abort();
}
