// Right-pane insights: central symbols, cycles, entry points, dead-code candidates, coverage, hotspots.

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

function shortName(id) {
  return id && id.includes('::') ? id.split('::').pop() : id;
}

export function renderInsightsPanel(container, { insights, onSelectSymbol }) {
  container.textContent = '';

  if (!insights) {
    container.appendChild(el('div', { className: 'muted', style: 'font-size:13px;' }, 'Insights not available yet.'));
    return;
  }

  const wrap = el('div', { style: 'display:flex;flex-direction:column;gap:var(--sp-4);' });

  // Coverage before/after
  if (insights.coverage) {
    const beforePct = Math.round((insights.coverage.before || 0) * 100);
    const afterPct = Math.round((insights.coverage.after || 0) * 100);
    const covBox = el('div', {
      style: 'display:grid;grid-template-columns:1fr 1fr;gap:var(--sp-2);'
    });
    const c1 = el('div', { style: 'padding:var(--sp-3);border:1px solid var(--border);border-radius:var(--r-md);background:var(--bg-0);' });
    c1.append(
      el('div', { className: 'muted', style: 'font-size:12px;' }, 'Docstring coverage before'),
      el('div', { className: 'mono tabular', style: 'font-size:18px;font-weight:500;' }, `${beforePct}%`)
    );
    const c2 = el('div', { style: 'padding:var(--sp-3);border:1px solid var(--border);border-radius:var(--r-md);background:var(--bg-0);' });
    c2.append(
      el('div', { className: 'muted', style: 'font-size:12px;' }, 'Coverage after'),
      el('div', { className: 'mono tabular', style: 'font-size:18px;font-weight:500;color:var(--ok);' }, `${afterPct}%`)
    );
    covBox.append(c1, c2);
    wrap.appendChild(covBox);
  }

  // Central symbols
  if (Array.isArray(insights.central) && insights.central.length > 0) {
    const sec = el('div', { style: 'display:flex;flex-direction:column;gap:var(--sp-2);' });
    sec.appendChild(el('h3', { style: 'margin:0;font-size:13px;font-weight:500;' }, 'Central symbols (PageRank)'));
    const list = el('div', { style: 'display:flex;flex-direction:column;gap:var(--sp-1);' });
    for (const item of insights.central) {
      const row = el('button', {
        type: 'button',
        className: 'btn btn-ghost btn-sm',
        style: 'justify-content:space-between;width:100%;text-align:left;'
      });
      row.append(
        el('span', { className: 'mono' }, shortName(item.id)),
        el('span', { className: 'mono tabular muted' }, Number(item.rank || 0).toFixed(3))
      );
      row.addEventListener('click', () => onSelectSymbol && onSelectSymbol(item.id));
      list.appendChild(row);
    }
    sec.appendChild(list);
    wrap.appendChild(sec);
  }

  // Entry points
  if (Array.isArray(insights.entry_points) && insights.entry_points.length > 0) {
    const sec = el('div', { style: 'display:flex;flex-direction:column;gap:var(--sp-2);' });
    sec.appendChild(el('h3', { style: 'margin:0;font-size:13px;font-weight:500;' }, 'Entry points'));
    const chips = el('div', { style: 'display:flex;flex-wrap:wrap;gap:var(--sp-1);' });
    for (const id of insights.entry_points) {
      const chip = el('button', { type: 'button', className: 'chip' }, shortName(id));
      chip.addEventListener('click', () => onSelectSymbol && onSelectSymbol(id));
      chips.appendChild(chip);
    }
    sec.appendChild(chips);
    wrap.appendChild(sec);
  }

  // Cycles
  if (Array.isArray(insights.cycles) && insights.cycles.length > 0) {
    const sec = el('div', { style: 'display:flex;flex-direction:column;gap:var(--sp-2);' });
    sec.appendChild(el('h3', { style: 'margin:0;font-size:13px;font-weight:500;' }, 'Dependency cycles'));
    for (const cycle of insights.cycles) {
      const box = el('div', {
        style: 'padding:var(--sp-2);border:1px solid var(--border);border-radius:var(--r-sm);background:var(--bg-0);display:flex;flex-wrap:wrap;gap:var(--sp-1);align-items:center;'
      });
      cycle.forEach((id, idx) => {
        const chip = el('button', { type: 'button', className: 'chip chip-ambiguous' }, shortName(id));
        chip.addEventListener('click', () => onSelectSymbol && onSelectSymbol(id));
        box.appendChild(chip);
        if (idx < cycle.length - 1) box.appendChild(el('span', { className: 'muted mono' }, '->'));
      });
      sec.appendChild(box);
    }
    wrap.appendChild(sec);
  }

  // Dead-code candidates with dynamic-Python caveat
  if (Array.isArray(insights.dead_code_candidates) && insights.dead_code_candidates.length > 0) {
    const sec = el('div', { style: 'display:flex;flex-direction:column;gap:var(--sp-2);' });
    sec.appendChild(el('h3', { style: 'margin:0;font-size:13px;font-weight:500;' }, 'Unreferenced candidates'));
    sec.appendChild(el('p', { className: 'muted', style: 'margin:0;font-size:12px;' },
      'Python is dynamic: symbols with no static incoming edges may still be called via getattr, decorators, or plugins.'));
    const chips = el('div', { style: 'display:flex;flex-wrap:wrap;gap:var(--sp-1);' });
    for (const id of insights.dead_code_candidates) {
      const chip = el('button', { type: 'button', className: 'chip chip-external' }, shortName(id));
      chip.addEventListener('click', () => onSelectSymbol && onSelectSymbol(id));
      chips.appendChild(chip);
    }
    sec.appendChild(chips);
    wrap.appendChild(sec);
  }

  // Hotspots table
  if (Array.isArray(insights.hotspots) && insights.hotspots.length > 0) {
    const sec = el('div', { style: 'display:flex;flex-direction:column;gap:var(--sp-2);' });
    sec.appendChild(el('h3', { style: 'margin:0;font-size:13px;font-weight:500;' }, 'Complexity hotspots'));
    const table = el('table', { className: 'data-table' });
    const thead = el('thead');
    const trh = el('tr');
    for (const h of ['Symbol', 'Lines', 'Branches', 'Params']) trh.appendChild(el('th', {}, h));
    thead.appendChild(trh);
    const tbody = el('tbody');
    for (const hs of insights.hotspots) {
      const tr = el('tr');
      const symTd = el('td');
      const linkBtn = el('button', {
        type: 'button',
        className: 'btn btn-ghost btn-sm mono',
        style: 'padding:2px 4px;'
      }, shortName(hs.id));
      linkBtn.addEventListener('click', () => onSelectSymbol && onSelectSymbol(hs.id));
      symTd.appendChild(linkBtn);
      tr.append(
        symTd,
        el('td', { className: 'mono tabular' }, String(hs.lines ?? 0)),
        el('td', { className: 'mono tabular' }, String(hs.branches ?? 0)),
        el('td', { className: 'mono tabular' }, String(hs.params ?? 0))
      );
      tbody.appendChild(tr);
    }
    table.append(thead, tbody);
    sec.appendChild(table);
    wrap.appendChild(sec);
  }

  container.appendChild(wrap);
}
