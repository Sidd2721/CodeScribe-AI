// System status view showing 24h metrics, latency, provider mix, and cost estimate.

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = v;
    else node.setAttribute(k, String(v));
  }
  if (text) node.textContent = text;
  return node;
}

function metricCard(label, value, sub = '') {
  const card = el('div', {
    style: 'padding:var(--sp-4);border:1px solid var(--border);border-radius:var(--r-md);background:var(--bg-0);display:flex;flex-direction:column;gap:var(--sp-1);'
  });
  card.appendChild(el('div', { className: 'muted', style: 'font-size:12px;' }, label));
  card.appendChild(el('div', { className: 'mono tabular', style: 'font-size:20px;font-weight:500;' }, value));
  if (sub) card.appendChild(el('div', { className: 'muted mono', style: 'font-size:11px;' }, sub));
  return card;
}

export async function mount(container, ctx) {
  const { api, ui } = ctx;
  let destroyed = false;

  container.textContent = '';

  const panel = el('section', { className: 'panel' });
  const header = el('div', { className: 'panel-header' });
  header.appendChild(el('h1', { className: 'panel-title' }, 'System status'));
  const refreshBtn = el('button', { type: 'button', className: 'btn btn-ghost btn-sm' }, 'Refresh');
  header.appendChild(refreshBtn);

  const body = el('div', { className: 'panel-body', style: 'display:flex;flex-direction:column;gap:var(--sp-4);' });
  panel.append(header, body);
  container.appendChild(panel);

  async function load() {
    body.textContent = '';
    body.appendChild(el('div', { className: 'muted' }, 'Loading metrics...'));
    try {
      const s = await api.getStatus();
      if (destroyed) return;
      body.textContent = '';

      const grid = el('div', {
        style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:var(--sp-3);'
      });
      grid.append(
        metricCard(`Jobs (${s.window || '24h'})`, String(s.jobs ?? 0)),
        metricCard('Cache hit ratio', `${Math.round((s.cache_hit_ratio || 0) * 100)}%`),
        metricCard('Latency p50 / p95', `${s.latency_ms?.p50 ?? 0} / ${s.latency_ms?.p95 ?? 0} ms`),
        metricCard('Degraded share', `${((s.degraded_share || 0) * 100).toFixed(1)}%`),
        metricCard('Error rate', `${((s.error_rate || 0) * 100).toFixed(2)}%`),
        metricCard('Estimated cost', `$${Number(s.cost_estimate_usd || 0).toFixed(2)}`)
      );
      body.appendChild(grid);

      const mix = s.provider_mix || {};
      const mixEntries = Object.entries(mix);
      if (mixEntries.length > 0) {
        body.appendChild(el('h2', { style: 'margin:0;font-size:14px;font-weight:500;' }, 'Provider call distribution'));
        const table = el('table', { className: 'data-table' });
        const thead = el('thead');
        const trh = el('tr');
        trh.append(el('th', {}, 'Provider'), el('th', {}, 'Calls'));
        thead.appendChild(trh);
        const tbody = el('tbody');
        for (const [provider, count] of mixEntries) {
          const tr = el('tr');
          tr.append(
            el('td', { className: 'mono' }, provider),
            el('td', { className: 'mono tabular' }, String(count))
          );
          tbody.appendChild(tr);
        }
        table.append(thead, tbody);
        body.appendChild(table);
      }
    } catch (err) {
      if (!destroyed) {
        body.textContent = '';
        ui.showError(err, load);
      }
    }
  }

  refreshBtn.addEventListener('click', load);
  await load();

  return () => { destroyed = true; };
}
