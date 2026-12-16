export function buildGuidedTour(model) {
  if (!model || !model.nodes || model.nodes.length === 0) {
    return [];
  }

  const chosen = [];
  const usedIds = new Set();

  function pick(node, role, summary) {
    if (!node || usedIds.has(node.id)) return;
    usedIds.add(node.id);
    chosen.push({
      step: chosen.length + 1,
      role,
      symbolId: node.id,
      name: node.name,
      module: node.module,
      summary,
    });
  }

  // Stop 1: Primary entry point
  if (model.entryPoints?.length > 0) {
    const ep = model.entryPoints[0];
    pick(ep, 'Entry point', `${ep.name} starts execution in ${ep.module}.`);
  }

  // Stop 2: Highest-ranked hub
  for (const n of model.rankOrder || []) {
    if (!usedIds.has(n.id)) {
      pick(n, 'Core hub', `${n.name} is a central hub in ${n.module}.`);
      break;
    }
  }

  // Stop 3: Leaf / foundational helper (level 0 with incoming edges)
  const leaf = (model.rankOrder || []).find(
    (n) => !usedIds.has(n.id) && (model.inEdges.get(n.id)?.length || 0) > 0 && (model.outEdges.get(n.id)?.length || 0) === 0
  );
  if (leaf) {
    pick(leaf, 'Leaf helper', `${leaf.name} provides foundational behavior in ${leaf.module}.`);
  }

  // Stop 4: Cycle or hotspot if present
  if (model.cycleNodeIds?.size > 0) {
    const cycId = [...model.cycleNodeIds].find((id) => !usedIds.has(id));
    if (cycId) {
      const cyc = model.nodesById.get(cycId);
      pick(cyc, 'Cycle loop', `${cyc.name} participates in a mutual call cycle.`);
    }
  }

  // Stop 5: Cross-module collaborator or remaining top-ranked symbol
  for (const n of model.rankOrder || []) {
    if (chosen.length >= 5) break;
    if (!usedIds.has(n.id)) {
      pick(n, 'Key collaborator', `${n.name} connects behavior across ${n.module}.`);
    }
  }

  return chosen.slice(0, 5);
}

export function buildArchitectureStoryboard(model) {
  if (!model || !model.modules || model.modules.length === 0) {
    return [];
  }
  return model.modules.map((mod) => {
    const levels = mod.nodes.map((n) => n.level || 0);
    const avgLevel = levels.length ? levels.reduce((a, b) => a + b, 0) / levels.length : 0;
    return {
      module: mod.name,
      colorIndex: mod.colorIndex,
      symbolCount: mod.nodes.length,
      avgLevel: Number(avgLevel.toFixed(2)),
    };
  }).sort((a, b) => b.avgLevel - a.avgLevel || a.module.localeCompare(b.module));
}
