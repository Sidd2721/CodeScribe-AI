/**
 * CodeScribe AI v2 — Hash Router
 * Supports all 14 routes + sanitized query params (lens, sel, lvl).
 */

const ALLOWED_QUERY_KEYS = new Set(['lens', 'sel', 'lvl']);

export function parseHash(hashStr = window.location.hash) {
  const raw = (hashStr || '#/').replace(/^#/, '');
  const [pathPart, queryPart = ''] = raw.split('?');
  const path = pathPart.startsWith('/') ? pathPart : `/${pathPart}`;
  const cleanPath = path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;

  const query = {};
  if (queryPart) {
    const sp = new URLSearchParams(queryPart);
    for (const [k, v] of sp.entries()) {
      if (ALLOWED_QUERY_KEYS.has(k) && v) {
        query[k] = v;
      }
    }
  }

  return matchRoute(cleanPath, query);
}

export function matchRoute(path, query = {}) {
  if (path === '/' || path === '') return { name: 'home', params: {}, query, path: '/' };
  if (path === '/new') return { name: 'new', params: {}, query, path };
  if (path === '/how') return { name: 'how', params: {}, query, path };
  if (path === '/library') return { name: 'library', params: {}, query, path };
  if (path === '/status') return { name: 'status', params: {}, query, path };
  if (path === '/account') return { name: 'account', params: {}, query, path };

  let m = path.match(/^\/build\/([^/]+)$/);
  if (m) return { name: 'building', params: { job: decodeURIComponent(m[1]) }, query, path };

  m = path.match(/^\/p\/([^/]+)$/);
  if (m) return { name: 'overview', params: { job: decodeURIComponent(m[1]) }, query, path };

  m = path.match(/^\/p\/([^/]+)\/map$/);
  if (m) return { name: 'map', params: { job: decodeURIComponent(m[1]) }, query, path };

  m = path.match(/^\/p\/([^/]+)\/journey$/);
  if (m) return { name: 'journey', params: { job: decodeURIComponent(m[1]) }, query, path };

  m = path.match(/^\/p\/([^/]+)\/fn\/(.+)$/);
  if (m) {
    return {
      name: 'function',
      params: { job: decodeURIComponent(m[1]), id: decodeURIComponent(m[2]) },
      query,
      path,
    };
  }

  m = path.match(/^\/p\/([^/]+)\/health$/);
  if (m) return { name: 'health', params: { job: decodeURIComponent(m[1]) }, query, path };

  m = path.match(/^\/p\/([^/]+)\/export$/);
  if (m) return { name: 'export', params: { job: decodeURIComponent(m[1]) }, query, path };

  return { name: 'notfound', params: {}, query, path };
}

export function buildHash(path, query = {}) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (ALLOWED_QUERY_KEYS.has(k) && v !== undefined && v !== null && v !== '') {
      sp.set(k, String(v));
    }
  }
  const qs = sp.toString();
  return `#${path}${qs ? `?${qs}` : ''}`;
}

export function createRouter(onRoute) {
  let active = false;

  function current() {
    return parseHash(window.location.hash);
  }

  function navigate(path, queryPatch = null, { replace = false } = {}) {
    const cur = current();
    const nextQuery = queryPatch ? { ...cur.query, ...queryPatch } : cur.query;
    const targetHash = buildHash(path, nextQuery);
    if (replace) {
      window.history.replaceState(null, '', targetHash);
      onRoute(parseHash(targetHash));
    } else {
      if (window.location.hash === targetHash) {
        onRoute(parseHash(targetHash));
      } else {
        window.location.hash = targetHash;
      }
    }
  }

  function updateQuery(queryPatch) {
    const cur = current();
    const targetHash = buildHash(cur.path, { ...cur.query, ...queryPatch });
    window.history.replaceState(null, '', targetHash);
  }

  function handleHashChange() {
    onRoute(current());
  }

  function start() {
    if (active) return;
    active = true;
    window.addEventListener('hashchange', handleHashChange);
    onRoute(current());
  }

  function stop() {
    active = false;
    window.removeEventListener('hashchange', handleHashChange);
  }

  return { start, stop, navigate, updateQuery, current };
}
