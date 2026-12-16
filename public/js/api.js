import { getState, setState } from './state.js';
import { getConfig, getDevUser, getToken } from './auth.js';

export class ApiError extends Error {
  constructor(data = {}) {
    super(data.detail || data.title || 'Request failed');
    this.name = 'ApiError';
    this.status = data.status || 500;
    this.code = data.code || 'INTERNAL';
    this.title = data.title || 'Request failed';
    this.detail = data.detail || '';
    this.retry_after_seconds = data.retry_after_seconds ?? null;
    this.file = data.file ?? null;
    this.line = data.line ?? null;
    this.request_id = data.request_id ?? null;
  }
}

let activeRequests = 0;
let slowTimer = null;

function beginRequest() {
  activeRequests += 1;
  if (activeRequests === 1 && !slowTimer) {
    slowTimer = window.setTimeout(() => {
      if (activeRequests > 0) {
        setState({ slowRequest: true });
      }
    }, 2500);
  }
}

function endRequest() {
  activeRequests = Math.max(0, activeRequests - 1);
  if (activeRequests === 0) {
    if (slowTimer) {
      window.clearTimeout(slowTimer);
      slowTimer = null;
    }
    if (getState().slowRequest) {
      setState({ slowRequest: false });
    }
  }
}

function makeIdempotencyKey() {
  if (window.crypto?.randomUUID) {
    return window.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

async function buildHeaders(extra = {}, isMultipart = false) {
  const headers = new Headers(extra);
  if (!isMultipart && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const token = await getToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const cfg = getConfig();
  if (cfg?.auth_mode === 'dev') {
    const devUser = getDevUser();
    if (devUser) {
      headers.set('X-Dev-User', devUser);
    }
  }

  return headers;
}

async function request(path, options = {}) {
  const { isMultipart = false, rawResponse = false, ...fetchOpts } = options;
  beginRequest();

  try {
    const headers = await buildHeaders(fetchOpts.headers || {}, isMultipart);
    const res = await fetch(path, {
      ...fetchOpts,
      headers,
      credentials: 'same-origin',
    });

    if (getState().unreachable) {
      setState({ unreachable: false });
    }

    if (!res.ok) {
      let body = null;
      try {
        body = await res.json();
      } catch {
        body = null;
      }
      const retryHeader = res.headers.get('Retry-After');
      throw new ApiError({
        status: res.status,
        code: body?.code || `HTTP_${res.status}`,
        title: body?.title || res.statusText || 'Request failed',
        detail: body?.detail || '',
        retry_after_seconds: body?.retry_after_seconds ?? (retryHeader ? Number(retryHeader) : null),
        file: body?.file ?? null,
        line: body?.line ?? null,
        request_id: body?.request_id || res.headers.get('X-Request-ID') || null,
      });
    }

    if (rawResponse) return res;
    if (res.status === 204) return null;
    return await res.json();
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof TypeError) {
      setState({ unreachable: true });
    }
    throw new ApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      title: 'Backend unreachable',
      detail: err?.message || 'Network request failed',
    });
  } finally {
    endRequest();
  }
}

// --- Mock fixture loader ---
const mockCache = new Map();
let mockAdvanceStep = 0;

async function loadMock(name) {
  if (mockCache.has(name)) {
    return structuredClone(mockCache.get(name));
  }
  const res = await fetch(`./mock/${name}.json`);
  if (!res.ok) {
    throw new ApiError({
      status: 500,
      code: 'MOCK_MISSING',
      title: 'Mock fixture missing',
      detail: `Could not load ./mock/${name}.json`,
    });
  }
  const data = await res.json();
  mockCache.set(name, data);
  return structuredClone(data);
}

async function mockError(key) {
  const errors = await loadMock('errors');
  const errObj = errors[key] || errors.RATE_LIMITED || {
    status: 500,
    code: key,
    title: key,
    detail: 'Simulated mock error',
  };
  throw new ApiError(errObj);
}

function isMock() {
  return getState().mock;
}

function scenario() {
  return getState().scenario || 'default';
}

export const api = {
  async getConfig() {
    if (isMock()) return loadMock('config');
    return request('/api/config');
  },

  async getMe() {
    if (isMock()) return loadMock('me');
    return request('/api/me');
  },

  async analyze(payload) {
    if (isMock()) {
      const sc = scenario();
      if (sc === 'error_rate_limit') return mockError('RATE_LIMITED');
      if (sc === 'error_quota') return mockError('QUOTA_EXCEEDED');
      if (sc === 'syntax_error') return mockError('SYNTAX_ERROR');
      mockAdvanceStep = 0;
      const job = await loadMock(sc === 'degraded' ? 'job_degraded' : 'job_planned');
      return {
        job_id: job.job_id || '11111111-1111-4111-8111-111111111111',
        status: payload?.mode === 'quick' ? 'done' : (job.status || 'planned'),
        mode: payload?.mode || 'standard',
        stats: { files: 4, symbols: 18, bytes: 4200 },
        warnings: [],
      };
    }
    return request('/api/analyze', {
      method: 'POST',
      headers: { 'Idempotency-Key': makeIdempotencyKey() },
      body: JSON.stringify(payload),
    });
  },

  async analyzeZip(formData) {
    if (isMock()) {
      return this.analyze({ source: { kind: 'zip' }, mode: formData?.get('mode') || 'standard' });
    }
    return request('/api/analyze', {
      method: 'POST',
      isMultipart: true,
      headers: { 'Idempotency-Key': makeIdempotencyKey() },
      body: formData,
    });
  },

  async advanceJob(id) {
    if (isMock()) {
      const sc = scenario();
      mockAdvanceStep += 1;
      if (mockAdvanceStep >= 2) {
        return loadMock(sc === 'degraded' ? 'job_degraded' : 'job_done');
      }
      return loadMock('job_planned');
    }
    return request(`/api/jobs/${encodeURIComponent(id)}/advance`, {
      method: 'POST',
    });
  },

  async getJob(id) {
    if (isMock()) {
      const sc = scenario();
      if (sc === 'degraded') return loadMock('job_degraded');
      return loadMock('job_done');
    }
    return request(`/api/jobs/${encodeURIComponent(id)}`);
  },

  async getTree(id) {
    if (isMock()) {
      if (scenario() === 'empty') {
        return { root: { id: 'root', kind: 'project', name: 'empty', doc_status: 'ready', children: [] } };
      }
      return loadMock('tree');
    }
    return request(`/api/jobs/${encodeURIComponent(id)}/tree`);
  },

  async getSymbol(id, symbolId) {
    if (isMock()) {
      const map = await loadMock('symbols');
      const found = map[symbolId] || Object.values(map)[0];
      if (!found) {
        throw new ApiError({ status: 404, code: 'NOT_FOUND', title: 'Symbol not found' });
      }
      return found;
    }
    return request(`/api/jobs/${encodeURIComponent(id)}/symbols/${encodeURIComponent(symbolId)}`);
  },

  async getGraph(id) {
    if (isMock()) {
      if (scenario() === 'empty') return { nodes: [], edges: [], cycles: [] };
      return loadMock('graph');
    }
    return request(`/api/jobs/${encodeURIComponent(id)}/graph`);
  },

  async getDiagram(id, params = {}) {
    if (isMock()) {
      const type = params.type || 'architecture';
      const name = ['architecture', 'callflow', 'class'].includes(type)
        ? `diagram_${type}`
        : 'diagram_architecture';
      return loadMock(name);
    }
    const qs = new URLSearchParams();
    if (params.type) qs.set('type', params.type);
    if (params.root) qs.set('root', params.root);
    if (params.depth != null && params.depth !== '') qs.set('depth', String(params.depth));
    return request(`/api/jobs/${encodeURIComponent(id)}/diagram?${qs.toString()}`);
  },

  async getInsights(id) {
    if (isMock()) return loadMock('insights');
    return request(`/api/jobs/${encodeURIComponent(id)}/insights`);
  },

  async getOverview(id) {
    if (isMock()) return loadMock('overview');
    return request(`/api/jobs/${encodeURIComponent(id)}/overview`);
  },

  async exportJob(id, format = 'md') {
    if (isMock()) {
      const content = format === 'json'
        ? JSON.stringify(await loadMock('overview'), null, 2)
        : `# CodeScribe Export (${id})\n\nGenerated in mock mode.\n`;
      const mime = format === 'json' ? 'application/json' : 'text/markdown';
      const blob = new Blob([content], { type: mime });
      return { blob, filename: `codescribe-${id}.${format}`, contentType: mime };
    }
    const res = await request(`/api/jobs/${encodeURIComponent(id)}/export?format=${encodeURIComponent(format)}`, {
      rawResponse: true,
    });
    const blob = await res.blob();
    const disp = res.headers.get('Content-Disposition') || '';
    const match = disp.match(/filename="?([^";]+)"?/i);
    const ext = format === 'json' ? 'json' : 'zip';
    return {
      blob,
      filename: match ? match[1] : `codescribe-${id}.${ext}`,
      contentType: res.headers.get('Content-Type') || 'application/octet-stream',
    };
  },

  async deleteJob(id) {
    if (isMock()) return null;
    return request(`/api/jobs/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  async listJobs(cursor = null) {
    if (isMock()) {
      if (scenario() === 'empty') return { items: [], next_cursor: null };
      return loadMock('history');
    }
    const qs = new URLSearchParams({ limit: '20' });
    if (cursor) qs.set('cursor', cursor);
    return request(`/api/jobs?${qs.toString()}`);
  },

  async getStatus() {
    if (isMock()) return loadMock('status');
    return request('/api/status');
  },

  async exportMyData() {
    if (isMock()) {
      return { user_id: 'user_mock_01', jobs: (await loadMock('history')).items || [], audit: [] };
    }
    return request('/api/me/export');
  },

  async eraseMyData() {
    if (isMock()) return null;
    return request('/api/me/data', { method: 'DELETE' });
  },
};
