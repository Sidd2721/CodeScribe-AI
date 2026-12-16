/**
 * CodeScribe AI v2 — System Status View (#/status)
 */

import { Card, Chip, Skeleton } from '../components/index.js';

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

function trafficChip(state) {
  const norm = String(state || '').toLowerCase();
  if (norm === 'up' || norm === 'ok' || norm === 'healthy' || norm === 'ready') {
    return Chip({ label: 'Up', tone: 'ok' });
  }
  if (norm === 'not_configured' || norm === 'unconfigured' || norm === 'disabled' || !norm) {
    return Chip({ label: 'Not configured', tone: 'neutral' });
  }
  if (norm === 'degraded' || norm === 'warn') {
    return Chip({ label: 'Degraded', tone: 'warn' });
  }
  return Chip({ label: 'Down', tone: 'danger' });
}

export async function renderStatusView({ root, store, api, signal }) {
  const contentHost = el('div', { className: 'cs-stack' }, [Skeleton({ lines: 3 })]);

  root.replaceChildren(
    el('div', { className: 'cs-stack' }, [
      el('div', {}, [
        el('h1', { textContent: 'System Health & Status', style: 'margin:0 0 6px 0;font-size:1.5rem;' }),
        el('p', { className: 'cs-muted', textContent: 'Live availability of core storage, authentication, and optional AI providers.' }),
      ]),
      contentHost,
    ]),
  );

  let statusData = null;
  let healthData = null;
  if (api) {
    try {
      [statusData, healthData] = await Promise.all([
        api.getStatus({ signal }).catch(() => null),
        api.getHealth({ signal }).catch(() => null),
      ]);
    } catch {
      // Render graceful fallback below
    }
  }

  const config = store.getState().config;
  const dbState = healthData?.db || statusData?.db || (healthData?.ok === false ? 'down' : 'up');
  const authMode = config?.authMode || 'clerk';
  const authState = authMode === 'none' ? 'not_configured' : 'up';

  const rawProviders = statusData?.providers || {};
  const providerNames = [...new Set(['cerebras', 'openrouter', ...Object.keys(rawProviders)])];

  const rows = [
    el('div', { className: 'cs-traffic-row' }, [
      el('strong', { textContent: 'Database' }),
      trafficChip(dbState),
    ]),
    el('div', { className: 'cs-traffic-row' }, [
      el('strong', { textContent: `Sign-in (${authMode})` }),
      trafficChip(authState),
    ]),
    ...providerNames.map((name) => {
      const pVal = rawProviders[name];
      const state = typeof pVal === 'object' ? (pVal?.configured === false ? 'not_configured' : pVal?.status || 'not_configured') : (pVal || 'not_configured');
      return el('div', { className: 'cs-traffic-row' }, [
        el('strong', { textContent: `AI Provider: ${name}` }),
        trafficChip(state),
      ]);
    }),
  ];

  const metrics = statusData?.metrics || statusData?.window24h || {};
  const metricPairs = [
    ['Jobs (24h)', String(metrics.jobs ?? statusData?.jobs24h ?? 0)],
    ['Cache Hit Rate', String(metrics.cacheHitRate ?? statusData?.cacheHitRate ?? '—')],
    ['Degraded Share', String(metrics.degradedRate ?? statusData?.degradedRate ?? '0%')],
    ['Error Rate', String(metrics.errorRate ?? statusData?.errorRate ?? '0%')],
  ];

  const detailsBlock = el('details', { className: 'cs-details-panel' }, [
    el('summary', { textContent: 'Details (Operator Metrics)' }),
    el('div', { className: 'cs-kv-list' },
      metricPairs.map(([k, v]) =>
        el('div', { className: 'cs-kv-item' }, [
          el('div', { className: 'cs-muted-sm', textContent: k }),
          el('strong', { className: 'mono', textContent: v }),
        ]),
      ),
    ),
  ]);

  contentHost.replaceChildren(
    Card({
      title: 'Service Traffic Lights',
      body: el('div', { className: 'cs-status-grid' }, rows),
    }),
    detailsBlock,
  );
}
