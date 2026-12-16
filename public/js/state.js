const THEME_KEY = 'codescribe_theme';

const params = new URLSearchParams(window.location.search);

const initialTheme = (() => {
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // Ignore storage errors in restricted contexts
  }
  return 'dark';
})();

document.documentElement.dataset.theme = initialTheme;

const store = {
  theme: initialTheme,
  mock: params.get('mock') === '1',
  scenario: params.get('scenario') || 'default',
  config: null,
  user: {
    signed_in: false,
    user_id: null,
    name: null,
    email: null,
    quota: null,
  },
  error: null,
  unreachable: false,
  slowRequest: false,
};

const listeners = new Set();

export function getState() {
  return store;
}

export function setState(patch) {
  Object.assign(store, patch);
  if (patch.theme) {
    document.documentElement.dataset.theme = patch.theme;
    try {
      window.localStorage.setItem(THEME_KEY, patch.theme);
    } catch {
      // Ignore storage errors
    }
  }
  for (const fn of listeners) {
    try {
      fn(store);
    } catch (err) {
      console.error('State subscriber error:', err);
    }
  }
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setTheme(theme) {
  const next = theme === 'light' ? 'light' : 'dark';
  setState({ theme: next });
}

export function toggleTheme() {
  setTheme(store.theme === 'dark' ? 'light' : 'dark');
}
