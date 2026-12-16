import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildGraphModel,
  computeLayout,
  computeLayoutAsync,
  buildGuidedTour,
  buildArchitectureStoryboard,
  createSpatialIndex,
  resolveLabels,
} from '../../../public/v2/engine/index.js';

function makeChainGraph() {
  return {
    nodes: [
      { id: 'a.py::entry', name: 'entry', kind: 'function', module: 'a.py', level: 2, rank: 0.4 },
      { id: 'b.py::mid', name: 'mid', kind: 'function', module: 'b.py', level: 1, rank: 0.3 },
      { id: 'c.py::leaf', name: 'leaf', kind: 'function', module: 'c.py', level: 0, rank: 0.2 },
      { id: 'd.py::orphan', name: 'orphan', kind: 'function', module: 'd.py', level: 0, rank: 0.1 },
    ],
    edges: [
      { source: 'a.py::entry', target: 'b.py::mid', type: 'calls', confidence: 1.0 },
      { source: 'b.py::mid', target: 'c.py::leaf', type: 'calls', confidence: 1.0 },
      { source: 'c.py::leaf', target: 'external::json.dumps', type: 'calls', confidence: 0.7 },
    ],
  };
}

test('layout is deterministic with 0 overlaps and monotone solid edges', async () => {
  const model = buildGraphModel(makeChainGraph());
  const l1 = computeLayout(model);
  const l2 = await computeLayoutAsync(model);
  assert.deepEqual(l1, l2);
  assert.equal(l1.metrics.overlaps, 0);
  assert.equal(l1.siding.length, 1);
  assert.equal(l1.siding[0].id, 'd.py::orphan');

  const stMap = new Map(l1.stations.map((s) => [s.id, s]));
  assert.ok(stMap.get('a.py::entry').x < stMap.get('b.py::mid').x);
  assert.ok(stMap.get('b.py::mid').x < stMap.get('c.py::leaf').x);
  assert.ok(l1.tracks.some((t) => t.isExternalStub));
});

test('barycenter sweep reduces crossings below naive order', () => {
  // Naive alphabetical order: a1->b2, a2->b1 crosses! Barycenter resolves it.
  const graph = {
    nodes: [
      { id: 'm.py::a1', name: 'a1', module: 'm.py', level: 1, rank: 0.2 },
      { id: 'm.py::a2', name: 'a2', module: 'm.py', level: 1, rank: 0.2 },
      { id: 'n.py::b1', name: 'b1', module: 'n.py', level: 0, rank: 0.2 },
      { id: 'n.py::b2', name: 'b2', module: 'n.py', level: 0, rank: 0.2 },
    ],
    edges: [
      { source: 'm.py::a1', target: 'n.py::b2', type: 'calls', confidence: 1 },
      { source: 'm.py::a2', target: 'n.py::b1', type: 'calls', confidence: 1 },
    ],
  };
  const layout = computeLayout(buildGraphModel(graph));
  assert.equal(layout.metrics.overlaps, 0);
  assert.ok(layout.metrics.naiveCrossings >= 1);
  assert.ok(layout.metrics.crossings < layout.metrics.naiveCrossings);
});

test('SCC cycles and self-recursion are detected and laid out cleanly', () => {
  const graph = {
    nodes: [
      { id: 'c.py::alpha', name: 'alpha', module: 'c.py', level: 0, rank: 0.3 },
      { id: 'c.py::beta', name: 'beta', module: 'c.py', level: 0, rank: 0.3 },
      { id: 'c.py::self_rec', name: 'self_rec', module: 'c.py', level: 1, rank: 0.2 },
    ],
    edges: [
      { source: 'c.py::alpha', target: 'c.py::beta', type: 'calls', confidence: 1 },
      { source: 'c.py::beta', target: 'c.py::alpha', type: 'calls', confidence: 1 },
      { source: 'c.py::self_rec', target: 'c.py::self_rec', type: 'calls', confidence: 1 },
      { source: 'c.py::self_rec', target: 'c.py::alpha', type: 'instantiates', confidence: 1 },
    ],
  };
  const model = buildGraphModel(graph);
  assert.ok(model.cycleNodeIds.has('c.py::alpha'));
  assert.ok(model.cycleNodeIds.has('c.py::beta'));
  assert.ok(model.cycleNodeIds.has('c.py::self_rec'));

  const layout = computeLayout(model);
  assert.equal(layout.metrics.overlaps, 0);
  assert.ok(layout.tracks.some((t) => t.isSelfLoop));
  assert.ok(layout.tracks.some((t) => t.isInstantiates));
  assert.ok(layout.tracks.some((t) => t.isCycle));
});

test('handles 0-node and 1-node graphs gracefully', () => {
  const emptyModel = buildGraphModel({ nodes: [], edges: [] });
  const emptyLayout = computeLayout(emptyModel);
  assert.equal(emptyLayout.stations.length, 0);
  assert.equal(emptyLayout.metrics.overlaps, 0);
  assert.deepEqual(buildGuidedTour(emptyModel), []);

  const oneModel = buildGraphModel({ nodes: [{ id: 'solo.py::run', name: 'run', module: 'solo.py', level: 0, rank: 1 }], edges: [] });
  const oneLayout = computeLayout(oneModel);
  assert.equal(oneLayout.stations.length, 1);
  assert.equal(oneLayout.siding.length, 0);
  assert.equal(oneLayout.metrics.overlaps, 0);
});

test('handles 600+ node synthetic graph with clustering and searchFirst', () => {
  const nodes = [];
  const edges = [];
  for (let i = 0; i < 610; i += 1) {
    const mod = `mod_${i % 10}.py`;
    nodes.push({ id: `${mod}::f_${i}`, name: `f_${i}`, module: mod, level: 610 - i, rank: 1 / (i + 1) });
    if (i < 609) {
      edges.push({ source: `${mod}::f_${i}`, target: `mod_${(i + 1) % 10}.py::f_${i + 1}`, type: 'calls', confidence: 1 });
    }
  }
  const model = buildGraphModel({ nodes, edges });
  const layout = computeLayout(model);
  assert.equal(layout.searchFirst, true);
  assert.ok(layout.clusters.length > 0);
  assert.equal(layout.metrics.overlaps, 0);
});

test('handles pathological 300-fn module, 200-char names, and unicode names', () => {
  const nodes = [];
  const edges = [];
  const longName = 'x'.repeat(200);
  nodes.push({ id: `mono.py::${longName}`, name: longName, module: 'mono.py', level: 2, rank: 0.9 });
  nodes.push({ id: 'mono.py::गणना_फ़ंक्शन', name: 'गणना_फ़ंक्शन', module: 'mono.py', level: 1, rank: 0.8 });
  for (let i = 0; i < 300; i += 1) {
    nodes.push({ id: `mono.py::fn_${i}`, name: `fn_${i}`, module: 'mono.py', level: 0, rank: 0.01 });
  }
  edges.push({ source: `mono.py::${longName}`, target: 'mono.py::गणना_फ़ंक्शन', type: 'calls', confidence: 1 });
  edges.push({ source: 'mono.py::गणना_फ़ंक्शन', target: 'mono.py::fn_0', type: 'calls', confidence: 1 });

  const layout = computeLayout(buildGraphModel({ nodes, edges }));
  assert.equal(layout.metrics.overlaps, 0);
  const labels = resolveLabels(layout.stations, 1.2);
  assert.ok(labels.length > 0);
});

test('tour, storyboard, spatial index, and label LOD tiers work', () => {
  const model = buildGraphModel(makeChainGraph());
  const tour = buildGuidedTour(model);
  assert.ok(tour.length >= 3 && tour.length <= 5);
  assert.equal(tour[0].symbolId, 'a.py::entry');

  const board = buildArchitectureStoryboard(model);
  assert.equal(board[0].module, 'a.py');

  const layout = computeLayout(model);
  const idx = createSpatialIndex(layout.stations);
  const st0 = layout.stations[0];
  assert.equal(idx.hitTest(st0.x + 2, st0.y + 2, 16)?.id, st0.id);
  assert.ok(idx.queryRect(0, 0, layout.width, layout.height).length >= layout.stations.length);

  assert.deepEqual(resolveLabels(layout.stations, 0.2), []);
  assert.ok(resolveLabels(layout.stations, 0.8).length > 0);
});
