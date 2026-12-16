/**
 * CodeScribe AI v2 — Account & Privacy View (#/account)
 */

import { Button, Card, Chip, Dialog, ErrorPanel } from '../components/index.js';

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

function clearAllCs2Storage() {
  for (const storage of [window.localStorage, window.sessionStorage]) {
    try {
      const toRemove = [];
      for (let i = 0; i < storage.length; i += 1) {
        const key = storage.key(i);
        if (key && key.startsWith('cs2:')) toRemove.push(key);
      }
      for (const k of toRemove) storage.removeItem(k);
    } catch {
      // Ignore storage restrictions
    }
  }
}

export async function renderAccountView({ root, store, api, router, signal }) {
  const feedbackHost = el('div');
  const state = store.getState();
  const user = state.user || {};
  const signedIn = Boolean(user.signedIn);

  const identityCard = Card({
    title: 'Identity & Session',
    body: el('div', { className: 'cs-stack' }, [
      el('div', { className: 'cs-row-gap' }, [
        Chip({ label: signedIn ? 'Signed in' : 'Anonymous session', tone: signedIn ? 'ok' : 'neutral' }),
        user.userId ? el('span', { className: 'mono', textContent: user.email || user.userId }) : null,
      ]),
      el('p', {
        className: 'cs-muted-sm',
        textContent: signedIn
          ? 'You have access to Smart AI explanations, GitHub imports, .zip uploads, and persistent history.'
          : 'Anonymous sessions support Instant offline analysis of pasted Python snippets.',
      }),
    ]),
    actions: signedIn
      ? Button({
          label: 'Sign out',
          variant: 'secondary',
          onClick: () => {
            store.setState({ user: { signedIn: false, userId: null, quota: null } });
            router.navigate('/');
          },
        })
      : null,
  });

  const storedCard = Card({
    title: 'What is stored',
    body: el('ul', { style: 'margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px;color:var(--cs-text-secondary);font-size:0.875rem;' }, [
      el('li', { textContent: 'Browser preferences (cs2:theme, cs2:lens, cs2:level, cs2:reduce_motion) in localStorage.' }),
      el('li', { textContent: 'Recent job IDs (cs2:recent_jobs) without source code payloads.' }),
      el('li', { textContent: 'Server-side job metadata and generated documentation for signed-in analyses.' }),
    ]),
  });

  const exportBtn = Button({
    label: 'Export my data',
    variant: 'secondary',
    onClick: async () => {
      feedbackHost.replaceChildren();
      try {
        const data = api ? await api.exportMe({ signal }) : { local: true, recentJobs: store.getState().recentJobs || [] };
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = el('a', { href: url, download: 'codescribe-my-data.json' });
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      } catch (err) {
        feedbackHost.replaceChildren(
          ErrorPanel({
            title: err?.code || 'Export failed',
            detail: err?.detail || err?.message || 'Sign in to export server-side account data.',
          }),
        );
      }
    },
  });

  const eraseBtn = Button({
    label: 'Erase my data',
    variant: 'danger',
    onClick: () => {
      const dlg = Dialog({
        title: 'Erase all personal data',
        message: 'This permanently deletes your server-side analysis history and clears all local cs2: preferences. Type ERASE to confirm.',
        confirmText: 'ERASE',
        confirmLabel: 'Erase my data',
        open: true,
        onConfirm: async () => {
          dlg.remove();
          feedbackHost.replaceChildren();
          try {
            if (api && signedIn) {
              await api.eraseMe({ signal });
            }
            clearAllCs2Storage();
            store.setState({ activeJob: null, recentJobs: [], tree: null, graph: null, overview: null, insights: null });
            feedbackHost.replaceChildren(Chip({ label: 'All local and account data erased.', tone: 'ok' }));
          } catch (err) {
            clearAllCs2Storage();
            feedbackHost.replaceChildren(
              ErrorPanel({
                title: err?.code || 'Server erase incomplete',
                detail: err?.detail || err?.message || 'Local cs2: keys cleared; sign in to erase server records.',
              }),
            );
          }
        },
        onCancel: () => dlg.remove(),
      });
      document.body.appendChild(dlg);
    },
  });

  const privacyCard = Card({
    title: 'Privacy & Data Controls',
    body: el('p', { className: 'cs-muted-sm', textContent: 'Download a copy of your stored account data or permanently erase it.' }),
    actions: el('div', { className: 'cs-row-gap' }, [exportBtn, eraseBtn]),
  });

  root.replaceChildren(
    el('div', { className: 'cs-stack' }, [
      el('h1', { textContent: 'Account & Privacy', style: 'margin:0;font-size:1.5rem;' }),
      feedbackHost,
      identityCard,
      storedCard,
      privacyCard,
    ]),
  );
}
