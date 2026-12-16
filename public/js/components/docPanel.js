// Center-pane symbol documentation panel with strict DOMPurify + marked sanitization.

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

function renderSafeMarkdown(targetEl, markdownText) {
  if (!markdownText) return;
  const raw = String(markdownText);
  if (window.marked && window.DOMPurify) {
    const parsed = window.marked.parse(raw, { breaks: true });
    targetEl.innerHTML = window.DOMPurify.sanitize(parsed);
  } else {
    targetEl.textContent = raw;
  }
}

export function renderDocPanel(container, { symbol, overview, onSelectSymbol }) {
  container.textContent = '';

  const section = el('section', {
    'data-testid': 'doc-panel',
    style: 'padding:var(--sp-5);display:flex;flex-direction:column;gap:var(--sp-4);'
  });

  if (!symbol) {
    if (overview) {
      const h1 = el('h1', { style: 'margin:0;font-size:20px;font-weight:500;' }, overview.title || 'Repository overview');
      const summaryEl = el('div', { 'data-testid': 'doc-summary', style: 'color:var(--text-2);' });
      renderSafeMarkdown(summaryEl, overview.summary || '');
      const evidence = el('div', { 'data-testid': 'doc-evidence', className: 'muted mono', style: 'font-size:12px;' },
        'Select a symbol from the tree to inspect signature, parameters, call edges, and grounding score.');
      section.append(h1, summaryEl, evidence);

      if (Array.isArray(overview.components) && overview.components.length > 0) {
        const compTitle = el('h2', { style: 'margin:var(--sp-2) 0 0;font-size:14px;font-weight:500;' }, 'Components');
        section.appendChild(compTitle);
        for (const comp of overview.components) {
          const card = el('div', {
            style: 'padding:var(--sp-3);border:1px solid var(--border);border-radius:var(--r-md);background:var(--bg-0);display:flex;flex-direction:column;gap:var(--sp-2);'
          });
          card.appendChild(el('div', { style: 'font-weight:500;' }, comp.name || 'Component'));
          const desc = el('div', { className: 'secondary', style: 'font-size:13px;' });
          renderSafeMarkdown(desc, comp.description || '');
          card.appendChild(desc);
          if (Array.isArray(comp.symbols) && comp.symbols.length > 0) {
            const chips = el('div', { style: 'display:flex;flex-wrap:wrap;gap:var(--sp-1);' });
            for (const sid of comp.symbols) {
              const chip = el('button', { type: 'button', className: 'chip' }, sid.split('::').pop() || sid);
              chip.addEventListener('click', () => onSelectSymbol && onSelectSymbol(sid));
              chips.appendChild(chip);
            }
            card.appendChild(chips);
          }
          section.appendChild(card);
        }
      }
    } else {
      section.appendChild(el('div', { 'data-testid': 'doc-summary', className: 'muted' }, 'Select a symbol from the left tree.'));
      section.appendChild(el('div', { 'data-testid': 'doc-evidence', className: 'muted mono', style: 'font-size:12px;' }, 'No symbol selected.'));
    }
    container.appendChild(section);
    return;
  }

  // Header: qualified name + badges (grounding + provenance)
  const topRow = el('div', { style: 'display:flex;justify-content:space-between;align-items:flex-start;gap:var(--sp-3);flex-wrap:wrap;' });
  const titleCol = el('div', { style: 'display:flex;flex-direction:column;gap:var(--sp-1);' });
  const kindLine = el('div', { className: 'mono muted', style: 'font-size:12px;' },
    `${symbol.kind || 'symbol'}${symbol.is_entry_point ? ' · entry point' : ''}`);
  const nameH1 = el('h1', { className: 'mono', style: 'margin:0;font-size:18px;font-weight:500;word-break:break-word;' },
    symbol.qualified_name || symbol.id);
  titleCol.append(kindLine, nameH1);

  const badgesCol = el('div', { style: 'display:flex;align-items:center;gap:var(--sp-2);position:relative;flex-wrap:wrap;' });

  const g = symbol.grounding || { score: 0, badge: 'red', issues: [] };
  const badgeClass = g.badge === 'green' ? 'badge-green' : g.badge === 'amber' ? 'badge-amber' : 'badge-red';
  const groundingBtn = el('button', {
    type: 'button',
    className: `badge ${badgeClass}`,
    'data-testid': 'grounding-badge',
    'aria-expanded': 'false',
    style: 'cursor:pointer;'
  }, `Grounding ${Math.round((g.score || 0) * 100)}%`);

  const prov = symbol.provenance || {};
  const provBtn = el('button', {
    type: 'button',
    className: 'badge',
    'aria-expanded': 'false',
    style: 'cursor:pointer;'
  }, `${prov.provider || 'offline'}${prov.cache_hit ? ' · cached' : ''}`);

  badgesCol.append(groundingBtn, provBtn);

  // Popovers for grounding issues and provenance
  const groundingPop = el('div', {
    hidden: true,
    style: 'position:absolute;right:0;top:100%;margin-top:var(--sp-1);z-index:20;width:300px;padding:var(--sp-3);background:var(--bg-2);border:1px solid var(--border-strong);border-radius:var(--r-md);font-size:12px;'
  });
  groundingPop.appendChild(el('div', { style: 'font-weight:500;margin-bottom:var(--sp-1);' }, `Verification (${g.badge || 'unknown'})`));
  if (Array.isArray(g.issues) && g.issues.length > 0) {
    const ul = el('ul', { style: 'margin:0;padding-left:var(--sp-4);color:var(--text-2);' });
    for (const issue of g.issues) ul.appendChild(el('li', {}, issue));
    groundingPop.appendChild(ul);
  } else {
    groundingPop.appendChild(el('div', { className: 'muted' }, 'All documented parameters, identifiers, and edges verified against AST facts.'));
  }

  const provPop = el('div', {
    hidden: true,
    style: 'position:absolute;right:0;top:100%;margin-top:var(--sp-1);z-index:20;width:280px;padding:var(--sp-3);background:var(--bg-2);border:1px solid var(--border-strong);border-radius:var(--r-md);font-size:12px;'
  });
  provPop.appendChild(el('div', { style: 'font-weight:500;margin-bottom:var(--sp-1);' }, 'Provenance'));
  const provLines = [
    `Provider: ${prov.provider || 'offline'}`,
    `Model: ${prov.model || 'n/a'}`,
    `Cache hit: ${prov.cache_hit ? 'yes' : 'no'}`,
    `Prompt version: ${prov.prompt_version || 'n/a'}`,
    `Commit: ${prov.commit || 'n/a'}`
  ];
  for (const line of provLines) {
    provPop.appendChild(el('div', { className: 'mono secondary' }, line));
  }

  badgesCol.append(groundingPop, provPop);

  groundingBtn.addEventListener('click', () => {
    const next = groundingPop.hidden;
    provPop.hidden = true;
    provBtn.setAttribute('aria-expanded', 'false');
    groundingPop.hidden = !next;
    groundingBtn.setAttribute('aria-expanded', String(next));
  });
  provBtn.addEventListener('click', () => {
    const next = provPop.hidden;
    groundingPop.hidden = true;
    groundingBtn.setAttribute('aria-expanded', 'false');
    provPop.hidden = !next;
    provBtn.setAttribute('aria-expanded', String(next));
  });

  topRow.append(titleCol, badgesCol);
  section.appendChild(topRow);

  // Offline-doc notice
  if (symbol.doc_tier === 'offline') {
    const offlineBanner = el('div', { className: 'banner banner-warning' });
    const obBody = el('div', { className: 'banner-body' });
    obBody.appendChild(el('div', { className: 'banner-title' }, 'Offline AST documentation'));
    obBody.appendChild(el('div', { className: 'banner-text' },
      'Generated deterministically from Python AST facts without an AI provider.'));
    offlineBanner.appendChild(obBody);
    section.appendChild(offlineBanner);
  }

  // Evidence strip
  const evidence = el('div', {
    'data-testid': 'doc-evidence',
    className: 'mono',
    style: 'padding:var(--sp-3);border:1px solid var(--border);border-radius:var(--r-md);background:var(--bg-0);font-size:12px;display:flex;flex-direction:column;gap:var(--sp-1);'
  });
  evidence.appendChild(el('div', { style: 'color:var(--text-1);overflow-x:auto;' }, symbol.signature || symbol.qualified_name));
  const locText = `${symbol.file || ''}:${symbol.start_line ?? '?'}-${symbol.end_line ?? '?'}` +
    (Array.isArray(symbol.decorators) && symbol.decorators.length ? ` · @${symbol.decorators.join(', @')}` : '');
  evidence.appendChild(el('div', { className: 'muted' }, locText));
  section.appendChild(evidence);

  // Summary + Description
  const doc = symbol.doc || {};
  const summaryEl = el('div', {
    'data-testid': 'doc-summary',
    style: 'font-size:15px;color:var(--text-1);line-height:1.55;'
  });
  renderSafeMarkdown(summaryEl, doc.summary || symbol.existing_docstring || 'No summary available.');
  section.appendChild(summaryEl);

  if (doc.description) {
    const descEl = el('div', { className: 'secondary', style: 'line-height:1.6;' });
    renderSafeMarkdown(descEl, doc.description);
    section.appendChild(descEl);
  }

  // Parameters table
  const params = Array.isArray(doc.parameters) && doc.parameters.length > 0
    ? doc.parameters
    : (Array.isArray(symbol.params) ? symbol.params.filter((p) => p.name !== 'self') : []);

  if (params.length > 0) {
    section.appendChild(el('h2', { style: 'margin:0;font-size:14px;font-weight:500;' }, 'Parameters'));
    const table = el('table', { className: 'data-table' });
    const thead = el('thead');
    const trHead = el('tr');
    for (const h of ['Name', 'Type', 'Description']) trHead.appendChild(el('th', {}, h));
    thead.appendChild(trHead);
    const tbody = el('tbody');
    for (const p of params) {
      const tr = el('tr');
      tr.appendChild(el('td', { className: 'mono' }, p.name || ''));
      tr.appendChild(el('td', { className: 'mono secondary' }, p.type || p.annotation || 'Any'));
      const descTd = el('td', { className: 'secondary' });
      renderSafeMarkdown(descTd, p.description || (p.default ? `Default: \`${p.default}\`` : ''));
      tr.appendChild(descTd);
      tbody.appendChild(tr);
    }
    table.append(thead, tbody);
    section.appendChild(table);
  }

  // Returns & Raises
  if (doc.returns || symbol.returns_annotation) {
    const retBox = el('div', { style: 'display:flex;flex-direction:column;gap:var(--sp-1);' });
    retBox.appendChild(el('h2', { style: 'margin:0;font-size:14px;font-weight:500;' }, 'Returns'));
    const retVal = el('div', { className: 'secondary' });
    let retMd = '';
    if (typeof doc.returns === 'string') {
      retMd = doc.returns;
    } else if (doc.returns && typeof doc.returns === 'object') {
      const rType = doc.returns.type ? `\`${doc.returns.type}\`` : '';
      const rDesc = doc.returns.description || '';
      retMd = [rType, rDesc].filter(Boolean).join(' — ');
    } else if (symbol.returns_annotation) {
      retMd = `\`${symbol.returns_annotation}\``;
    }
    renderSafeMarkdown(retVal, retMd || 'None');
    retBox.appendChild(retVal);
    section.appendChild(retBox);
  }

  if (Array.isArray(doc.raises) && doc.raises.length > 0) {
    const raisesBox = el('div', { style: 'display:flex;flex-direction:column;gap:var(--sp-1);' });
    raisesBox.appendChild(el('h2', { style: 'margin:0;font-size:14px;font-weight:500;' }, 'Raises'));
    const ul = el('ul', { style: 'margin:0;padding-left:var(--sp-4);color:var(--text-2);' });
    for (const r of doc.raises) {
      const li = el('li');
      const rMd = typeof r === 'string'
        ? r
        : (r && typeof r === 'object' ? [`\`${r.type || 'Exception'}\``, r.description || ''].filter(Boolean).join(': ') : String(r));
      renderSafeMarkdown(li, rMd);
      ul.appendChild(li);
    }
    raisesBox.appendChild(ul);
    section.appendChild(raisesBox);
  }

  // Notes & Interpretation notes (supports string or string[] from offline.py)
  const notesList = Array.isArray(doc.notes) ? doc.notes : (doc.notes ? [doc.notes] : []);
  const interpList = Array.isArray(doc.interpretation_notes)
    ? doc.interpretation_notes
    : (doc.interpretation_notes ? [doc.interpretation_notes] : []);
  const allNotes = [...notesList, ...interpList].filter(Boolean);
  if (allNotes.length > 0) {
    const notesBox = el('div', { style: 'display:flex;flex-direction:column;gap:var(--sp-1);' });
    notesBox.appendChild(el('h2', { style: 'margin:0;font-size:14px;font-weight:500;' }, 'Notes'));
    const ul = el('ul', { style: 'margin:0;padding-left:var(--sp-4);color:var(--text-2);' });
    for (const n of allNotes) {
      const li = el('li');
      renderSafeMarkdown(li, String(n));
      ul.appendChild(li);
    }
    notesBox.appendChild(ul);
    section.appendChild(notesBox);
  }

  // Example with copy button
  if (doc.example) {
    const exWrap = el('div', { style: 'display:flex;flex-direction:column;gap:var(--sp-2);' });
    const exHead = el('div', { style: 'display:flex;justify-content:space-between;align-items:center;' });
    exHead.appendChild(el('h2', { style: 'margin:0;font-size:14px;font-weight:500;' }, 'Example'));
    const copyBtn = el('button', { type: 'button', className: 'btn btn-ghost btn-sm' }, 'Copy');
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(doc.example);
        copyBtn.textContent = 'Copied';
        setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1500);
      } catch {
        copyBtn.textContent = 'Copy failed';
      }
    });
    exHead.appendChild(copyBtn);

    const pre = el('pre');
    const codeEl = el('code', { className: 'language-python' }, doc.example);
    pre.appendChild(codeEl);
    if (window.hljs && typeof window.hljs.highlightElement === 'function') {
      try { window.hljs.highlightElement(codeEl); } catch { /* ignore highlight error */ }
    }
    exWrap.append(exHead, pre);
    section.appendChild(exWrap);
  }

  // Callers & Callees chips
  function buildEdgeGroup(label, items, key) {
    if (!Array.isArray(items) || items.length === 0) return null;
    const group = el('div', { style: 'display:flex;flex-direction:column;gap:var(--sp-2);' });
    group.appendChild(el('h2', { style: 'margin:0;font-size:14px;font-weight:500;' }, label));
    const chips = el('div', { style: 'display:flex;flex-wrap:wrap;gap:var(--sp-2);' });
    for (const edge of items) {
      const targetId = edge[key];
      const conf = edge.confidence || 'resolved';
      const cls = conf === 'ambiguous'
        ? 'chip chip-ambiguous'
        : (conf === 'external' || conf === 'unresolved')
          ? 'chip chip-external'
          : 'chip';
      const chip = el('button', {
        type: 'button',
        className: cls,
        title: `${targetId} (${conf})`
      }, targetId.includes('::') ? targetId.split('::').pop() : targetId);
      if (conf === 'external' || conf === 'unresolved') {
        chip.disabled = true;
        chip.style.cursor = 'default';
      } else {
        chip.addEventListener('click', () => onSelectSymbol && onSelectSymbol(targetId));
      }
      chips.appendChild(chip);
    }
    group.appendChild(chips);
    return group;
  }

  const callersGroup = buildEdgeGroup('Called by', symbol.called_by, 'source');
  if (callersGroup) section.appendChild(callersGroup);
  const calleesGroup = buildEdgeGroup('Calls', symbol.calls, 'target');
  if (calleesGroup) section.appendChild(calleesGroup);

  container.appendChild(section);
}
