/**
 * CodeScribe AI v2 — Entry Point
 */

import { createApiClient } from './client/index.js';
import { createStore, createActions, readStored } from './store/index.js';
import { setReduceMotion } from './fx/motion.js';
import { createRouter } from './router.js';
import { mountShell } from './views/shell.js';

function applyThemeAttr(theme) {
  if (theme === 'system') {
    document.documentElement.removeAttribute('data-theme');
  } else {
    document.documentElement.dataset.theme = theme === 'dark' ? 'dark' : 'light';
  }
}

export async function boot() {
  const headerEl = document.getElementById('app-header');
  const mainEl = document.getElementById('app-main');
  if (!headerEl || !mainEl) return;

  const urlParams = new URLSearchParams(window.location.search);
  const mockMode = urlParams.get('mock') === '1';

  const api = createApiClient({ mockMode });
  const store = createStore();
  const actions = createActions(store, api);

  // Sync initial theme, reduce-motion, and reading level
  applyThemeAttr(store.getState().theme || 'light');
  setReduceMotion(Boolean(readStored('cs2:reduce_motion', false)));

  const shell = mountShell({
    headerEl,
    mainEl,
    store,
    actions,
    api,
    onThemeChange: (nextTheme) => {
      store.setTheme(nextTheme === 'dark' ? 'dark' : 'light');
      applyThemeAttr(nextTheme);
    },
  });

  const router = createRouter((route) => {
    shell.renderRoute(route);
  });

  shell.setRouter(router);
  router.start();

  // Non-blocking bootstrap of config + session
  actions.bootstrapApp().catch(() => {});
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { boot(); });
  } else {
    boot();
  }
}
