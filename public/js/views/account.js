// Account view: quota, export my data, and erase my data with confirmation dialog.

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

export async function mount(container, ctx) {
  const { api, auth, router, ui } = ctx;
  let destroyed = false;

  container.textContent = '';

  const panel = el('section', { className: 'panel' });
  const header = el('div', { className: 'panel-header' });
  header.appendChild(el('h1', { className: 'panel-title' }, 'Account and data'));

  const body = el('div', { className: 'panel-body', style: 'display:flex;flex-direction:column;gap:var(--sp-4);' });
  panel.append(header, body);
  container.appendChild(panel);

  if (!auth.isSignedIn()) {
    const info = el('div', { className: 'banner banner-info' });
    const ib = el('div', { className: 'banner-body' });
    ib.appendChild(el('div', { className: 'banner-text' }, 'Sign in to view your daily AI quota, export your data, or erase your account data.'));
    const btn = el('button', { type: 'button', className: 'btn btn-sm' }, 'Sign in');
    btn.addEventListener('click', () => auth.openSignIn());
    info.append(ib, btn);
    body.appendChild(info);
    return;
  }

  try {
    const me = await api.getMe();
    if (destroyed) return;

    const quota = me.quota || { standard_jobs_remaining_today: 0, limit: 5 };
    const infoCard = el('div', {
      style: 'padding:var(--sp-4);border:1px solid var(--border);border-radius:var(--r-md);background:var(--bg-0);display:flex;flex-direction:column;gap:var(--sp-2);'
    });
    infoCard.append(
      el('div', { className: 'muted', style: 'font-size:12px;' }, 'User ID'),
      el('div', { className: 'mono' }, me.user_id || 'n/a'),
      el('div', { className: 'muted', style: 'font-size:12px;margin-top:var(--sp-2);' }, 'Daily AI job quota'),
      el('div', { className: 'mono tabular' },
        `${quota.standard_jobs_remaining_today ?? 0} remaining of ${quota.limit ?? 5} today`)
    );

    const exportCard = el('div', {
      style: 'padding:var(--sp-4);border:1px solid var(--border);border-radius:var(--r-md);display:flex;justify-content:space-between;align-items:center;gap:var(--sp-3);flex-wrap:wrap;'
    });
    const exportText = el('div');
    exportText.append(
      el('div', { style: 'font-weight:500;' }, 'Export my data'),
      el('div', { className: 'muted', style: 'font-size:12px;' }, 'Download JSON of your job metadata and audit log entries.')
    );
    const exportBtn = el('button', { type: 'button', className: 'btn' }, 'Export JSON');
    exportBtn.addEventListener('click', async () => {
      exportBtn.disabled = true;
      try {
        const data = await api.exportMyData();
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'codescribe-my-data.json';
        a.click();
        URL.revokeObjectURL(url);
      } catch (err) {
        ui.showError(err);
      } finally {
        exportBtn.disabled = false;
      }
    });
    exportCard.append(exportText, exportBtn);

    const eraseCard = el('div', {
      style: 'padding:var(--sp-4);border:1px solid var(--border);border-radius:var(--r-md);display:flex;flex-direction:column;gap:var(--sp-3);'
    });
    eraseCard.append(
      el('div', { style: 'font-weight:500;' }, 'Erase my data'),
      el('div', { className: 'muted', style: 'font-size:12px;' },
        'Permanently delete all jobs, symbols, graph edges, idempotency keys, and usage records associated with your account.')
    );
    const eraseBtn = el('button', { type: 'button', className: 'btn btn-danger', style: 'align-self:flex-start;' }, 'Erase my data');
    const confirmBox = el('div', {
      hidden: true,
      role: 'dialog',
      'aria-label': 'Confirm data erasure',
      style: 'padding:var(--sp-3);border:1px solid var(--err);border-radius:var(--r-md);background:var(--err-subtle);display:flex;flex-direction:column;gap:var(--sp-2);'
    });
    confirmBox.appendChild(el('div', { style: 'font-size:13px;' }, 'This action cannot be undone. Confirm permanent erasure of all your data.'));
    const confirmBtns = el('div', { style: 'display:flex;gap:var(--sp-2);' });
    const confirmYes = el('button', { type: 'button', className: 'btn btn-danger btn-sm' }, 'Confirm erase');
    const confirmNo = el('button', { type: 'button', className: 'btn btn-ghost btn-sm' }, 'Cancel');
    confirmBtns.append(confirmYes, confirmNo);
    confirmBox.appendChild(confirmBtns);
    eraseCard.append(eraseBtn, confirmBox);

    eraseBtn.addEventListener('click', () => {
      eraseBtn.hidden = true;
      confirmBox.hidden = false;
    });
    confirmNo.addEventListener('click', () => {
      confirmBox.hidden = true;
      eraseBtn.hidden = false;
    });
    confirmYes.addEventListener('click', async () => {
      confirmYes.disabled = true;
      try {
        await api.eraseMyData();
        router.navigate('/');
      } catch (err) {
        confirmYes.disabled = false;
        ui.showError(err);
      }
    });

    body.append(infoCard, exportCard, eraseCard);
  } catch (err) {
    if (!destroyed) ui.showError(err, () => mount(container, ctx));
  }

  return () => { destroyed = true; };
}
