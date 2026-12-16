import { getState, setState, subscribe, toggleTheme } from './state.js';
import * as auth from './auth.js';
import { api } from './api.js';
import { router, startRouter } from './router.js';

async function applyDefaultUi() {
  const params = new URLSearchParams(window.location.search);
  const requestedUi = params.get('ui');

  if (requestedUi === 'legacy') return false;

  if (requestedUi === 'v2') {
    window.location.replace(`./v2/index.html${window.location.search}${window.location.hash}`);
    return true;
  }

  try {
    const response = await fetch('./ui-flags.json', { cache: 'no-store' });
    if (!response.ok) return false;
    const flags = await response.json();
    if (flags.default === 'v2') {
      window.location.replace(`./v2/index.html${window.location.search}${window.location.hash}`);
      return true;
    }
  } catch {
    // Keep the legacy shell available if the rollout flag cannot be read.
  }

  return false;
}

// Prevent the legacy application from booting while the root route redirects.
if (await applyDefaultUi()) await new Promise(() => {});

let currentRetryFn = null;

const ui = {
  showError(err, onRetry = null) {
    const banner = document.getElementById('error-banner');
    const titleEl = document.getElementById('error-banner-title');
    const detailEl = document.getElementById('error-banner-detail');
    const retryBtn = document.getElementById('retry-button');
    if (!banner || !titleEl || !detailEl || !retryBtn) return;

    titleEl.textContent = err?.title || 'Request failed';
    detailEl.textContent = err?.detail || err?.message || '';
    currentRetryFn = typeof onRetry === 'function' ? onRetry : null;
    retryBtn.hidden = !currentRetryFn;
    banner.hidden = false;
  },

  clearError() {
    const banner = document.getElementById('error-banner');
    const retryBtn = document.getElementById('retry-button');
    currentRetryFn = null;
    if (retryBtn) retryBtn.hidden = true;
    if (banner) banner.hidden = true;
  },

  showSlowNotice(show) {
    setState({ slowRequest: Boolean(show) });
  },

  setUnreachable(flag) {
    setState({ unreachable: Boolean(flag) });
  },
};

function syncHeaderAndBanners(state) {
  const mockRibbon = document.getElementById('mock-ribbon');
  const mockScenario = document.getElementById('mock-scenario-label');
  if (mockRibbon) {
    mockRibbon.hidden = !state.mock;
    if (mockScenario) {
      mockScenario.textContent = `scenario: ${state.scenario}`;
    }
  }

  const unreachableBanner = document.getElementById('unreachable-banner');
  if (unreachableBanner) {
    unreachableBanner.hidden = !state.unreachable;
  }

  const slowNotice = document.getElementById('slow-notice');
  if (slowNotice) {
    slowNotice.hidden = !state.slowRequest;
  }

  const signInBtn = document.getElementById('signin-button');
  const userMenu = document.getElementById('user-menu');
  const userLabel = document.getElementById('user-label');
  const userAvatar = document.getElementById('user-avatar');

  if (signInBtn && userMenu) {
    const signedIn = Boolean(state.user?.signed_in);
    signInBtn.hidden = signedIn;
    userMenu.hidden = !signedIn;
    if (signedIn) {
      const label = state.user.name || state.user.email || state.user.user_id || 'Account';
      if (userLabel) userLabel.textContent = label;
      if (userAvatar) userAvatar.textContent = label.slice(0, 1).toUpperCase();
    }
  }
}

function wireShellControls() {
  const themeBtn = document.getElementById('theme-toggle');
  themeBtn?.addEventListener('click', () => {
    toggleTheme();
  });

  const signInBtn = document.getElementById('signin-button');
  signInBtn?.addEventListener('click', () => {
    auth.openSignIn();
  });

  const menuTrigger = document.getElementById('user-menu-trigger');
  const menuDropdown = document.getElementById('user-menu-dropdown');

  function closeMenu() {
    if (menuDropdown && menuTrigger) {
      menuDropdown.hidden = true;
      menuTrigger.setAttribute('aria-expanded', 'false');
    }
  }

  menuTrigger?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!menuDropdown) return;
    const nextOpen = menuDropdown.hidden;
    menuDropdown.hidden = !nextOpen;
    menuTrigger.setAttribute('aria-expanded', String(nextOpen));
  });

  document.addEventListener('click', (e) => {
    if (menuDropdown && !menuDropdown.hidden && !e.target.closest('#user-menu')) {
      closeMenu();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeMenu();
  });

  menuDropdown?.addEventListener('click', (e) => {
    if (e.target.closest('a')) closeMenu();
  });

  const signOutBtn = document.getElementById('signout-button');
  signOutBtn?.addEventListener('click', async () => {
    closeMenu();
    await auth.signOut();
  });

  const retryBtn = document.getElementById('retry-button');
  retryBtn?.addEventListener('click', () => {
    const fn = currentRetryFn;
    ui.clearError();
    if (fn) fn();
  });

  const dismissBtn = document.getElementById('error-dismiss');
  dismissBtn?.addEventListener('click', () => ui.clearError());

  const unreachableRetry = document.getElementById('unreachable-retry');
  unreachableRetry?.addEventListener('click', async () => {
    try {
      await api.getConfig();
      setState({ unreachable: false });
    } catch {
      // Banner remains visible
    }
  });
}

async function bootstrap() {
  wireShellControls();
  subscribe(syncHeaderAndBanners);
  syncHeaderAndBanners(getState());

  await auth.initAuth(api);

  startRouter({
    state: { getState, setState, subscribe },
    api,
    auth,
    router,
    ui,
  });
}

bootstrap();
