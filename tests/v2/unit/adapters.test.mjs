import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
} from '../../../public/v2/client/adapters/index.js';
import { AppError, parseErrorResponse } from '../../../public/v2/client/errors.js';
import { createHttpClient } from '../../../public/v2/client/http.js';
import { readStored, writeStored, removeStored } from '../../../public/v2/store/persistence.js';
import { createStore } from '../../../public/v2/store/store.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const MOCK_DIR = path.join(ROOT, 'public', 'mock');
const GOLDEN_DIR = path.join(ROOT, 'tests', 'golden');

function loadJson(dir, name) {
  return JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
}

test('adapters normalize all public/mock/*.json fixtures', () => {
  const cfg = adaptConfig(loadJson(MOCK_DIR, 'config.json'));
  assert.equal(typeof cfg.aiEnabled, 'boolean');
  assert.equal(typeof cfg.authMode, 'string');

  const me = adaptMe(loadJson(MOCK_DIR, 'me.json'));
  assert.equal(typeof me.signedIn, 'boolean');

  const status = adaptStatus(loadJson(MOCK_DIR, 'status.json'));
  assert.equal(typeof status.errorRate, 'number');

  const jobDone = adaptJob(loadJson(MOCK_DIR, 'job_done.json'));
  assert.equal(jobDone.done, true);
  assert.ok(jobDone.jobId);

  const jobPlanned = adaptJob(loadJson(MOCK_DIR, 'job_planned.json'));
  assert.equal(jobPlanned.done, false);

  const history = adaptJobList(loadJson(MOCK_DIR, 'history.json'));
  assert.ok(Array.isArray(history.items));

  const mockTree = loadJson(MOCK_DIR, 'tree.json');
  const tree = adaptTree(mockTree);
  assert.ok(tree.byId.size > 0);

  const graph = adaptCodeGraph(loadJson(MOCK_DIR, 'graph.json'), mockTree);
  assert.ok(graph.nodes.length > 0);
  for (const n of graph.nodes) {
    assert.ok(n.id);
    assert.ok(n.kind);
    assert.ok(n.name);
  }

  const symbols = loadJson(MOCK_DIR, 'symbols.json');
  const firstSym = Object.values(symbols)[0];
  const sym = adaptSymbol(firstSym);
  assert.ok(sym.id);
  assert.ok(sym.grounding);

  const diag = adaptDiagram(loadJson(MOCK_DIR, 'diagram_architecture.json'));
  assert.equal(diag.type, 'architecture');
  assert.ok(diag.mermaid.length > 0);

  const insights = adaptInsights(loadJson(MOCK_DIR, 'insights.json'));
  assert.ok(Array.isArray(insights.central));

  const overview = adaptOverview(loadJson(MOCK_DIR, 'overview.json'));
  assert.ok(overview.title);
});

test('adapters normalize real tests/golden/*.json snapshots and join tree + graph', () => {
  const health = adaptHealth(loadJson(GOLDEN_DIR, 'health.json'));
  assert.equal(health.status, 'ok');

  const cfg = adaptConfig(loadJson(GOLDEN_DIR, 'config.json'));
  assert.equal(cfg.authMode, 'dev');

  const me = adaptMe(loadJson(GOLDEN_DIR, 'me.json'));
  assert.equal(me.signedIn, false);

  const job = adaptJob(loadJson(GOLDEN_DIR, 'analyze_quick.json'));
  assert.equal(job.done, true);
  assert.ok(job.stats);

  const realTree = loadJson(GOLDEN_DIR, 'tree.json');
  const realGraph = loadJson(GOLDEN_DIR, 'graph.json');
  // Real graph.nodes only has { id, level, rank }; adaptCodeGraph must join tree metadata
  assert.equal(realGraph.nodes[0].kind, undefined);
  assert.equal(realGraph.nodes[0].name, undefined);

  const joined = adaptCodeGraph(realGraph, realTree);
  const fnNode = joined.nodes.find((n) => n.id === 'pasted.py::compute_wait_seconds');
  assert.ok(fnNode);
  assert.equal(fnNode.kind, 'function');
  assert.equal(fnNode.name, 'compute_wait_seconds');
  assert.equal(fnNode.module, 'pasted.py');
  assert.equal(fnNode.docStatus, 'ready');

  const modNode = joined.nodes.find((n) => n.id === 'pasted.py::module');
  assert.ok(modNode);
  assert.equal(modNode.kind, 'module');
  assert.equal(modNode.module, 'pasted.py');

  const sym = adaptSymbol(loadJson(GOLDEN_DIR, 'symbol.json'));
  assert.equal(sym.id, 'pasted.py::compute_wait_seconds');
  assert.equal(sym.grounding.badge, 'green');
});

test('adapters tolerate missing, null, and extra unknown fields safely', () => {
  const emptyJob = adaptJob({ job_id: 'j1', extra_future_field: 123 });
  assert.equal(emptyJob.jobId, 'j1');
  assert.equal(emptyJob.status, 'planned');
  assert.deepEqual(emptyJob.warnings, []);
  assert.deepEqual(emptyJob.progress, { done: 0, total: 0 });

  const emptyGraph = adaptCodeGraph({ nodes: [{ id: 'a.py::foo' }], edges: [{}], unknown_field: true }, null);
  assert.equal(emptyGraph.nodes[0].name, 'foo');
  assert.equal(emptyGraph.nodes[0].module, 'a.py');
  assert.equal(emptyGraph.nodes[0].kind, 'symbol');
  assert.equal(emptyGraph.edges[0].type, 'calls');

  const emptySym = adaptSymbol(null);
  assert.equal(emptySym.kind, 'function');
  assert.equal(emptySym.grounding.badge, 'green');
});

test('parseErrorResponse handles RFC 9457 problem+json and platform HTML errors', async () => {
  const problemRes = new Response(
    JSON.stringify({
      type: '/errors/RATE_LIMITED',
      title: 'Rate Limited',
      status: 429,
      detail: 'Slow down',
      code: 'RATE_LIMITED',
      request_id: 'req-123',
      retry_after_seconds: 12,
    }),
    {
      status: 429,
      headers: { 'Content-Type': 'application/problem+json', 'Retry-After': '12' },
    }
  );
  const err1 = await parseErrorResponse(problemRes);
  assert.ok(err1 instanceof AppError);
  assert.equal(err1.status, 429);
  assert.equal(err1.code, 'RATE_LIMITED');
  assert.equal(err1.retryAfter, 12);
  assert.equal(err1.request_id, 'req-123');

  const htmlRes = new Response('<html><body><h1>502 Bad Gateway</h1></body></html>', {
    status: 502,
    headers: { 'Content-Type': 'text/html' },
  });
  const err2 = await parseErrorResponse(htmlRes);
  assert.equal(err2.status, 502);
  assert.equal(err2.code, 'BAD_GATEWAY');
  assert.match(err2.detail, /502 Bad Gateway/);
});

test('http client caches ETag and handles 304 Not Modified + POST Idempotency-Key', async () => {
  let calls = 0;
  let lastHeaders = null;
  const mockFetch = async (_url, opts) => {
    calls += 1;
    lastHeaders = opts.headers;
    if (opts.method === 'POST') {
      return new Response(JSON.stringify({ job_id: 'j-1', status: 'done', mode: 'quick', stats: {}, warnings: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (calls === 1) {
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', ETag: '"v1"' },
      });
    }
    assert.equal(opts.headers.get('If-None-Match'), '"v1"');
    return new Response(null, { status: 304 });
  };

  const http = createHttpClient({ fetchImpl: mockFetch });
  const r1 = await http.request('/api/health');
  assert.deepEqual(r1, { ok: true });
  const r2 = await http.request('/api/health');
  assert.deepEqual(r2, { ok: true });
  assert.equal(http.getCacheSize(), 1);

  await http.request('/api/analyze', { method: 'POST', body: '{}' });
  assert.ok(lastHeaders.get('Idempotency-Key'));
});

test('persistence enforces cs2: allow-list and store notifies subscribers', () => {
  const mem = new Map();
  const fakeStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, v),
    removeItem: (k) => mem.delete(k),
  };

  assert.equal(writeStored('evil_key', 'x', fakeStorage), false);
  assert.equal(writeStored('cs2:theme', 'dark', fakeStorage), true);
  assert.equal(readStored('cs2:theme', 'light', fakeStorage), 'dark');
  assert.equal(removeStored('cs2:theme', fakeStorage), true);
  assert.equal(readStored('cs2:theme', 'light', fakeStorage), 'light');

  const store = createStore({ theme: 'light', lens: 'structure', recentJobs: [] });
  let seen = 0;
  const unsub = store.subscribe(() => {
    seen += 1;
  });
  store.setState({ lens: 'cycles' });
  assert.equal(seen, 1);
  assert.equal(store.getState().lens, 'cycles');
  unsub();
});
