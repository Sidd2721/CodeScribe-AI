import { routeTracks } from '../routing.js';

const X_STEP = 170;
const Y_STEP = 64; // >= 56px minimum station spacing
const PAD_X = 96;
const PAD_Y = 72;
const LANE_GAP = 28;

function buildSccDagLayers(model, connectedIds) {
  const sccOf = new Map();
  model.sccs.forEach((comp, idx) => {
    for (const id of comp) sccOf.set(id, idx);
  });

  // Check if backend `level` is strictly monotone (caller > callee) along solid inter-SCC edges
  let maxLevel = 0;
  for (const id of connectedIds) {
    maxLevel = Math.max(maxLevel, model.nodesById.get(id).level || 0);
  }
  let levelMonotone = true;
  for (const e of model.edges) {
    if (!connectedIds.has(e.source) || !connectedIds.has(e.target)) continue;
    if (e.confidence < 0.8 || e.type === 'heuristic') continue;
    if (sccOf.get(e.source) === sccOf.get(e.target)) continue;
    const sl = model.nodesById.get(e.source).level || 0;
    const tl = model.nodesById.get(e.target).level || 0;
    if (sl <= tl) {
      levelMonotone = false;
      break;
    }
  }

  const layerByNode = new Map();
  if (levelMonotone) {
    for (const id of connectedIds) {
      const lvl = model.nodesById.get(id).level || 0;
      layerByNode.set(id, maxLevel - lvl);
    }
    return layerByNode;
  }

  // Condensed DAG longest-path from entry-point SCCs
  const activeSccs = new Set();
  for (const id of connectedIds) activeSccs.add(sccOf.get(id));

  const dagOut = new Map();
  const inDeg = new Map();
  for (const s of activeSccs) {
    dagOut.set(s, new Set());
    inDeg.set(s, 0);
  }

  for (const e of model.edges) {
    if (!connectedIds.has(e.source) || !connectedIds.has(e.target)) continue;
    const su = sccOf.get(e.source);
    const sv = sccOf.get(e.target);
    if (su !== sv && !dagOut.get(su).has(sv)) {
      dagOut.get(su).add(sv);
      inDeg.set(sv, inDeg.get(sv) + 1);
    }
  }

  const sccDepth = new Map();
  const queue = [];
  for (const s of activeSccs) {
    if (inDeg.get(s) === 0) {
      sccDepth.set(s, 0);
      queue.push(s);
    }
  }
  while (queue.length > 0) {
    const u = queue.shift();
    const du = sccDepth.get(u) || 0;
    for (const v of dagOut.get(u)) {
      sccDepth.set(v, Math.max(sccDepth.get(v) || 0, du + 1));
      inDeg.set(v, inDeg.get(v) - 1);
      if (inDeg.get(v) === 0) queue.push(v);
    }
  }

  for (const id of connectedIds) {
    layerByNode.set(id, sccDepth.get(sccOf.get(id)) || 0);
  }
  return layerByNode;
}

function countCrossings(edges, yById, layerById) {
  let crossings = 0;
  const valid = edges.filter((e) => yById.has(e.source) && yById.has(e.target) && layerById.get(e.source) !== layerById.get(e.target));
  for (let i = 0; i < valid.length; i += 1) {
    const a = valid[i];
    const ax1 = layerById.get(a.source);
    const ax2 = layerById.get(a.target);
    const aMinX = Math.min(ax1, ax2);
    const aMaxX = Math.max(ax1, ax2);
    const ay1 = yById.get(a.source);
    const ay2 = yById.get(a.target);
    for (let j = i + 1; j < valid.length; j += 1) {
      const b = valid[j];
      const bx1 = layerById.get(b.source);
      const bx2 = layerById.get(b.target);
      const bMinX = Math.min(bx1, bx2);
      const bMaxX = Math.max(bx1, bx2);
      if (aMaxX <= bMinX || bMaxX <= aMinX) continue;
      const by1 = yById.get(b.source);
      const by2 = yById.get(b.target);
      if ((ay1 - by1) * (ay2 - by2) < 0) {
        crossings += 1;
      }
    }
  }
  return crossings;
}

function assignStationCoords(model, connectedIds, moduleOrder, nodeOrderInModule, layerByNode) {
  const stations = [];
  const stationsById = new Map();
  const lanes = [];
  const yById = new Map();

  let curY = PAD_Y;
  const maxLayer = Math.max(0, ...layerByNode.values());

  for (const mod of moduleOrder) {
    const modNodes = nodeOrderInModule.get(mod.name) || [];
    if (modNodes.length === 0) continue;

    // Group by layerX within module
    const byLayer = new Map();
    let maxPerCell = 1;
    for (const n of modNodes) {
      const lx = layerByNode.get(n.id) || 0;
      if (!byLayer.has(lx)) byLayer.set(lx, []);
      byLayer.get(lx).push(n);
      maxPerCell = Math.max(maxPerCell, byLayer.get(lx).length);
    }

    const laneHeight = Math.max(Y_STEP, maxPerCell * Y_STEP);
    const laneTop = curY;

    for (const [lx, cellNodes] of byLayer.entries()) {
      const baseX = PAD_X + lx * X_STEP;
      if (cellNodes.length > 1 && cellNodes.every((n) => model.cycleNodeIds.has(n.id))) {
        // Place cycle SCC in one cell ring with >= 56px spacing
        const radius = Math.max(36, (cellNodes.length * 60) / (2 * Math.PI));
        const cx = baseX;
        const cy = laneTop + laneHeight / 2;
        cellNodes.forEach((n, idx) => {
          const angle = (2 * Math.PI * idx) / cellNodes.length;
          const x = Math.round(cx + radius * Math.cos(angle));
          const y = Math.round(cy + radius * Math.sin(angle));
          const st = {
            ...n,
            x,
            y,
            layerX: lx,
            colorIndex: mod.colorIndex,
            isCycle: true,
            isEntryPoint: model.entryPoints.some((ep) => ep.id === n.id),
          };
          stations.push(st);
          stationsById.set(n.id, st);
          yById.set(n.id, y);
        });
      } else {
        cellNodes.forEach((n, idx) => {
          const x = baseX;
          const y = Math.round(laneTop + idx * Y_STEP + Y_STEP / 2);
          const st = {
            ...n,
            x,
            y,
            layerX: lx,
            colorIndex: mod.colorIndex,
            isCycle: model.cycleNodeIds.has(n.id),
            isEntryPoint: model.entryPoints.some((ep) => ep.id === n.id),
          };
          stations.push(st);
          stationsById.set(n.id, st);
          yById.set(n.id, y);
        });
      }
    }

    lanes.push({
      module: mod.name,
      colorIndex: mod.colorIndex,
      y: laneTop,
      height: laneHeight,
      nodeCount: modNodes.length,
    });
    curY += laneHeight + LANE_GAP;
  }

  return { stations, stationsById, lanes, yById, maxLayer, bottomY: curY };
}

export function computeLayout(model, opts = {}) {
  const nodes = model?.nodes || [];
  if (nodes.length === 0) {
    return {
      width: 0,
      height: 0,
      zones: [],
      lanes: [],
      stations: [],
      tracks: [],
      siding: [],
      clusters: [],
      searchFirst: false,
      metrics: { crossings: 0, naiveCrossings: 0, overlaps: 0 },
    };
  }

  const connectedIds = new Set();
  const isolatedNodes = [];
  for (const n of nodes) {
    const hasOut = (model.outEdges.get(n.id) || []).length > 0;
    const hasIn = (model.inEdges.get(n.id) || []).length > 0;
    if (hasOut || hasIn || model.externalEdges.some((e) => e.source === n.id)) {
      connectedIds.add(n.id);
    } else {
      isolatedNodes.push(n);
    }
  }
  if (connectedIds.size === 0 && isolatedNodes.length <= 4) {
    // Small unconnected snippets stay on main stage rather than empty stage + siding
    while (isolatedNodes.length > 0) {
      connectedIds.add(isolatedNodes.pop().id);
    }
  }

  const layerByNode = buildSccDagLayers(model, connectedIds);
  const searchFirst = nodes.length > 600;
  const clusterThreshold = opts.clusterThreshold ?? 150;

  // Initial naive order (alphabetical modules & nodes)
  let moduleOrder = model.modules
    .map((m) => ({
      ...m,
      connectedNodes: m.nodes.filter((n) => connectedIds.has(n.id)).sort((a, b) => a.id.localeCompare(b.id)),
    }))
    .filter((m) => m.connectedNodes.length > 0);

  const nodeOrderInModule = new Map();
  for (const m of moduleOrder) {
    nodeOrderInModule.set(m.name, [...m.connectedNodes]);
  }

  const naive = assignStationCoords(model, connectedIds, moduleOrder, nodeOrderInModule, layerByNode);
  const naiveCrossings = countCrossings(model.edges, naive.yById, layerByNode);

  // Alternating barycenter sweeps (6 sweeps) to monotonically reduce crossings
  let bestY = naive.yById;
  let bestCrossings = naiveCrossings;
  let bestModuleOrder = [...moduleOrder];
  let bestNodeOrder = new Map([...nodeOrderInModule.entries()].map(([k, v]) => [k, [...v]]));

  for (let sweep = 0; sweep < 6; sweep += 1) {
    const useOutgoing = sweep % 2 === 0;
    const modScore = new Map();
    for (const m of moduleOrder) {
      let sum = 0;
      let cnt = 0;
      for (const n of nodeOrderInModule.get(m.name)) {
        const neighbors = useOutgoing ? (model.outEdges.get(n.id) || []).map((e) => e.target) : (model.inEdges.get(n.id) || []).map((e) => e.source);
        for (const nbr of neighbors) {
          if (bestY.has(nbr)) {
            sum += bestY.get(nbr);
            cnt += 1;
          }
        }
      }
      modScore.set(m.name, cnt > 0 ? sum / cnt : bestY.get(nodeOrderInModule.get(m.name)[0]?.id) || 0);
    }
    moduleOrder = [...moduleOrder].sort((a, b) => (modScore.get(a.name) - modScore.get(b.name)) || a.name.localeCompare(b.name));

    for (const m of moduleOrder) {
      const list = nodeOrderInModule.get(m.name);
      const nScore = new Map();
      for (const n of list) {
        let sum = 0;
        let cnt = 0;
        const neighbors = useOutgoing ? (model.outEdges.get(n.id) || []).map((e) => e.target) : (model.inEdges.get(n.id) || []).map((e) => e.source);
        for (const nbr of neighbors) {
          if (bestY.has(nbr)) {
            sum += bestY.get(nbr);
            cnt += 1;
          }
        }
        nScore.set(n.id, cnt > 0 ? sum / cnt : bestY.get(n.id) || 0);
      }
      list.sort((a, b) => (nScore.get(a.id) - nScore.get(b.id)) || a.id.localeCompare(b.id));
    }

    const updated = assignStationCoords(model, connectedIds, moduleOrder, nodeOrderInModule, layerByNode);
    const updatedCrossings = countCrossings(model.edges, updated.yById, layerByNode);
    bestY = updated.yById;
    if (updatedCrossings <= bestCrossings) {
      bestCrossings = updatedCrossings;
      bestModuleOrder = [...moduleOrder];
      bestNodeOrder = new Map([...nodeOrderInModule.entries()].map(([k, v]) => [k, [...v]]));
    }
  }

  const final = assignStationCoords(model, connectedIds, bestModuleOrder, bestNodeOrder, layerByNode);
  const crossings = bestCrossings;

  // Siding strip for unconnected nodes
  const sidingY = Math.max(PAD_Y + Y_STEP, final.bottomY + 24);
  const siding = isolatedNodes
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((n, idx) => ({
      ...n,
      x: PAD_X + idx * 80,
      y: sidingY,
      colorIndex: 1,
      isSiding: true,
    }));

  // Clusters for >150 connected nodes
  const clusters = connectedIds.size > clusterThreshold
    ? final.lanes.map((lane) => ({
        id: `cluster:${lane.module}`,
        module: lane.module,
        colorIndex: lane.colorIndex,
        x: PAD_X,
        y: lane.y + lane.height / 2,
        nodeCount: lane.nodeCount,
        expanded: false,
      }))
    : [];

  const zones = [];
  for (let lx = 0; lx <= final.maxLayer; lx += 1) {
    zones.push({
      index: lx,
      label: lx === 0 ? 'Zone 1 · Entry' : lx === final.maxLayer ? `Zone ${lx + 1} · Leaves` : `Zone ${lx + 1}`,
      x: PAD_X + lx * X_STEP - X_STEP / 2,
      width: X_STEP,
    });
  }

  const tracks = routeTracks(model, final.stationsById);

  // Count any station overlaps (< 56px)
  let overlaps = 0;
  const allPlaced = [...final.stations, ...siding];
  for (let i = 0; i < allPlaced.length; i += 1) {
    for (let j = i + 1; j < allPlaced.length; j += 1) {
      const dx = allPlaced[i].x - allPlaced[j].x;
      const dy = allPlaced[i].y - allPlaced[j].y;
      if (dx * dx + dy * dy < 56 * 56) {
        overlaps += 1;
      }
    }
  }

  const maxStationX = Math.max(320, ...allPlaced.map((s) => s.x + PAD_X));
  const maxStationY = Math.max(240, ...allPlaced.map((s) => s.y + PAD_Y));

  return {
    width: maxStationX,
    height: maxStationY,
    zones,
    lanes: final.lanes,
    stations: final.stations,
    tracks,
    siding,
    clusters,
    searchFirst,
    metrics: {
      crossings,
      naiveCrossings,
      overlaps,
    },
  };
}
