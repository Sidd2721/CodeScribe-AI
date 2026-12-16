import { asArray, asBoolean, asNumber, asString, isPlainObject } from '../validators.js';

export function adaptHealth(raw) {
  const obj = isPlainObject(raw) ? raw : {};
  return {
    status: asString(obj.status, 'unknown'),
    db: asString(obj.db, 'unknown'),
    aiEnabled: asBoolean(obj.ai_enabled, false),
    authMode: asString(obj.auth_mode, 'clerk'),
    providers: isPlainObject(obj.providers) ? obj.providers : {},
    fallback: asBoolean(obj.fallback, false),
  };
}

export function adaptConfig(raw) {
  const obj = isPlainObject(raw) ? raw : {};
  return {
    aiEnabled: asBoolean(obj.ai_enabled, false),
    authMode: asString(obj.auth_mode, 'clerk'),
    clerkPublishableKey: obj.clerk_publishable_key || null,
    limits: isPlainObject(obj.limits) ? obj.limits : {},
  };
}

export function adaptMe(raw) {
  const obj = isPlainObject(raw) ? raw : {};
  return {
    signedIn: asBoolean(obj.signed_in, false),
    userId: obj.user_id || null,
    quota: isPlainObject(obj.quota) ? obj.quota : null,
  };
}

export function adaptStatus(raw) {
  const obj = isPlainObject(raw) ? raw : {};
  return {
    window: asString(obj.window, '24h'),
    jobs: isPlainObject(obj.jobs) ? obj.jobs : {},
    latencyMs: isPlainObject(obj.latency_ms) ? obj.latency_ms : {},
    errorRate: asNumber(obj.error_rate, 0),
    cacheHitRatio: asNumber(obj.cache_hit_ratio, 0),
    degradedShare: asNumber(obj.degraded_share, 0),
    costEstimateUsd: asNumber(obj.cost_estimate_usd, 0),
    providerMix: isPlainObject(obj.provider_mix) ? obj.provider_mix : {},
  };
}

export function adaptJob(raw) {
  const obj = isPlainObject(raw) ? raw : {};
  const progress = isPlainObject(obj.progress)
    ? { done: asNumber(obj.progress.done, 0), total: asNumber(obj.progress.total, 0) }
    : { done: 0, total: 0 };
  const status = asString(obj.status, 'planned');
  const done = typeof obj.done === 'boolean' ? obj.done : (status === 'done' || status === 'done_degraded' || status === 'failed');

  return {
    jobId: asString(obj.job_id),
    status,
    mode: asString(obj.mode, 'quick'),
    stage: asString(obj.stage, 'ingest'),
    done,
    progress,
    nextPollMs: obj.next_poll_ms === null || obj.next_poll_ms === undefined ? null : asNumber(obj.next_poll_ms, 500),
    stats: isPlainObject(obj.stats) ? obj.stats : null,
    warnings: asArray(obj.warnings),
    degradedCount: asNumber(obj.degraded_count, 0),
    cacheHits: asNumber(obj.cache_hits, 0),
    providers: isPlainObject(obj.providers) ? obj.providers : {},
    source: isPlainObject(obj.source) ? obj.source : null,
    createdAt: obj.created_at || null,
    expiresAt: obj.expires_at || null,
  };
}

export function adaptJobList(raw) {
  const obj = isPlainObject(raw) ? raw : {};
  return {
    items: asArray(obj.items).map(adaptJob),
    nextCursor: obj.next_cursor || null,
  };
}

export function flattenTreeIndex(rawTree) {
  const byId = new Map();
  const root = isPlainObject(rawTree?.root) ? rawTree.root : rawTree;
  if (!isPlainObject(root)) return byId;

  function walk(node, currentModule = null) {
    if (!isPlainObject(node)) return;
    const mod = node.kind === 'module' ? (node.path || node.name || currentModule) : currentModule;
    if (typeof node.id === 'string' && node.id) {
      byId.set(node.id, {
        id: node.id,
        name: asString(node.name, node.id.split('::').pop() || node.id),
        kind: asString(node.kind, 'symbol'),
        path: asString(node.path, mod || ''),
        module: asString(mod, node.id.includes('::') ? node.id.split('::')[0] : ''),
        qualifiedName: asString(node.qualified_name, node.name || ''),
        docStatus: asString(node.doc_status, 'pending'),
      });
    }
    for (const child of asArray(node.children)) {
      walk(child, mod);
    }
  }

  walk(root, null);
  return byId;
}

export function adaptTree(raw) {
  const obj = isPlainObject(raw) ? raw : {};
  const root = isPlainObject(obj.root) ? obj.root : { id: 'root', kind: 'project', name: 'Project', children: [] };
  return {
    root,
    byId: flattenTreeIndex(obj),
  };
}

function inferModuleFromId(id) {
  if (typeof id !== 'string') return '';
  if (id.startsWith('file:')) return id.slice(5);
  const idx = id.indexOf('::');
  return idx >= 0 ? id.slice(0, idx) : '';
}

function inferNameFromId(id) {
  if (typeof id !== 'string') return '';
  const idx = id.lastIndexOf('::');
  return idx >= 0 ? id.slice(idx + 2) : id;
}

// Joins tree + graph so kind, name, module, path, docStatus are populated
// even when real /api/jobs/:id/graph only returns { id, level, rank }.
export function adaptCodeGraph(rawGraph, rawTree = null) {
  const g = isPlainObject(rawGraph) ? rawGraph : {};
  const treeIndex = rawTree ? flattenTreeIndex(rawTree) : new Map();

  const nodes = asArray(g.nodes).map((n) => {
    const id = asString(n?.id);
    const meta = treeIndex.get(id);
    const mod = meta?.module || inferModuleFromId(id);
    const inferredKind = id.endsWith('::module') ? 'module' : 'symbol';
    return {
      id,
      level: asNumber(n?.level, 0),
      rank: asNumber(n?.rank, 0),
      kind: asString(n?.kind, meta?.kind || inferredKind),
      name: asString(n?.name, meta?.name || inferNameFromId(id)),
      module: asString(n?.module, mod),
      path: asString(meta?.path, mod),
      qualifiedName: asString(meta?.qualifiedName, inferNameFromId(id)),
      docStatus: asString(meta?.docStatus, 'unknown'),
    };
  });

  const edges = asArray(g.edges).map((e) => ({
    source: asString(e?.source),
    target: asString(e?.target),
    type: asString(e?.type, 'calls'),
    confidence: asNumber(e?.confidence, 1),
  }));

  return {
    nodes,
    edges,
    cycles: asArray(g.cycles),
    levels: isPlainObject(g.levels) ? g.levels : {},
    pagerank: isPlainObject(g.pagerank) ? g.pagerank : {},
    deadCodeCandidates: asArray(g.dead_code_candidates),
    docstringCoverage: isPlainObject(g.docstring_coverage) ? g.docstring_coverage : null,
  };
}

export function adaptSymbol(raw) {
  const obj = isPlainObject(raw) ? raw : {};
  return {
    id: asString(obj.id),
    name: asString(obj.name, inferNameFromId(obj.id)),
    qualifiedName: asString(obj.qualified_name, obj.name || ''),
    kind: asString(obj.kind, 'function'),
    file: asString(obj.file, inferModuleFromId(obj.id)),
    startLine: asNumber(obj.start_line, 1),
    endLine: asNumber(obj.end_line, 1),
    signature: asString(obj.signature, ''),
    decorators: asArray(obj.decorators),
    params: asArray(obj.params),
    returnsAnnotation: obj.returns_annotation ?? null,
    existingDocstring: obj.existing_docstring ?? null,
    isEntryPoint: asBoolean(obj.is_entry_point, false),
    doc: obj.doc ?? null,
    docTier: asString(obj.doc_tier, 'offline'),
    facts: isPlainObject(obj.facts) ? obj.facts : {},
    grounding: isPlainObject(obj.grounding)
      ? obj.grounding
      : { score: 1, badge: 'green', issues: [] },
    provenance: isPlainObject(obj.provenance)
      ? obj.provenance
      : { provider: 'offline', model: null, cache_hit: false, prompt_version: null, commit: null },
    calls: asArray(obj.calls),
    calledBy: asArray(obj.called_by),
    sourceHash: obj.source_hash || null,
  };
}

export function adaptDiagram(raw) {
  const obj = isPlainObject(raw) ? raw : {};
  return {
    type: asString(obj.type, 'architecture'),
    mermaid: asString(obj.mermaid, ''),
    nodeMap: isPlainObject(obj.node_map) ? obj.node_map : {},
    hiddenNodes: asNumber(obj.hidden_nodes, 0),
    truncated: asBoolean(obj.truncated, false),
  };
}

export function adaptInsights(raw) {
  const obj = isPlainObject(raw) ? raw : {};
  return {
    central: asArray(obj.central),
    cycles: asArray(obj.cycles),
    entryPoints: asArray(obj.entry_points),
    deadCodeCandidates: asArray(obj.dead_code_candidates),
    coverage: isPlainObject(obj.coverage) ? obj.coverage : null,
    hotspots: asArray(obj.hotspots),
  };
}

export function adaptOverview(raw) {
  const obj = isPlainObject(raw) ? raw : {};
  return {
    title: asString(obj.title, 'Project Overview'),
    summary: asString(obj.summary, ''),
    components: asArray(obj.components),
    readingOrder: asArray(obj.reading_order),
    labels: isPlainObject(obj.labels) ? obj.labels : {},
  };
}
