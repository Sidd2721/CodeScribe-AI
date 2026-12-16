import { getState, setState } from './state.js';

const DEV_USER_KEY = 'codescribe_dev_user';
let clerkInstance = null;
let authConfig = null;

function decodeFrontendApiDomain(publishableKey) {
  if (!publishableKey || typeof publishableKey !== 'string') return null;
  const parts = publishableKey.split('_');
  if (parts.length < 3) return null;
  try {
    const b64 = parts.slice(2).join('_').replace(/-/g, '+').replace(/_/g, '/');
    const decoded = atob(b64).replace(/\$$/, '');
    if (decoded && decoded.includes('.')) {
      return decoded;
    }
  } catch {
    return null;
  }
  return null;
}

function injectScript(src, attrs = {}) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.src = src;
    for (const [k, v] of Object.entries(attrs)) {
      script.setAttribute(k, v);
    }
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(script);
  });
}

async function loadClerkSdk(publishableKey) {
  if (window.Clerk) return window.Clerk;
  const domain = decodeFrontendApiDomain(publishableKey);
  if (!domain) {
    throw new Error('Invalid Clerk publishable key');
  }

  const existing = document.querySelector('script[data-clerk-publishable-key]');
  if (existing) {
    if (window.Clerk) return window.Clerk;
    await new Promise((resolve, reject) => {
      existing.addEventListener('load', resolve, { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Clerk SDK')), { once: true });
    });
    return window.Clerk;
  }

  // Load @clerk/ui (optional in older bundles, required in Clerk JS v6+) and @clerk/clerk-js from FAPI domain
  await Promise.allSettled([
    injectScript(`https://${domain}/npm/@clerk/ui@1/dist/ui.browser.js`),
    injectScript(`https://${domain}/npm/@clerk/clerk-js@6/dist/clerk.browser.js`, {
      'data-clerk-publishable-key': publishableKey,
    }),
  ]);

  if (!window.Clerk) {
    throw new Error('Clerk SDK did not initialize');
  }
  return window.Clerk;
}

function syncClerkUser(clerk) {
  const u = clerk?.user || null;
  if (u) {
    const email = u.primaryEmailAddress?.emailAddress || null;
    const name = u.fullName || u.username || email || 'Signed in';
    setState({
      user: {
        ...getState().user,
        signed_in: true,
        user_id: u.id,
        name,
        email,
      },
    });
  } else {
    setState({
      user: {
        signed_in: false,
        user_id: null,
        name: null,
        email: null,
        quota: null,
      },
    });
  }
}

export async function initAuth(api) {
  try {
    authConfig = await api.getConfig();
    setState({ config: authConfig });
  } catch {
    authConfig = { auth_mode: 'clerk', clerk_publishable_key: '', limits: {}, ai_enabled: true };
    setState({ config: authConfig });
  }

  const state = getState();

  if (state.mock) {
    let me = null;
    try {
      me = await api.getMe();
    } catch {
      me = { signed_in: true, user_id: 'user_mock_01', quota: { standard_jobs_remaining_today: 5, limit: 5 } };
    }
    setState({
      user: {
        signed_in: Boolean(me.signed_in ?? true),
        user_id: me.user_id || 'user_mock_01',
        name: 'Mock Developer',
        email: 'dev@codescribe.local',
        quota: me.quota || null,
      },
    });
    return;
  }

  if (authConfig?.auth_mode === 'dev') {
    const params = new URLSearchParams(window.location.search);
    const qUser = params.get('dev_user');
    if (qUser) {
      try {
        window.localStorage.setItem(DEV_USER_KEY, qUser);
      } catch {
        // Ignore storage errors
      }
    }
    const devUser = getDevUser();
    if (devUser) {
      setState({
        user: {
          signed_in: true,
          user_id: devUser,
          name: devUser,
          email: null,
          quota: null,
        },
      });
    }
    return;
  }

  if (authConfig?.auth_mode === 'clerk' && authConfig?.clerk_publishable_key) {
    try {
      const clerkOrCtor = await loadClerkSdk(authConfig.clerk_publishable_key);
      const clerk = typeof clerkOrCtor === 'function'
        ? new clerkOrCtor(authConfig.clerk_publishable_key)
        : clerkOrCtor;
      if (clerk) {
        const loadOpts = window.__internal_ClerkUICtor
          ? { ui: { ClerkUI: window.__internal_ClerkUICtor } }
          : undefined;
        await clerk.load(loadOpts);
        clerkInstance = clerk;
        syncClerkUser(clerk);
        clerk.addListener(() => syncClerkUser(clerk));
      }
    } catch (err) {
      console.warn('Clerk initialization skipped:', err.message);
    }
  }
}

export function getConfig() {
  return authConfig || getState().config;
}

export function getUser() {
  return getState().user;
}

export function isSignedIn() {
  return Boolean(getState().user?.signed_in);
}

export function getDevUser() {
  try {
    return window.localStorage.getItem(DEV_USER_KEY) || null;
  } catch {
    return null;
  }
}

export async function getToken() {
  if (getState().mock) return 'mock-session-token';
  if (!clerkInstance?.session) return null;
  // Fresh session token per request; never cached
  return clerkInstance.session.getToken();
}

export async function openSignIn() {
  const state = getState();
  if (state.mock) {
    setState({
      user: {
        signed_in: true,
        user_id: 'user_mock_01',
        name: 'Mock Developer',
        email: 'dev@codescribe.local',
        quota: state.user?.quota || { standard_jobs_remaining_today: 5, limit: 5 },
      },
    });
    return;
  }

  if (authConfig?.auth_mode === 'dev') {
    const entered = window.prompt('Enter dev user id (X-Dev-User):', 'user_dev_01');
    if (entered && entered.trim()) {
      const id = entered.trim();
      try {
        window.localStorage.setItem(DEV_USER_KEY, id);
      } catch {
        // Ignore
      }
      setState({
        user: { signed_in: true, user_id: id, name: id, email: null, quota: null },
      });
    }
    return;
  }

  if (clerkInstance) {
    clerkInstance.openSignIn();
  }
}

export async function signOut() {
  const state = getState();
  if (state.mock) {
    setState({
      user: { signed_in: false, user_id: null, name: null, email: null, quota: null },
    });
    return;
  }

  if (authConfig?.auth_mode === 'dev') {
    try {
      window.localStorage.removeItem(DEV_USER_KEY);
    } catch {
      // Ignore
    }
    setState({
      user: { signed_in: false, user_id: null, name: null, email: null, quota: null },
    });
    return;
  }

  if (clerkInstance) {
    await clerkInstance.signOut();
    syncClerkUser(clerkInstance);
  }
}
