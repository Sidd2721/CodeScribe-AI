/**
 * CodeScribe AI v2 — Building / Pipeline Progress View (#/build/:job)
 */

import { Button, Card, Chip, PipelineStation } from '../components/index.js';
import { LABELS } from '../copy/strings.js';

const PIPELINE_STAGES = [
  'Receive + limits',
  'Hide secrets',
  'Read code skeleton',
  'Build call map',
  'Explain',
  'Fact-check',
  'Package',
];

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

function stageIndexForJob(job) {
  if (!job) return 0;
  if (job.done) return PIPELINE_STAGES.length;
  const st = String(job.stage || job.status || '').toLowerCase();
  if (st.includes('pack') || st.includes('export')) return 6;
  if (st.includes('verif') || st.includes('fact')) return 5;
  if (st.includes('explain') || st.includes('llm')) return 4;
  if (st.includes('graph') || st.includes('map')) return 3;
  if (st.includes('parse') || st.includes('ast')) return 2;
  if (st.includes('redact') || st.includes('secret')) return 1;
  return 2;
}

export async function renderBuildingView({ root, route, store, actions, router, signal }) {
  const jobId = route.params.job;
  const enc = encodeURIComponent(jobId);

  const stageList = el('ol', {
    style: 'list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px;',
  });
  const packetRow = el('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;' });
  const metaRow = el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;' });
  const bypassHost = el('div');
  const actionHost = el('div', { style: 'display:flex;gap:12px;flex-wrap:wrap;align-items:center;' });

  function renderJob(job) {
    const activeIdx = stageIndexForJob(job);
    const done = Number(job?.progress?.done ?? 0);
    const total = Number(job?.progress?.total ?? 0);
    const cacheHits = Number(job?.cacheHits ?? 0);
    const degraded = Number(job?.degradedCount ?? 0) > 0 || job?.status === 'done_degraded';

    stageList.replaceChildren(
      ...PIPELINE_STAGES.map((label, idx) => {
        const status = idx < activeIdx ? 'done' : idx === activeIdx ? 'active' : 'pending';
        const count = idx === 4 && total > 0 ? `${done}/${total}` : '';
        return PipelineStation({ label: `${idx + 1}. ${label}`, status, count });
      }),
    );

    // Count-delta packets capped at 24 dots
    const dotCount = total > 0 ? Math.min(24, Math.max(1, Math.round((done / total) * 24))) : 4;
    const dots = [];
    for (let i = 0; i < dotCount; i += 1) {
      dots.push(el('span', {
        'aria-hidden': 'true',
        style: `width:10px;height:10px;border-radius:9999px;background:${i < dotCount ? 'var(--cs-accent)' : 'var(--cs-border)'};display:inline-block;`,
      }));
    }
    packetRow.replaceChildren(
      ...dots,
      el('span', { style: 'font-size:0.75rem;color:var(--cs-text-muted);margin-left:6px;', textContent: 'Each dot = a batch of symbols.' }),
    );

    metaRow.replaceChildren(
      Chip({ label: `Status: ${job?.status || 'planned'}`, tone: job?.done ? 'ok' : 'accent' }),
      total > 0 ? Chip({ label: `${done}/${total} symbols`, tone: 'neutral' }) : null,
      cacheHits > 0 ? Chip({ label: `Cache shortcut: ${cacheHits} reused`, tone: 'ok' }) : null,
    );

    if (degraded) {
      bypassHost.replaceChildren(
        Card({
          title: LABELS.degradedTitle,
          body: el('p', { textContent: LABELS.degradedBody, style: 'margin:0;color:var(--cs-text-secondary);font-size:0.875rem;' }),
        }),
      );
    } else {
      bypassHost.replaceChildren();
    }

    actionHost.replaceChildren(
      el('a', {
        href: `#/p/${enc}/map`,
        className: 'cs-btn cs-btn-secondary',
        textContent: 'Peek at the map',
      }),
      job?.done
        ? Button({
            label: 'Open overview',
            variant: 'primary',
            onClick: () => router.navigate(`/p/${enc}`),
          })
        : null,
    );
  }

  renderJob(store.getState().activeJob);
  const unsub = store.subscribe((st) => {
    if (st.activeJob?.jobId === jobId) {
      renderJob(st.activeJob);
    }
  });

  if (!store.getState().activeJob || store.getState().activeJob.jobId !== jobId) {
    actions.loadJobWorkspace(jobId, { signal }).catch(() => {});
  }

  root.replaceChildren(
    el('div', { style: 'display:flex;flex-direction:column;gap:20px;' }, [
      el('div', {}, [
        el('h1', { textContent: 'Building your Code Map', style: 'margin:0 0 6px 0;font-size:1.5rem;' }),
        el('p', { textContent: 'This analysis continues while this page is open.', style: 'margin:0;color:var(--cs-text-secondary);' }),
      ]),
      metaRow,
      Card({
        title: '7-Station Pipeline',
        body: el('div', { style: 'display:flex;flex-direction:column;gap:16px;' }, [stageList, packetRow]),
      }),
      bypassHost,
      actionHost,
    ]),
  );

  return () => unsub();
}
