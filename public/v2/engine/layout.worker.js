import { buildGraphModel } from './graph-model.js';
import { computeLayout } from './layout/layered.js';

self.onmessage = (evt) => {
  const { id, codeGraph, opts } = evt.data || {};
  try {
    const model = buildGraphModel(codeGraph);
    const layout = computeLayout(model, opts);
    self.postMessage({ id, ok: true, layout });
  } catch (err) {
    self.postMessage({ id, ok: false, error: err?.message || String(err) });
  }
};
