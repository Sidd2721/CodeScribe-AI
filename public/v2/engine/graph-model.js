function tarjanSCC(nodeIds, outEdges) {
  let index = 0;
  const indices = new Map();
  const lowlink = new Map();
  const onStack = new Set();
  const stack = [];
  const sccs = [];

  function strongConnect(v) {
    indices.set(v, index);
    lowlink.set(v, index);
    index += 1;
    stack.push(v);
    onStack.add(v);

    const edges = outEdges.get(v) || [];
    for (const e of edges) {
      const w = e.target;
      if (!indices.has(w)) {
        // Only traverse internal nodes
        if (outEdges.has(w)) {
          strongConnect(w);
          lowlink.set(v, Math.min(lowlink.get(v), lowlink.get(w)));
        }
      } else if (onStack.has(w)) {
        lowlink.set(v, Math.min(lowlink.get(v), indices.get(w)));
      }
    }

    if (lowlink.get(v) === indices.get(v)) {
      const comp = [];
      while (true) {
        const w = stack.pop();
        onStack.delete(w);
        comp.push(w);
        if (w === v) break;
      }
      sccs.push(comp);
    }
  }

  for (const id of nodeIds) {
    if (!indices.has(id)) {
      strongConnect(id);
    }
  }

  return sccs;
}

export function buildGraphModel(codeGraph = {}) {
  const rawNodes = Array.isArray(codeGraph?.nodes) ? codeGraph.nodes : [];
  const rawEdges = Array.isArray(codeGraph?.edges) ? codeGraph.edges : [];

  const nodesById = new Map();
  for (const n of rawNodes) {
    if (!n || typeof n.id !== 'string' || !n.id) continue;
    if (!nodesById.has(n.id)) {
      const mod = n.module || (n.id.includes('::') ? n.id.split('::')[0] : 'default');
      nodesById.set(n.id, {
        id: n.id,
        name: n.name || n.id.split('::').pop() || n.id,
        kind: n.kind || (n.id.endsWith('::module') ? 'module' : 'symbol'),
        module: mod,
        path: n.path || mod,
        level: Number.isFinite(n.level) ? n.level : 0,
        rank: Number.isFinite(n.rank) ? n.rank : 0,
        docStatus: n.docStatus || 'unknown',
      });
    }
  }

  const outEdges = new Map();
  const inEdges = new Map();
  const externalEdges = [];
  for (const id of nodesById.keys()) {
    outEdges.set(id, []);
    inEdges.set(id, []);
  }

  const edges = [];
  for (const e of rawEdges) {
    if (!e || typeof e.source !== 'string' || typeof e.target !== 'string') continue;
    if (!nodesById.has(e.source)) continue;
    const edgeObj = {
      source: e.source,
      target: e.target,
      type: e.type || 'calls',
      confidence: Number.isFinite(e.confidence) ? e.confidence : 1,
    };
    edges.push(edgeObj);
    if (nodesById.has(e.target)) {
      outEdges.get(e.source).push(edgeObj);
      inEdges.get(e.target).push(edgeObj);
    } else {
      externalEdges.push(edgeObj);
    }
  }

  const nodeIds = [...nodesById.keys()].sort();
  const sccs = tarjanSCC(nodeIds, outEdges);

  const cycleNodeIds = new Set();
  for (const comp of sccs) {
    if (comp.length > 1) {
      for (const id of comp) cycleNodeIds.add(id);
    } else if (comp.length === 1) {
      const id = comp[0];
      if ((outEdges.get(id) || []).some((e) => e.target === id)) {
        cycleNodeIds.add(id);
      }
    }
  }

  const moduleMap = new Map();
  for (const id of nodeIds) {
    const n = nodesById.get(id);
    if (!moduleMap.has(n.module)) {
      moduleMap.set(n.module, []);
    }
    moduleMap.get(n.module).push(n);
  }
  const modules = [...moduleMap.keys()].sort().map((name, idx) => ({
    name,
    colorIndex: (idx % 8) + 1,
    nodes: moduleMap.get(name),
  }));

  const rankOrder = [...nodesById.values()].sort((a, b) => (b.rank - a.rank) || a.id.localeCompare(b.id));

  const entryPoints = rankOrder.filter((n) => {
    const incoming = (inEdges.get(n.id) || []).filter((e) => e.source !== n.id);
    return incoming.length === 0 && (outEdges.get(n.id) || []).length > 0;
  });

  const searchIndex = rankOrder.map((n) => ({
    id: n.id,
    name: n.name,
    module: n.module,
    kind: n.kind,
    searchText: `${n.name} ${n.module} ${n.id}`.toLowerCase(),
  }));

  function getNeighbourhood(id, hops = 2) {
    if (!nodesById.has(id)) return { centerId: id, nodes: [], edges: [] };
    const visited = new Set([id]);
    let frontier = [id];
    for (let h = 0; h < hops && frontier.length > 0; h += 1) {
      const next = [];
      for (const cur of frontier) {
        for (const e of outEdges.get(cur) || []) {
          if (!visited.has(e.target)) {
            visited.add(e.target);
            next.push(e.target);
          }
        }
        for (const e of inEdges.get(cur) || []) {
          if (!visited.has(e.source)) {
            visited.add(e.source);
            next.push(e.source);
          }
        }
      }
      frontier = next;
    }
    const subNodes = [...visited].map((nid) => nodesById.get(nid));
    const subEdges = edges.filter((e) => visited.has(e.source) && visited.has(e.target));
    return { centerId: id, nodes: subNodes, edges: subEdges };
  }

  return {
    nodes: [...nodesById.values()],
    edges,
    externalEdges,
    nodesById,
    modules,
    outEdges,
    inEdges,
    sccs,
    cycleNodeIds,
    entryPoints,
    rankOrder,
    searchIndex,
    getNeighbourhood,
  };
}
