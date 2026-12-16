function buildOctilinearPath(x1, y1, x2, y2, offset = 0) {
  const sy = y1 + offset;
  const ty = y2 + offset;
  if (Math.abs(sy - ty) < 1) {
    return `M ${x1} ${sy} L ${x2} ${ty}`;
  }
  const dx = x2 - x1;
  const dy = ty - sy;
  const absDy = Math.abs(dy);
  const chamfer = Math.min(18, Math.max(6, Math.abs(dx) * 0.25), absDy * 0.5);
  const midX = x1 + dx * 0.5;

  if (dx > chamfer * 2) {
    const signY = dy > 0 ? 1 : -1;
    const c1x = midX - chamfer;
    const c2x = midX + chamfer;
    const c2y = sy + signY * Math.min(absDy, chamfer * 2);
    // 45-degree chamfered octilinear dogleg
    if (Math.abs(ty - c2y) < 1) {
      return `M ${x1} ${sy} L ${c1x} ${sy} L ${c2x} ${ty} L ${x2} ${ty}`;
    }
    return `M ${x1} ${sy} L ${midX - chamfer} ${sy} L ${midX} ${sy + signY * chamfer} L ${midX} ${ty - signY * chamfer} L ${midX + chamfer} ${ty} L ${x2} ${ty}`;
  }

  // Backward or tight vertical routing (90-degree stepped loop)
  const loopY = sy - 26 - Math.abs(offset);
  return `M ${x1} ${sy} L ${x1 + 14} ${sy} L ${x1 + 14} ${loopY} L ${x2 - 14} ${loopY} L ${x2 - 14} ${ty} L ${x2} ${ty}`;
}

export function routeTracks(model, stationsById) {
  const tracks = [];
  const pairGroups = new Map();

  for (const edge of model.edges || []) {
    if (!stationsById.has(edge.source) || !stationsById.has(edge.target)) continue;
    const key = `${edge.source}=>${edge.target}`;
    if (!pairGroups.has(key)) pairGroups.set(key, []);
    pairGroups.get(key).push(edge);
  }

  for (const [key, group] of pairGroups.entries()) {
    const primary = group[0];
    const src = stationsById.get(primary.source);
    const tgt = stationsById.get(primary.target);

    // Self-recursion loop
    if (src.id === tgt.id) {
      const r = 20;
      const d = `M ${src.x + 8} ${src.y - 8} L ${src.x + 8} ${src.y - 8 - r} L ${src.x - 8} ${src.y - 8 - r} L ${src.x - 8} ${src.y - 8}`;
      tracks.push({
        id: `track:${key}`,
        source: src.id,
        target: tgt.id,
        d,
        dashed: primary.confidence < 0.8 || primary.type === 'heuristic',
        isCycle: true,
        isSelfLoop: true,
        isInstantiates: primary.type === 'instantiates',
        mergeCount: group.length,
        badgePos: { x: src.x, y: src.y - 8 - r },
        colorIndex: src.colorIndex,
      });
      continue;
    }

    const isCycle = Boolean(model.cycleNodeIds?.has(src.id) && model.cycleNodeIds?.has(tgt.id));
    group.forEach((edge, idx) => {
      const offset = (idx - (group.length - 1) / 2) * 4; // 4px parallel corridor offset
      const d = buildOctilinearPath(src.x, src.y, tgt.x, tgt.y, offset);
      tracks.push({
        id: `track:${key}:${idx}`,
        source: edge.source,
        target: edge.target,
        d,
        dashed: edge.confidence < 0.8 || edge.type === 'heuristic',
        isCycle,
        isSelfLoop: false,
        isInstantiates: edge.type === 'instantiates',
        mergeCount: idx === 0 && group.length > 1 ? group.length : 1,
        badgePos: { x: (src.x + tgt.x) / 2, y: (src.y + tgt.y) / 2 + offset },
        colorIndex: src.colorIndex,
      });
    });
  }

  // External call stubs
  for (const ext of model.externalEdges || []) {
    const src = stationsById.get(ext.source);
    if (!src) continue;
    tracks.push({
      id: `stub:${ext.source}=>${ext.target}`,
      source: ext.source,
      target: ext.target,
      d: `M ${src.x} ${src.y} L ${src.x + 28} ${src.y + 10}`,
      dashed: true,
      isExternalStub: true,
      isCycle: false,
      isSelfLoop: false,
      isInstantiates: false,
      mergeCount: 1,
      badgePos: { x: src.x + 28, y: src.y + 10 },
      colorIndex: src.colorIndex,
    });
  }

  return tracks;
}
