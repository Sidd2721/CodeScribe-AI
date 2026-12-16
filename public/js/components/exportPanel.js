// Right-pane export and job deletion panel.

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

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function renderExportPanel(container, { jobId, api, router, ui }) {
  container.textContent = '';

  const wrap = el('div', { style: 'display:flex;flex-direction:column;gap:var(--sp-4);' });

  const exportBox = el('div', { style: 'display:flex;flex-direction:column;gap:var(--sp-2);' });
  exportBox.appendChild(el('h3', { style: 'margin:0;font-size:13px;font-weight:500;' }, 'Download documentation'));
  exportBox.appendChild(el('p', { className: 'muted', style: 'margin:0;font-size:12px;' },
    'Export verified symbols, call graph, and diagrams.'));

  const btnRow = el('div', { style: 'display:flex;flex-wrap:wrap;gap:var(--sp-2);' });
  const mdBtn = el('button', {
    type: 'button',
    className: 'btn btn-primary',
    'data-testid': 'export-md'
  }, 'Markdown (.zip)');
  const jsonBtn = el('button', {
    type: 'button',
    className: 'btn',
    'data-testid': 'export-json'
  }, 'JSON (.json)');
  btnRow.append(mdBtn, jsonBtn);

  const exportStatus = el('div', { className: 'muted mono', style: 'font-size:12px;', hidden: true });
  exportBox.append(btnRow, exportStatus);

  // Danger zone: delete job
  const dangerBox = el('div', {
    style: 'padding:var(--sp-3);border:1px solid var(--border);border-radius:var(--r-md);display:flex;flex-direction:column;gap:var(--sp-2);'
  });
  dangerBox.appendChild(el('h3', { style: 'margin:0;font-size:13px;font-weight:500;' }, 'Delete job'));
  dangerBox.appendChild(el('p', { className: 'muted', style: 'margin:0;font-size:12px;' },
    'Permanently remove this job, its symbols, and graph edges.'));
  const delBtn = el('button', { type: 'button', className: 'btn btn-danger btn-sm', style: 'align-self:flex-start;' }, 'Delete this job');
  const confirmRow = el('div', { hidden: true, style: 'display:flex;gap:var(--sp-2);align-items:center;flex-wrap:wrap;' });
  confirmRow.appendChild(el('span', { className: 'secondary', style: 'font-size:12px;' }, 'Confirm deletion?'));
  const confirmYes = el('button', { type: 'button', className: 'btn btn-danger btn-sm' }, 'Delete');
  const confirmNo = el('button', { type: 'button', className: 'btn btn-ghost btn-sm' }, 'Cancel');
  confirmRow.append(confirmYes, confirmNo);
  dangerBox.append(delBtn, confirmRow);

  wrap.append(exportBox, dangerBox);
  container.appendChild(wrap);

  async function doExport(format, filename) {
    exportStatus.hidden = false;
    exportStatus.textContent = `Preparing ${format.toUpperCase()} export...`;
    try {
      const result = await api.exportJob(jobId, format);
      if (result instanceof Blob) {
        triggerDownload(result, filename);
      } else {
        const jsonStr = typeof result === 'string' ? result : JSON.stringify(result, null, 2);
        triggerDownload(new Blob([jsonStr], { type: 'application/json' }), filename);
      }
      exportStatus.textContent = `Downloaded ${filename}`;
    } catch (err) {
      exportStatus.textContent = err?.detail || 'Export failed.';
      if (ui) ui.showError(err);
    }
  }

  mdBtn.addEventListener('click', () => doExport('md', `codescribe-${jobId.slice(0, 8)}-md.zip`));
  jsonBtn.addEventListener('click', () => doExport('json', `codescribe-${jobId.slice(0, 8)}.json`));

  delBtn.addEventListener('click', () => {
    delBtn.hidden = true;
    confirmRow.hidden = false;
  });
  confirmNo.addEventListener('click', () => {
    confirmRow.hidden = true;
    delBtn.hidden = false;
  });
  confirmYes.addEventListener('click', async () => {
    confirmYes.disabled = true;
    try {
      await api.deleteJob(jobId);
      router.navigate('/history');
    } catch (err) {
      confirmYes.disabled = false;
      if (ui) ui.showError(err);
    }
  });
}
