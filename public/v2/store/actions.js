import { readStored, writeStored } from './persistence.js';

export function createActions(store, client) {
  async function bootstrapApp({ signal } = {}) {
    store.setState({ loading: true, error: null });
    try {
      const [config, me] = await Promise.all([
        client.getConfig({ signal }),
        client.getMe({ signal }).catch(() => ({ signedIn: false, userId: null, quota: null })),
      ]);
      store.setState({ config, user: me, loading: false });
      return { config, me };
    } catch (err) {
      store.setState({ error: err, loading: false });
      throw err;
    }
  }

  async function startAnalysis(payload, { signal } = {}) {
    store.setState({ loading: true, error: null });
    try {
      let job = await client.analyze(payload, { signal });
      store.setState({ activeJob: job });

      // Persist minimal recent job entry
      const prev = readStored('cs2:recent_jobs', []);
      const next = [{ jobId: job.jobId, mode: job.mode, status: job.status, ts: Date.now() }, ...prev.filter((j) => j.jobId !== job.jobId)].slice(0, 10);
      writeStored('cs2:recent_jobs', next);
      store.setState({ recentJobs: next });

      if (!job.done) {
        // Tree & graph are readable before completion (verified in Phase 0)
        loadJobWorkspace(job.jobId, { signal }).catch(() => {});
        job = await client.driveJob(job.jobId, {
          signal,
          onProgress: (updated) => store.setState({ activeJob: updated }),
        });
      }

      if (job) {
        store.setState({ activeJob: job });
        await loadJobWorkspace(job.jobId, { signal });
      }
      store.setState({ loading: false });
      return job;
    } catch (err) {
      store.setState({ error: err, loading: false });
      throw err;
    }
  }

  async function loadJobWorkspace(jobId, { signal } = {}) {
    const [job, tree, overview, insights] = await Promise.all([
      client.getJob(jobId, { signal }),
      client.getTree(jobId, { signal }),
      client.getOverview(jobId, { signal }),
      client.getInsights(jobId, { signal }),
    ]);
    const graph = await client.getGraph(jobId, tree.root ? { root: tree.root } : null, { signal });
    store.setState({ activeJob: job, tree, graph, overview, insights });
    return { job, tree, graph, overview, insights };
  }

  async function selectSymbol(jobId, symbolId, { signal } = {}) {
    store.setState({ selectedSymbolId: symbolId });
    const sym = await client.getSymbol(jobId, symbolId, { signal });
    store.setState({ selectedSymbol: sym });
    return sym;
  }

  async function loadDiagram(jobId, opts = {}, reqOpts = {}) {
    const diagram = await client.getDiagram(jobId, opts, reqOpts);
    store.setState({ diagram });
    return diagram;
  }

  async function deleteJob(jobId, { signal } = {}) {
    await client.deleteJob(jobId, { signal });
    const prev = readStored('cs2:recent_jobs', []);
    const next = prev.filter((j) => j.jobId !== jobId);
    writeStored('cs2:recent_jobs', next);
    const patch = { recentJobs: next };
    if (store.getState().activeJob?.jobId === jobId) {
      patch.activeJob = null;
      patch.tree = null;
      patch.graph = null;
      patch.overview = null;
      patch.insights = null;
      patch.diagram = null;
      patch.selectedSymbol = null;
      patch.selectedSymbolId = null;
    }
    store.setState(patch);
  }

  return {
    bootstrapApp,
    startAnalysis,
    loadJobWorkspace,
    selectSymbol,
    loadDiagram,
    deleteJob,
  };
}
