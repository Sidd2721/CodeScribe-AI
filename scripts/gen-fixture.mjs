import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function mulberry32(seed) {
  let t = seed >>> 0;
  return function next() {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateFixture({ nodes = 60, modules = 6, cycles = 2, seed = 42 } = {}) {
  const rand = mulberry32(seed);
  const modCount = Math.max(1, modules);
  const modNames = Array.from({ length: modCount }, (_, i) => `pkg/mod_${String(i + 1).padStart(2, '0')}.py`);

  const graphNodes = [];
  const graphEdges = [];
  const treeChildrenByMod = new Map(modNames.map((m) => [m, []]));
  const symbols = {};

  for (let i = 0; i < nodes; i += 1) {
    const mod = modNames[i % modCount];
    const name = `fn_${i}`;
    const id = `${mod}::${name}`;
    const level = Math.max(0, Math.floor(((nodes - 1 - i) / Math.max(1, nodes)) * 4));
    const rank = Number((0.05 + rand() * 0.95).toFixed(4));
    graphNodes.push({ id, name, kind: 'function', module: mod, level, rank });
    treeChildrenByMod.get(mod).push({
      id,
      kind: 'function',
      name,
      path: mod,
      qualified_name: name,
      doc_status: 'ready',
      children: [],
    });
    symbols[id] = {
      id,
      name,
      qualified_name: name,
      kind: 'function',
      file: mod,
      start_line: 1 + (i % 40) * 5,
      end_line: 5 + (i % 40) * 5,
      signature: `def ${name}(x: int) -> int`,
      decorators: [],
      params: [{ name: 'x', annotation: 'int' }],
      returns_annotation: 'int',
      is_entry_point: i === 0,
      doc: { summary: `Deterministic generated summary for ${name}.` },
      doc_tier: 'offline',
      facts: { calls: [] },
      grounding: { score: 1.0, badge: 'green', issues: [] },
      provenance: { provider: 'offline', model: null, cache_hit: false },
      calls: [],
      called_by: [],
    };
  }

  for (let i = 0; i < nodes - 1; i += 1) {
    const src = graphNodes[i];
    const tgt = graphNodes[Math.min(nodes - 1, i + 1 + Math.floor(rand() * 3))];
    if (src.id !== tgt.id) {
      graphEdges.push({
        source: src.id,
        target: tgt.id,
        type: i % 7 === 0 ? 'instantiates' : 'calls',
        confidence: i % 5 === 0 ? 0.65 : 1.0,
      });
    }
  }

  const createdCycles = [];
  for (let c = 0; c < cycles && nodes >= (c + 1) * 2; c += 1) {
    const a = graphNodes[c * 2].id;
    const b = graphNodes[c * 2 + 1].id;
    graphEdges.push({ source: a, target: b, type: 'calls', confidence: 1.0 });
    graphEdges.push({ source: b, target: a, type: 'calls', confidence: 1.0 });
    createdCycles.push([a, b]);
  }

  const tree = {
    root: {
      id: 'root',
      kind: 'project',
      name: 'Project',
      doc_status: 'ready',
      children: modNames
        .filter((m) => treeChildrenByMod.get(m).length > 0)
        .map((m) => ({
          id: `file:${m}`,
          kind: 'module',
          name: m,
          path: m,
          doc_status: 'ready',
          children: treeChildrenByMod.get(m),
        })),
    },
  };

  return {
    job: {
      job_id: `fixture-${nodes}-${modCount}-${cycles}-${seed}`,
      status: 'done',
      mode: 'quick',
      stage: 'assemble',
      done: true,
      progress: { done: nodes, total: nodes },
      stats: { files: tree.root.children.length, symbols: nodes, bytes: nodes * 64 },
      warnings: [],
    },
    tree,
    graph: {
      nodes: graphNodes,
      edges: graphEdges,
      cycles: createdCycles,
      dead_code_candidates: nodes > 3 ? [graphNodes[nodes - 1].id] : [],
      docstring_coverage: { covered: nodes, total: nodes, ratio: nodes > 0 ? 1.0 : 0 },
    },
    symbols,
  };
}

function parseCliArgs(argv) {
  const out = { nodes: 60, modules: 6, cycles: 2, seed: 42, out: null };
  for (let i = 0; i < argv.length; i += 1) {
    const k = argv[i];
    const v = argv[i + 1];
    if (k === '--nodes' && v) { out.nodes = Number.parseInt(v, 10); i += 1; }
    else if (k === '--modules' && v) { out.modules = Number.parseInt(v, 10); i += 1; }
    else if (k === '--cycles' && v) { out.cycles = Number.parseInt(v, 10); i += 1; }
    else if (k === '--seed' && v) { out.seed = Number.parseInt(v, 10); i += 1; }
    else if (k === '--out' && v) { out.out = v; i += 1; }
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const args = parseCliArgs(process.argv.slice(2));
  const data = generateFixture(args);
  const json = JSON.stringify(data, null, 2) + '\n';
  if (args.out) {
    fs.mkdirSync(path.dirname(args.out), { recursive: true });
    fs.writeFileSync(args.out, json, 'utf8');
  } else {
    process.stdout.write(json);
  }
}
