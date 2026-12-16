import { readStored, writeStored } from './persistence.js';

export function createInitialState() {
  return {
    theme: readStored('cs2:theme', 'light'),
    lens: readStored('cs2:lens', 'structure'),
    recentJobs: readStored('cs2:recent_jobs', []),
    config: null,
    health: null,
    user: {
      signedIn: false,
      userId: null,
      quota: null,
    },
    network: {
      unreachable: false,
      slow: false,
    },
    activeJob: null,
    tree: null,
    graph: null,
    overview: null,
    insights: null,
    diagram: null,
    selectedSymbolId: null,
    selectedSymbol: null,
    error: null,
    loading: false,
  };
}

export function createStore(initial = createInitialState()) {
  let state = initial;
  const listeners = new Set();

  function getState() {
    return state;
  }

  function setState(patchOrFn) {
    const patch = typeof patchOrFn === 'function' ? patchOrFn(state) : patchOrFn;
    if (!patch || typeof patch !== 'object') return state;
    state = { ...state, ...patch };
    for (const listener of listeners) {
      listener(state);
    }
    return state;
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  function setTheme(theme) {
    const next = theme === 'dark' ? 'dark' : 'light';
    writeStored('cs2:theme', next);
    return setState({ theme: next });
  }

  function setLens(lens) {
    writeStored('cs2:lens', lens);
    return setState({ lens });
  }

  return { getState, setState, subscribe, setTheme, setLens };
}
