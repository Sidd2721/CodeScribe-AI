import { createHttpClient } from './http.js';
import { driveJobToCompletion } from './polling.js';
import {
  adaptCodeGraph,
  adaptConfig,
  adaptDiagram,
  adaptHealth,
  adaptInsights,
  adaptJob,
  adaptJobList,
  adaptMe,
  adaptOverview,
  adaptStatus,
  adaptSymbol,
  adaptTree,
} from './adapters/index.js';

export { AppError } from './errors.js';
export { createViewAbortScope } from './http.js';

export function createApiClient({
  fetchImpl,
  getAuthHeaders,
  onNetworkState,
  mockMode = false,
} = {}) {
  const http = createHttpClient({ fetchImpl, getAuthHeaders, onNetworkState });

  async function getJson(path, opts) {
    return http.request(path, { ...opts, method: 'GET' });
  }

  return {
    http,

    async getHealth(opts) {
      return adaptHealth(await getJson('/api/health', opts));
    },

    async getStatus(opts) {
      const path = mockMode ? '/mock/status.json' : '/api/status';
      return adaptStatus(await getJson(path, opts));
    },

    async getConfig(opts) {
      const path = mockMode ? '/mock/config.json' : '/api/config';
      return adaptConfig(await getJson(path, opts));
    },

    async getMe(opts) {
      const path = mockMode ? '/mock/me.json' : '/api/me';
      return adaptMe(await getJson(path, opts));
    },

    async exportMe(opts) {
      return getJson('/api/me/export', opts);
    },

    async eraseMe(opts) {
      return http.request('/api/me/data', { ...opts, method: 'DELETE' });
    },

    async analyze(payload, opts = {}) {
      if (mockMode) {
        return adaptJob(await getJson('/mock/job_done.json', opts));
      }
      const isFormData = typeof FormData !== 'undefined' && payload instanceof FormData;
      const raw = await http.request('/api/analyze', {
        ...opts,
        method: 'POST',
        isMultipart: isFormData,
        body: isFormData ? payload : JSON.stringify(payload),
      });
      return adaptJob(raw);
    },

    async listJobs({ limit = 20, cursor = null } = {}, opts = {}) {
      if (mockMode) {
        return adaptJobList(await getJson('/mock/history.json', opts));
      }
      const qs = new URLSearchParams({ limit: String(limit) });
      if (cursor) qs.set('cursor', String(cursor));
      return adaptJobList(await getJson(`/api/jobs?${qs.toString()}`, opts));
    },

    async getJob(jobId, opts) {
      if (mockMode) {
        return adaptJob(await getJson('/mock/job_done.json', opts));
      }
      return adaptJob(await getJson(`/api/jobs/${encodeURIComponent(jobId)}`, opts));
    },

    async advanceJob(jobId, opts) {
      if (mockMode) {
        return adaptJob(await getJson('/mock/job_done.json', opts));
      }
      const raw = await http.request(`/api/jobs/${encodeURIComponent(jobId)}/advance`, {
        ...opts,
        method: 'POST',
      });
      return adaptJob(raw);
    },

    async deleteJob(jobId, opts) {
      return http.request(`/api/jobs/${encodeURIComponent(jobId)}`, {
        ...opts,
        method: 'DELETE',
      });
    },

    async getTree(jobId, opts) {
      const path = mockMode ? '/mock/tree.json' : `/api/jobs/${encodeURIComponent(jobId)}/tree`;
      return adaptTree(await getJson(path, opts));
    },

    async getGraph(jobId, rawTree = null, opts = {}) {
      const path = mockMode ? '/mock/graph.json' : `/api/jobs/${encodeURIComponent(jobId)}/graph`;
      const rawGraph = await getJson(path, opts);
      return adaptCodeGraph(rawGraph, rawTree);
    },

    async getSymbol(jobId, symbolId, opts) {
      if (mockMode) {
        const all = await getJson('/mock/symbols.json', opts);
        const found = all?.[symbolId] || Object.values(all || {})[0] || { id: symbolId };
        return adaptSymbol(found);
      }
      const encodedId = encodeURIComponent(symbolId);
      return adaptSymbol(await getJson(`/api/jobs/${encodeURIComponent(jobId)}/symbols/${encodedId}`, opts));
    },

    async getDiagram(jobId, { type = 'architecture', root = null, depth = 3 } = {}, opts = {}) {
      if (mockMode) {
        return adaptDiagram(await getJson(`/mock/diagram_${type}.json`, opts));
      }
      const qs = new URLSearchParams({ type, depth: String(depth) });
      if (root) qs.set('root', root);
      return adaptDiagram(await getJson(`/api/jobs/${encodeURIComponent(jobId)}/diagram?${qs.toString()}`, opts));
    },

    async getInsights(jobId, opts) {
      const path = mockMode ? '/mock/insights.json' : `/api/jobs/${encodeURIComponent(jobId)}/insights`;
      return adaptInsights(await getJson(path, opts));
    },

    async getOverview(jobId, opts) {
      const path = mockMode ? '/mock/overview.json' : `/api/jobs/${encodeURIComponent(jobId)}/overview`;
      return adaptOverview(await getJson(path, opts));
    },

    async exportJob(jobId, format = 'json', opts = {}) {
      const qs = new URLSearchParams({ format });
      return http.request(`/api/jobs/${encodeURIComponent(jobId)}/export?${qs.toString()}`, {
        ...opts,
        method: 'GET',
        rawResponse: true,
      });
    },

    driveJob(jobId, { onProgress, signal } = {}) {
      return driveJobToCompletion({
        jobId,
        advanceJob: (id, o) => this.advanceJob(id, o),
        getJob: (id, o) => this.getJob(id, o),
        onProgress,
        signal,
      });
    },
  };
}
