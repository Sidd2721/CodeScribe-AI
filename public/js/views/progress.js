// Six-stage pipeline progress panel with visibility-aware polling.

const STAGES = ['ingest', 'analyze', 'graph', 'generate', 'verify', 'assemble'];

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

/**
 * Renders the 6-stage pipeline progress view and drives polling/advance.
 * @param {HTMLElement} container
 * @param {object} opts - { jobId, initialJob, api, onUpdate, onPlanned, onDone }
 * @returns {() => void} cleanup function
 */
export function mountProgress(container, opts) {
  const { jobId, initialJob, api, onUpdate, onPlanned, onDone } = opts;

  let destroyed = false;
  let timerId = null;
  let consecutiveFailures = 0;
  let plannedNotified = false;
  let currentJob = initialJob || null;

  container.textContent = '';

  const section = el('section', {
    className: 'panel',
    'data-testid': 'progress-view',
    style: 'margin-bottom:var(--sp-4);'
  });

  const header = el('div', { className: 'panel-header' });
  const titleWrap = el('div', { style: 'display:flex;align-items:center;gap:var(--sp-3);flex-wrap:wrap;' });
  const title = el('h2', { className: 'panel-title' }, 'Pipeline progress');
  const statusBadge = el('span', { className: 'badge' }, currentJob?.status || 'planned');
  const degradedBadge = el('span', {
    className: 'badge badge-amber',
    'data-testid': 'progress-degraded-badge',
    hidden: true,
    title: 'One or more symbols fell back to deterministic offline AST documentation because an AI provider failed or failed verification.'
  }, 'Degraded (offline fallback)');
  titleWrap.append(title, statusBadge, degradedBadge);

  const counterSpan = el('span', {
    className: 'mono tabular',
    'data-testid': 'progress-counter',
    style: 'font-size:13px;color:var(--text-2);'
  }, '0 / 0');
  header.append(titleWrap, counterSpan);

  const body = el('div', { className: 'panel-body', style: 'display:flex;flex-direction:column;gap:var(--sp-3);' });

  // Six-stage pipeline strip
  const stageBar = el('div', {
    style: 'display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:var(--sp-2);'
  });
  const stageCells = new Map();
  for (const stage of STAGES) {
    const cell = el('div', {
      style: 'padding:var(--sp-2);border:1px solid var(--border);border-radius:var(--r-sm);background:var(--bg-0);font-size:12px;display:flex;align-items:center;justify-content:space-between;'
    });
    const label = el('span', { className: 'mono' }, stage);
    const dot = el('span', { className: 'muted mono' }, '...');
    cell.append(label, dot);
    stageBar.appendChild(cell);
    stageCells.set(stage, { cell, dot });
  }

  // Progress bar
  const track = el('div', {
    style: 'height:6px;background:var(--bg-2);border-radius:var(--r-sm);overflow:hidden;'
  });
  const fill = el('div', {
    style: 'height:100%;width:0%;background:var(--accent);transition:width 180ms cubic-bezier(0.22,1,0.36,1);'
  });
  track.appendChild(fill);

  // Meta line: cache hits + providers
  const metaRow = el('div', {
    style: 'display:flex;flex-wrap:wrap;gap:var(--sp-4);font-size:12px;color:var(--text-2);'
  });
  const cacheEl = el('span', { className: 'mono tabular' }, 'Cache hits: 0');
  const providersEl = el('span', { className: 'mono tabular' }, 'Providers: none');
  const pausedEl = el('span', { className: 'muted', hidden: true }, 'Polling paused while tab is hidden');
  metaRow.append(cacheEl, providersEl, pausedEl);

  // Retry row on repeated failure
  const retryRow = el('div', { className: 'banner banner-error', hidden: true });
  const retryBody = el('div', { className: 'banner-body' });
  const retryMsg = el('div', { className: 'banner-text' }, 'Progress polling failed repeatedly.');
  retryBody.appendChild(retryMsg);
  const retryBtn = el('button', { type: 'button', className: 'btn btn-sm' }, 'Retry polling');
  retryRow.append(retryBody, retryBtn);

  body.append(stageBar, track, metaRow, retryRow);
  section.append(header, body);
  container.appendChild(section);

  function renderJob(job) {
    if (!job) return;
    currentJob = job;

    const doneCount = job.progress?.done ?? 0;
    const totalCount = job.progress?.total ?? 0;
    counterSpan.textContent = `${doneCount} / ${totalCount}`;

    const pct = totalCount > 0 ? Math.min(100, Math.round((doneCount / totalCount) * 100)) : 0;
    fill.style.width = `${pct}%`;

    statusBadge.textContent = job.status || 'planned';
    statusBadge.className = 'badge';
    if (job.status === 'done') statusBadge.classList.add('badge-green');
    else if (job.status === 'done_degraded') statusBadge.classList.add('badge-amber');
    else if (job.status === 'failed') statusBadge.classList.add('badge-red');

    const degradedCount = Number(job.degraded_count || 0);
    if (degradedCount > 0 || job.status === 'done_degraded') {
      degradedBadge.hidden = false;
      degradedBadge.textContent = degradedCount > 0 ? `Degraded (${degradedCount})` : 'Degraded';
    } else {
      degradedBadge.hidden = true;
    }

    const activeIdx = STAGES.indexOf(job.stage || 'ingest');
    STAGES.forEach((stage, idx) => {
      const entry = stageCells.get(stage);
      if (!entry) return;
      const { cell, dot } = entry;
      if (job.done || idx < activeIdx) {
        cell.style.borderColor = 'var(--ok)';
        dot.textContent = 'ok';
        dot.style.color = 'var(--ok)';
      } else if (idx === activeIdx) {
        cell.style.borderColor = 'var(--accent)';
        dot.textContent = 'run';
        dot.style.color = 'var(--accent)';
      } else {
        cell.style.borderColor = 'var(--border)';
        dot.textContent = '...';
        dot.style.color = 'var(--text-3)';
      }
    });

    cacheEl.textContent = `Cache hits: ${job.cache_hits ?? 0}`;
    const prov = job.providers || {};
    const provParts = Object.entries(prov)
      .filter(([, count]) => Number(count) > 0)
      .map(([name, count]) => `${name}: ${count}`);
    providersEl.textContent = provParts.length > 0 ? `Providers: ${provParts.join(', ')}` : 'Providers: none';

    if (!plannedNotified && job.status && job.status !== 'failed' && job.status !== 'cancelled') {
      plannedNotified = true;
      if (onPlanned) onPlanned(job);
    }
    if (onUpdate) onUpdate(job);
    if (job.done && onDone) onDone(job);
  }

  async function pollOnce() {
    if (destroyed) return;
    if (document.hidden) {
      pausedEl.hidden = false;
      return;
    }
    pausedEl.hidden = true;

    try {
      const next = currentJob && !currentJob.done
        ? await api.advanceJob(jobId)
        : await api.getJob(jobId);

      consecutiveFailures = 0;
      retryRow.hidden = true;
      renderJob(next);

      if (!next.done && !destroyed) {
        const delay = Math.max(250, Number(next.next_poll_ms || 600));
        timerId = setTimeout(pollOnce, delay);
      }
    } catch (err) {
      consecutiveFailures += 1;
      if (consecutiveFailures >= 3) {
        retryMsg.textContent = err?.detail || 'Progress polling failed after 3 attempts.';
        retryRow.hidden = false;
      } else if (!destroyed) {
        const backoff = Math.min(4000, 500 * Math.pow(2, consecutiveFailures));
        timerId = setTimeout(pollOnce, backoff);
      }
    }
  }

  function handleVisibilityChange() {
    if (destroyed) return;
    if (!document.hidden && currentJob && !currentJob.done && !timerId && consecutiveFailures < 3) {
      pausedEl.hidden = true;
      pollOnce();
    } else if (document.hidden) {
      pausedEl.hidden = false;
    }
  }

  retryBtn.addEventListener('click', () => {
    consecutiveFailures = 0;
    retryRow.hidden = true;
    pollOnce();
  });

  document.addEventListener('visibilitychange', handleVisibilityChange);

  if (currentJob) {
    renderJob(currentJob);
    if (!currentJob.done) {
      const initialDelay = Math.max(200, Number(currentJob.next_poll_ms || 400));
      timerId = setTimeout(pollOnce, initialDelay);
    }
  } else {
    pollOnce();
  }

  return () => {
    destroyed = true;
    if (timerId) clearTimeout(timerId);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
  };
}
