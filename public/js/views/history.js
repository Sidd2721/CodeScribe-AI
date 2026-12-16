// Job history view with cursor pagination, open, and delete.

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

function formatDate(iso) {
  if (!iso) return 'n/a';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
}

export async function mount(container, ctx) {
  const { api, auth, router, ui } = ctx;
  let destroyed = false;
  let items = [];
  let nextCursor = null;

  container.textContent = '';

  const panel = el('section', { className: 'panel' });
  const header = el('div', { className: 'panel-header' });
  header.appendChild(el('h1', { className: 'panel-title' }, 'Job history'));
  const refreshBtn = el('button', { type: 'button', className: 'btn btn-ghost btn-sm' }, 'Refresh');
  header.appendChild(refreshBtn);

  const body = el('div', { className: 'panel-body', style: 'display:flex;flex-direction:column;gap:var(--sp-4);' });

  if (!auth.isSignedIn()) {
    const info = el('div', { className: 'banner banner-info' });
    const ib = el('div', { className: 'banner-body' });
    ib.appendChild(el('div', { className: 'banner-text' }, 'Sign in to view your saved analysis history.'));
    const btn = el('button', { type: 'button', className: 'btn btn-sm' }, 'Sign in');
    btn.addEventListener('click', () => auth.openSignIn());
    info.append(ib, btn);
    body.appendChild(info);
    panel.append(header, body);
    container.appendChild(panel);
    return;
  }

  const tableWrap = el('div', { style: 'overflow-x:auto;' });
  const loadMoreBtn = el('button', { type: 'button', className: 'btn', hidden: true, style: 'align-self:flex-start;' }, 'Load more');
  body.append(tableWrap, loadMoreBtn);
  panel.append(header, body);
  container.appendChild(panel);

  function renderTable() {
    tableWrap.textContent = '';
    if (items.length === 0) {
      tableWrap.appendChild(el('div', { className: 'empty-state' }, 'No analysis jobs recorded yet.'));
      loadMoreBtn.hidden = true;
      return;
    }

    const table = el('table', { className: 'data-table' });
    const thead = el('thead');
    const trh = el('tr');
    for (const h of ['Source', 'Mode', 'Status', 'Progress', 'Created', 'Actions']) {
      trh.appendChild(el('th', {}, h));
    }
    thead.appendChild(trh);

    const tbody = el('tbody');
    for (const job of items) {
      const tr = el('tr');
      const srcLabel = job.source ? `${job.source.kind}: ${job.source.label}` : job.job_id;
      tr.appendChild(el('td', { className: 'mono' }, srcLabel));
      tr.appendChild(el('td', { className: 'mono' }, job.mode || 'quick'));

      const statusTd = el('td');
      const sClass = job.status === 'done' ? 'badge-green' : job.status === 'done_degraded' ? 'badge-amber' : '';
      statusTd.appendChild(el('span', { className: `badge ${sClass}` }, job.status || 'unknown'));
      tr.appendChild(statusTd);

      const prog = job.progress ? `${job.progress.done ?? 0} / ${job.progress.total ?? 0}` : 'n/a';
      tr.appendChild(el('td', { className: 'mono tabular' }, prog));
      tr.appendChild(el('td', { className: 'secondary' }, formatDate(job.created_at)));

      const actTd = el('td', { style: 'display:flex;gap:var(--sp-2);' });
      const openBtn = el('button', { type: 'button', className: 'btn btn-sm' }, 'Open');
      openBtn.addEventListener('click', () => router.navigate(`/job/${encodeURIComponent(job.job_id)}`));

      const delBtn = el('button', { type: 'button', className: 'btn btn-danger btn-sm' }, 'Delete');
      delBtn.addEventListener('click', async () => {
        delBtn.disabled = true;
        try {
          await api.deleteJob(job.job_id);
          items = items.filter((j) => j.job_id !== job.job_id);
          renderTable();
        } catch (err) {
          delBtn.disabled = false;
          ui.showError(err);
        }
      });

      actTd.append(openBtn, delBtn);
      tr.appendChild(actTd);
      tbody.appendChild(tr);
    }
    table.append(thead, tbody);
    tableWrap.appendChild(table);
    loadMoreBtn.hidden = !nextCursor;
  }

  async function loadPage(cursor = null, append = false) {
    try {
      const res = await api.listJobs(cursor);
      if (destroyed) return;
      const newItems = Array.isArray(res?.items) ? res.items : [];
      items = append ? items.concat(newItems) : newItems;
      nextCursor = res?.next_cursor || null;
      renderTable();
    } catch (err) {
      if (!destroyed) ui.showError(err, () => loadPage(cursor, append));
    }
  }

  refreshBtn.addEventListener('click', () => loadPage(null, false));
  loadMoreBtn.addEventListener('click', () => {
    if (nextCursor) loadPage(nextCursor, true);
  });

  await loadPage(null, false);

  return () => { destroyed = true; };
}
