import { el } from './_dom.js';
import { PipelineStation } from './PipelineStation.js';

export function Stepper({ stages = [] } = {}) {
  return el('ol', { className: 'cs-stepper', 'aria-label': 'Pipeline stages' },
    stages.map((s) => PipelineStation(s))
  );
}
