import { AppError, parseErrorResponse } from './errors.js';

const DEFAULT_READ_TIMEOUT_MS = 15000;
const DEFAULT_ADVANCE_TIMEOUT_MS = 65000; // Vercel maxDuration (60s) + 5s margin

export function makeIdempotencyKey() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function createViewAbortScope() {
  let controller = new AbortController();
  return {
    get signal() {
      return controller.signal;
    },
    abort(reason = 'view-unmounted') {
      controller.abort(reason);
    },
    reset() {
      controller.abort('view-reset');
      controller = new AbortController();
      return controller.signal;
    },
  };
}

function combineSignals(signals) {
  const valid = signals.filter(Boolean);
  if (valid.length === 0) return { signal: undefined, cleanup: () => {} };
  if (valid.length === 1) return { signal: valid[0], cleanup: () => {} };
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.any === 'function') {
    return { signal: AbortSignal.any(valid), cleanup: () => {} };
  }
  const combined = new AbortController();
  const onAbort = (evt) => combined.abort(evt?.target?.reason);
  for (const s of valid) {
    if (s.aborted) {
      combined.abort(s.reason);
      return { signal: combined.signal, cleanup: () => {} };
    }
    s.addEventListener('abort', onAbort, { once: true });
  }
  return {
    signal: combined.signal,
    cleanup: () => {
      for (const s of valid) s.removeEventListener('abort', onAbort);
    },
  };
}

export function createHttpClient({
  fetchImpl = globalThis.fetch.bind(globalThis),
  getAuthHeaders = async () => ({}),
  onNetworkState = null,
  readTimeoutMs = DEFAULT_READ_TIMEOUT_MS,
  advanceTimeoutMs = DEFAULT_ADVANCE_TIMEOUT_MS,
} = {}) {
  const etagCache = new Map(); // url -> { etag, body, headers }
  const inFlightGets = new Map(); // url -> Promise

  async function execute(path, options = {}) {
    const method = (options.method || 'GET').toUpperCase();
    const isMultipart = Boolean(options.isMultipart);
    const rawResponse = Boolean(options.rawResponse);
    const isAdvance = path.endsWith('/advance');
    const timeoutMs = options.timeoutMs ?? (isAdvance ? advanceTimeoutMs : readTimeoutMs);

    const run = async () => {
      const headers = new Headers(options.headers || {});
      if (!isMultipart && options.body !== undefined && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      if (method === 'POST' && path === '/api/analyze' && !headers.has('Idempotency-Key')) {
        headers.set('Idempotency-Key', options.idempotencyKey || makeIdempotencyKey());
      }

      const authHdrs = await getAuthHeaders();
      if (authHdrs) {
        for (const [k, v] of Object.entries(authHdrs)) {
          if (v !== undefined && v !== null && !headers.has(k)) {
            headers.set(k, String(v));
          }
        }
      }

      const cached = method === 'GET' ? etagCache.get(path) : null;
      if (cached?.etag && !headers.has('If-None-Match')) {
        headers.set('If-None-Match', cached.etag);
      }

      const timeoutCtrl = new AbortController();
      const timer = setTimeout(() => timeoutCtrl.abort('timeout'), timeoutMs);
      const { signal, cleanup } = combineSignals([options.signal, timeoutCtrl.signal]);

      let res;
      try {
        res = await fetchImpl(path, {
          method,
          headers,
          body: options.body,
          credentials: 'same-origin',
          signal,
        });
      } catch (err) {
        if (timeoutCtrl.signal.aborted && !options.signal?.aborted) {
          throw new AppError({
            status: 408,
            code: 'REQUEST_TIMEOUT',
            title: 'Request timed out',
            detail: `Request to ${path} exceeded ${timeoutMs}ms.`,
          });
        }
        if (err?.name === 'AbortError' || options.signal?.aborted) {
          throw err;
        }
        onNetworkState?.({ unreachable: true });
        throw new AppError({
          status: 0,
          code: 'NETWORK_ERROR',
          title: 'Backend unreachable',
          detail: err?.message || 'Network request failed.',
        });
      } finally {
        clearTimeout(timer);
        cleanup();
      }

      onNetworkState?.({ unreachable: false });

      if (res.status === 304 && cached) {
        return rawResponse ? cached.rawResponse : structuredClone(cached.body);
      }

      if (!res.ok) {
        throw await parseErrorResponse(res);
      }

      if (rawResponse) {
        return res;
      }

      if (res.status === 204) {
        return null;
      }

      const ct = res.headers?.get?.('content-type') || '';
      const parsed = ct.includes('json') ? await res.json() : await res.text();

      const etag = res.headers?.get?.('etag');
      if (method === 'GET' && etag) {
        etagCache.set(path, { etag, body: parsed });
      }

      return parsed;
    };

    if (method === 'GET' && !rawResponse && !options.skipDedupe) {
      const existing = inFlightGets.get(path);
      if (existing) return existing;
      const promise = run().finally(() => {
        if (inFlightGets.get(path) === promise) {
          inFlightGets.delete(path);
        }
      });
      inFlightGets.set(path, promise);
      return promise;
    }

    return run();
  }

  return {
    request: execute,
    clearCache() {
      etagCache.clear();
    },
    getCacheSize() {
      return etagCache.size;
    },
  };
}
