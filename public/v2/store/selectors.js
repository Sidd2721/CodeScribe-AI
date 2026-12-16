export function selectTheme(state) {
  return state.theme || 'light';
}

export function selectLens(state) {
  return state.lens || 'structure';
}

export function selectIsSignedIn(state) {
  return Boolean(state.user?.signedIn);
}

export function selectActiveJob(state) {
  return state.activeJob;
}

export function selectCodeGraph(state) {
  return state.graph;
}

export function selectTree(state) {
  return state.tree;
}

export function selectSelectedSymbol(state) {
  return state.selectedSymbol;
}

export function selectCycleNodeIds(state) {
  const ids = new Set();
  for (const cycle of state.graph?.cycles || []) {
    if (Array.isArray(cycle)) {
      for (const id of cycle) ids.add(id);
    }
  }
  return ids;
}

export function selectDeadCodeIds(state) {
  return new Set(state.graph?.deadCodeCandidates || []);
}
