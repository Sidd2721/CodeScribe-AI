/**
 * CodeScribe AI v2 — Project Overview View (#/p/:job)
 */

import { Button, Card, Chip, EmptyState, MiniMap, Ring, StatTile } from '../components/index.js';
import { EMPTY_STATES, LABELS } from '../copy/strings.js';

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = v;
    else if (k === 'textContent') node.textContent = v;
    else node.setAttribute(k, String(v));
  }
  for (const c of Array.isArray(children) ? children : [children]) {
    if (c === null || c === undefined) continue;
    node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return node;
}

export async function renderOverviewView({ root, route, store, actions, router, signal }) {
  const jobId = route.params.job;
  const enc = encodeURIComponent(jobId);

  let state = store.getState();
  if (!state.overview || state.activeJob?.jobId !== jobId) {
    try {
      await actions.loadJobWorkspace(jobId, { signal });
      state = store.getState();
    } catch {
      // Fall back to empty/cached state gracefully
    }
  }

  const overview = state.overview;
  const graph = state.graph;
  const tree = state.tree;
  const insights = state.insights;
  const job = state.activeJob;

  if (!overview && !tree && !graph) {
    root.replaceChildren(
      EmptyState({
        title: EMPTY_STATES.noJob.title,
        body: EMPTY_STATES.noJob.body,
        action: Button({ label: 'Analyze code', variant: 'primary', onClick: () => router.navigate('/new') }),
      }),
    );
    return;
  }

  const nodes = graph?.nodes || [];
  const edges = graph?.edges || [];
  const cycles = graph?.cycles || insights?.cycles || [];
  const modules = [...new Set(nodes.map((n) => n.module).filter(Boolean))];
  const entryPoints = insights?.entryPoints || nodes.filter((n) => n.level > 0).slice(0, 5).map((n) => n.id);
  const coveragePct = Math.round((graph?.docstringCoverage ?? overview?.docstringCoverage ?? 1) * 100);

  const statsGrid = el('div', { className: 'cs-grid-4' }, [
    StatTile({ label: 'Symbols', value: String(nodes.length || overview?.symbolCount || 0) }),
    StatTile({ label: 'Modules', value: String(modules.length || overview?.moduleCount || 0) }),
    StatTile({ label: 'Entry Points', value: String(entryPoints.length) }),
    StatTile({ label: 'Cycles', value: String(cycles.length), tone: cycles.length > 0 ? 'warn' : 'ok' }),
  ]);

  const topStations = [...nodes]
    .sort((a, b) => (b.rank ?? 0) - (a.rank ?? 0))
    .slice(0, 5);

  const top5List = el('ol', { style: 'margin:0;padding-left:20px;display:flex;flex-direction:column;gap:8px;' },
    topStations.length
      ? topStations.map((n) =>
          el('li', {}, [
            el('a', {
              href: `#/p/${enc}/fn/${encodeURIComponent(n.id)}`,
              className: 'mono',
              textContent: n.name || n.id,
            }),
            el('span', {
              style: 'margin-left:8px;font-size:0.75rem;color:var(--cs-text-muted);',
              textContent: `Zone ${n.level ?? 0} · rank ${Number(n.rank ?? 0).toFixed(2)}`,
            }),
          ]),
        )
      : [el('li', { textContent: 'No symbols available yet.' })],
  );

  // Architecture storyboard grouped by level zone using real module names
  const zonesByLevel = new Map();
  for (const n of nodes) {
    const lvl = n.level ?? 0;
    if (!zonesByLevel.has(lvl)) zonesByLevel.set(lvl, new Set());
    if (n.module) zonesByLevel.get(lvl).add(n.module);
  }
  const zoneRows = [...zonesByLevel.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([lvl, mods]) =>
      el('div', { style: 'display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--cs-border);gap:12px;' }, [
        Chip({ label: `Zone ${lvl}`, tone: lvl > 0 ? 'accent' : 'neutral' }),
        el('span', { className: 'mono', style: 'font-size:0.8125rem;', textContent: [...mods].join(', ') || 'root' }),
      ]),
    );

  const degradedNotice = job?.status === 'done_degraded' || (job?.degradedCount ?? 0) > 0
    ? Card({
        title: LABELS.degradedTitle,
        body: el('p', { textContent: LABELS.degradedBody, style: 'margin:0;color:var(--cs-text-secondary);font-size:0.875rem;' }),
      })
    : null;

  root.replaceChildren(
    el('div', { style: 'display:flex;flex-direction:column;gap:20px;' }, [
      el('div', { style: 'display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px;' }, [
        el('div', {}, [
          el('h1', { textContent: overview?.title || `Repository Overview`, style: 'margin:0 0 6px 0;font-size:1.5rem;' }),
          el('p', { textContent: overview?.summary || 'Deterministic syntax and call-graph summary.', style: 'margin:0;color:var(--cs-text-secondary);max-width:68ch;' }),
        ]),
        Button({
          label: 'Open the map',
          variant: 'primary',
          onClick: () => router.navigate(`/p/${enc}/map`),
        }),
      ]),
      degradedNotice,
      statsGrid,
      el('div', { className: 'cs-grid-3' }, [
        Card({
          title: 'Start here: 5-stop tour',
          body: el('p', {
            textContent: `Follow a possible call path across ${Math.min(5, nodes.length || 5)} key stations from entry point to leaf.`,
            style: 'margin:0;color:var(--cs-text-secondary);font-size:0.875rem;',
          }),
          actions: Button({
            label: 'Start guided journey',
            variant: 'secondary',
            onClick: () => router.navigate(`/p/${enc}/journey`),
          }),
        }),
        Card({
          title: 'Documentation & Grounding Health',
          body: el('div', { style: 'display:flex;align-items:center;gap:16px;' }, [
            Ring({ value: coveragePct, label: `${coveragePct}%` }),
            el('span', { style: 'font-size:0.875rem;color:var(--cs-text-secondary);', textContent: `${edges.length} edges mapped across ${modules.length || 1} modules.` }),
          ]),
        }),
        Card({
          title: 'City Blocks (Mini Map)',
          body: MiniMap({ width: 220, height: 110 }),
        }),
      ]),
      el('div', { className: 'cs-grid-2' }, [
        Card({ title: 'Top-5 Central Stations', body: top5List }),
        Card({
          title: 'Architecture Storyboard (Fare Zones)',
          body: el('div', {}, zoneRows.length ? zoneRows : [el('p', { textContent: 'No zone layers computed.' })]),
        }),
      ]),
    ]),
  );
}
