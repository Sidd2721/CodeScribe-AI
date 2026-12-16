export { buildGraphModel } from './graph-model.js';
export { computeLayout } from './layout/layered.js';
export { buildGuidedTour, buildArchitectureStoryboard } from './tour.js';
export { createSpatialIndex } from './spatial-index.js';
export { resolveLabels, getLodTier } from './labels.js';
export { routeTracks } from './routing.js';

import { computeLayout } from './layout/layered.js';

export function computeLayoutAsync(model, opts = {}) {
  const threshold = opts.workerThreshold ?? 200;
  if ((model?.nodes?.length || 0) > threshold && typeof Worker !== 'undefined') {
    return new Promise((resolve) => {
      let worker;
      try {
        worker = new Worker(new URL('./layout.worker.js', import.meta.url), { type: 'module' });
      } catch {
        resolve(computeLayout(model, opts));
        return;
      }
      const id = Math.random().toString(36).slice(2);
      worker.onmessage = (evt) => {
        worker.terminate();
        if (evt.data?.ok) {
          resolve(evt.data.layout);
        } else {
          resolve(computeLayout(model, opts));
        }
      };
      worker.onerror = () => {
        worker.terminate();
        resolve(computeLayout(model, opts));
      };
      worker.postMessage({
        id,
        codeGraph: { nodes: model.nodes, edges: [...model.edges, ...(model.externalEdges || [])] },
        opts,
      });
    });
  }
  return Promise.resolve(computeLayout(model, opts));
}
