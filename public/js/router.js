const routes = [
  {
    name: 'analyze',
    pattern: /^\/$/,
    load: () => import('./views/analyze.js'),
  },
  {
    name: 'job-symbol',
    pattern: /^\/job\/([^/]+)\/s\/(.+)$/,
    extract: (m) => ({
      id: decodeURIComponent(m[1]),
      symbolId: decodeURIComponent(m[2]),
    }),
    load: () => import('./views/workspace.js'),
  },
  {
    name: 'job',
    pattern: /^\/job\/([^/]+)$/,
    extract: (m) => ({
      id: decodeURIComponent(m[1]),
    }),
    load: () => import('./views/workspace.js'),
  },
  {
    name: 'history',
    pattern: /^\/history$/,
    load: () => import('./views/history.js'),
  },
  {
    name: 'status',
    pattern: /^\/status$/,
    load: () => import('./views/status.js'),
  },
  {
    name: 'account',
    pattern: /^\/account$/,
    load: () => import('./views/account.js'),
  },
];

let activeCleanup = null;
let routerContext = null;

function parseHash() {
  const raw = window.location.hash.replace(/^#/, '') || '/';
  const pathOnly = raw.split('?')[0] || '/';
  return pathOnly.startsWith('/') ? pathOnly : `/${pathOnly}`;
}

function updateNavActive(path) {
  const links = document.querySelectorAll('.main-nav .nav-link');
  for (const link of links) {
    const target = link.dataset.route;
    const isActive = target === '/' ? path === '/' : path.startsWith(target);
    if (isActive) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  }
}

function renderNotFound(container, path) {
  container.replaceChildren();
  const section = document.createElement('section');
  section.className = 'panel';

  const body = document.createElement('div');
  body.className = 'panel-body empty-state';

  const heading = document.createElement('h1');
  heading.className = 'panel-title';
  heading.textContent = 'Page not found';

  const desc = document.createElement('p');
  desc.className = 'secondary';
  desc.textContent = `No view matches route "${path}".`;

  const back = document.createElement('a');
  back.className = 'btn btn-primary btn-sm';
  back.href = '#/';
  back.textContent = 'Back to Analyze';

  body.append(heading, desc, back);
  section.append(body);
  container.append(section);
}

async function resolveRoute() {
  if (!routerContext) return;
  const container = document.getElementById('app-main');
  if (!container) return;

  if (typeof activeCleanup === 'function') {
    try {
      activeCleanup();
    } catch (err) {
      console.error('View cleanup error:', err);
    }
    activeCleanup = null;
  }

  const path = parseHash();
  updateNavActive(path);
  routerContext.ui.clearError();

  for (const route of routes) {
    const match = path.match(route.pattern);
    if (!match) continue;

    const params = route.extract ? route.extract(match) : {};
    const query = new URLSearchParams(window.location.search);

    try {
      const mod = await route.load();
      container.replaceChildren();
      const cleanup = await mod.mount(container, {
        ...routerContext,
        params,
        query,
      });
      activeCleanup = typeof cleanup === 'function' ? cleanup : null;
    } catch (err) {
      console.error(`Failed to mount route ${path}:`, err);
      routerContext.ui.showError(err, () => resolveRoute());
    }
    return;
  }

  renderNotFound(container, path);
}

export const router = {
  navigate(path) {
    const normalized = path.startsWith('/') ? path : `/${path}`;
    const targetHash = `#${normalized}`;
    if (window.location.hash === targetHash) {
      resolveRoute();
    } else {
      window.location.hash = targetHash;
    }
  },
  replace(path) {
    const normalized = path.startsWith('/') ? path : `/${path}`;
    window.history.replaceState(null, '', `#${normalized}`);
    resolveRoute();
  },
  current() {
    return parseHash();
  },
};

export function startRouter(context) {
  routerContext = context;
  window.addEventListener('hashchange', resolveRoute);
  resolveRoute();
}
