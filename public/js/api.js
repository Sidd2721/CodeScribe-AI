/**
 * API client for CodeScribe AI.
 * Supports ?mock=1 using /mock/*.json and real API endpoints with fresh auth headers.
 */

import { getAuthHeaders, getAuthState } from "./auth.js";

export class ApiProblemError extends Error {
  constructor(problem, status) {
    super(problem?.detail || problem?.title || `HTTP ${status}`);
    this.problem = problem || { code: "INTERNAL", status, detail: this.message };
    this.status = status;
  }
}

async function fetchMock(path) {
  const res = await fetch(`/mock/${path}`, { headers: { Accept: "application/json" } });
  if (!res.ok) {
    throw new ApiProblemError({ code: "NOT_FOUND", status: 404, detail: `Mock fixture ${path} not found` }, 404);
  }
  return res.json();
}

async function requestJson(url, options = {}) {
  const { mockMode } = getAuthState();
  if (mockMode) {
    throw new Error("requestJson called in mock mode without mock handler");
  }
  const authHeaders = await getAuthHeaders();
  const headers = {
    Accept: "application/json",
    ...authHeaders,
    ...(options.headers || {}),
  };
  const res = await fetch(url, { ...options, headers });
  if (res.status === 204) return null;
  const contentType = res.headers.get("content-type") || "";
  const body = contentType.includes("json") ? await res.json() : await res.text();
  if (!res.ok) {
    const problem = typeof body === "object" && body !== null ? body : { code: "INTERNAL", status: res.status, detail: String(body) };
    throw new ApiProblemError(problem, res.status);
  }
  return body;
}

export async function analyzeCode({ kind, code, url, ref, file, mode, includeTests, idempotencyKey }) {
  const { mockMode } = getAuthState();
  if (mockMode) {
    if (kind === "paste" && (!code || !code.trim())) {
      throw new ApiProblemError({ code: "EMPTY_INPUT", status: 400, detail: "Paste Python source code before analyzing." }, 400);
    }
    const base = await fetchMock("analyze.json");
    return { ...base, mode: mode || base.mode };
  }

  const headers = {};
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;

  if (kind === "zip") {
    const form = new FormData();
    form.append("file", file);
    form.append("mode", mode);
    form.append("include_tests", String(Boolean(includeTests)));
    return requestJson("/api/analyze", { method: "POST", headers, body: form });
  }

  headers["Content-Type"] = "application/json";
  return requestJson("/api/analyze", {
    method: "POST",
    headers,
    body: JSON.stringify({
      source: { kind, code: code || "", url: url || "", ref: ref || "" },
      mode,
      options: { include_tests: Boolean(includeTests) },
    }),
  });
}

export async function advanceJob(jobId) {
  const { mockMode } = getAuthState();
  if (mockMode) return fetchMock("job.json");
  return requestJson(`/api/jobs/${encodeURIComponent(jobId)}/advance`, { method: "POST" });
}

export async function getJob(jobId) {
  const { mockMode } = getAuthState();
  if (mockMode) return fetchMock("job.json");
  return requestJson(`/api/jobs/${encodeURIComponent(jobId)}`);
}

export async function getTree(jobId) {
  const { mockMode } = getAuthState();
  if (mockMode) return fetchMock("tree.json");
  return requestJson(`/api/jobs/${encodeURIComponent(jobId)}/tree`);
}

export async function getSymbol(jobId, symbolId) {
  const { mockMode } = getAuthState();
  if (mockMode) {
    const all = await fetchMock("symbols.json");
    const item = all[symbolId];
    if (!item) throw new ApiProblemError({ code: "NOT_FOUND", status: 404, detail: `Symbol ${symbolId} not found.` }, 404);
    return item;
  }
  return requestJson(`/api/jobs/${encodeURIComponent(jobId)}/symbols/${encodeURIComponent(symbolId)}`);
}

export async function getGraph(jobId) {
  const { mockMode } = getAuthState();
  if (mockMode) return fetchMock("graph.json");
  return requestJson(`/api/jobs/${encodeURIComponent(jobId)}/graph`);
}

export async function getDiagram(jobId, type = "architecture", root = "", depth = 3) {
  const { mockMode } = getAuthState();
  if (mockMode) {
    const all = await fetchMock("diagram.json");
    return all[type] || all.architecture;
  }
  const params = new URLSearchParams({ type });
  if (root) params.set("root", root);
  if (depth) params.set("depth", String(depth));
  return requestJson(`/api/jobs/${encodeURIComponent(jobId)}/diagram?${params.toString()}`);
}

export async function getInsights(jobId) {
  const { mockMode } = getAuthState();
  if (mockMode) return fetchMock("insights.json");
  return requestJson(`/api/jobs/${encodeURIComponent(jobId)}/insights`);
}

export async function getOverview(jobId) {
  const { mockMode } = getAuthState();
  if (mockMode) return fetchMock("overview.json");
  return requestJson(`/api/jobs/${encodeURIComponent(jobId)}/overview`);
}

export async function listJobs(cursor = null) {
  const { mockMode } = getAuthState();
  if (mockMode) return fetchMock("jobs.json");
  const params = new URLSearchParams({ limit: "20" });
  if (cursor) params.set("cursor", cursor);
  return requestJson(`/api/jobs?${params.toString()}`);
}

export async function deleteJob(jobId) {
  const { mockMode } = getAuthState();
  if (mockMode) return null;
  return requestJson(`/api/jobs/${encodeURIComponent(jobId)}`, { method: "DELETE" });
}

export async function getHealth() {
  const { mockMode } = getAuthState();
  if (mockMode) return fetchMock("health.json");
  return requestJson("/api/health");
}

export async function getStatus() {
  const { mockMode } = getAuthState();
  if (mockMode) return fetchMock("status.json");
  return requestJson("/api/status");
}

export async function getMe() {
  const { mockMode } = getAuthState();
  if (mockMode) return fetchMock("me.json");
  return requestJson("/api/me");
}

export async function exportMyData() {
  const { mockMode } = getAuthState();
  if (mockMode) {
    const me = await fetchMock("me.json");
    const jobs = await fetchMock("jobs.json");
    return { user: me, jobs: jobs.items, audit_entries: [] };
  }
  return requestJson("/api/me/export");
}

export async function eraseMyData() {
  const { mockMode } = getAuthState();
  if (mockMode) return null;
  return requestJson("/api/me/data", { method: "DELETE" });
}

export async function downloadExport(jobId, format) {
  const { mockMode } = getAuthState();
  if (mockMode) {
    const overview = await fetchMock("overview.json");
    const blob = new Blob([JSON.stringify(overview, null, 2)], { type: "application/json" });
    return { blob, filename: `codescribe-${jobId}.${format === "md" ? "zip" : format}` };
  }
  const authHeaders = await getAuthHeaders();
  const res = await fetch(`/api/jobs/${encodeURIComponent(jobId)}/export?format=${encodeURIComponent(format)}`, {
    headers: authHeaders,
  });
  if (!res.ok) {
    const text = await res.text();
    let problem;
    try { problem = JSON.parse(text); } catch { problem = { code: "INTERNAL", detail: text }; }
    throw new ApiProblemError(problem, res.status);
  }
  const blob = await res.blob();
  return { blob, filename: `codescribe-${jobId}.${format === "md" ? "zip" : format}` };
}
