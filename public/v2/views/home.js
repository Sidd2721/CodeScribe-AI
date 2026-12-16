/**
 * CodeScribe AI v2 — Home View (#/)
 */

import { Button, Card, Chip } from '../components/index.js';
import { HOME, LABELS } from '../copy/strings.js';
import { isReducedMotion, observeActivity } from '../fx/motion.js';

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = v;
    else if (k === 'textContent') node.textContent = v;
    else node.setAttribute(k, String(v));
  }
  for (const c of Array.isArray(children) ? children : [children]) {
    if (c === null || c === undefined) continue;
    node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return node;
}

const EXAMPLE_STATIONS = [
  { id: 'cli', label: 'cli.main', x: 64, y: 74, line: 'var(--cs-line-1)' },
  { id: 'router', label: 'router.dispatch', x: 184, y: 74, line: 'var(--cs-line-1)' },
  { id: 'planner', label: 'planner.build', x: 304, y: 124, line: 'var(--cs-line-2)' },
  { id: 'runner', label: 'runner.exec', x: 424, y: 124, line: 'var(--cs-line-2)' },
  { id: 'store', label: 'store.save', x: 520, y: 174, line: 'var(--cs-line-3)' },
];

function buildExampleMapSvg() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 580 230');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Example metro map of taskflow sample repository');
  svg.classList.add('cs-example-svg');

  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', 'M 64 74 L 184 74 L 234 124 L 424 124 L 474 174 L 520 174');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'var(--cs-line-1)');
  path.setAttribute('stroke-width', '4');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(path);

  const heur = document.createElementNS(ns, 'path');
  heur.setAttribute('d', 'M 184 74 L 304 124');
  heur.setAttribute('fill', 'none');
  heur.setAttribute('stroke', 'var(--cs-line-2)');
  heur.setAttribute('stroke-width', '2.5');
  heur.setAttribute('stroke-dasharray', '6 4');
  svg.appendChild(heur);

  for (const st of EXAMPLE_STATIONS) {
    const g = document.createElementNS(ns, 'g');
    const c = document.createElementNS(ns, 'circle');
    c.setAttribute('cx', String(st.x));
    c.setAttribute('cy', String(st.y));
    c.setAttribute('r', '7');
    c.setAttribute('fill', 'var(--cs-surface)');
    c.setAttribute('stroke', st.line);
    c.setAttribute('stroke-width', '3');

    const txt = document.createElementNS(ns, 'text');
    txt.setAttribute('x', String(st.x));
    txt.setAttribute('y', String(st.y + 22));
    txt.setAttribute('text-anchor', 'middle');
    txt.setAttribute('fill', 'var(--cs-text)');
    txt.setAttribute('font-size', '11');
    txt.setAttribute('font-family', 'var(--cs-font-mono)');
    txt.textContent = st.label;

    g.appendChild(c);
    g.appendChild(txt);
    svg.appendChild(g);
  }

  const train = document.createElementNS(ns, 'circle');
  train.setAttribute('cx', String(EXAMPLE_STATIONS[0].x));
  train.setAttribute('cy', String(EXAMPLE_STATIONS[0].y));
  train.setAttribute('r', '5');
  train.setAttribute('fill', 'var(--cs-accent)');
  svg.appendChild(train);

  return { svg, train };
}

export async function renderHomeView({ root, store, router }) {
  const { svg, train } = buildExampleMapSvg();
  let stepIdx = 0;
  let timer = null;

  const stopLabel = el('span', { className: 'mono', textContent: `Stop 1/5: ${EXAMPLE_STATIONS[0].label}` });
  function setTrainStop(idx) {
    stepIdx = ((idx % EXAMPLE_STATIONS.length) + EXAMPLE_STATIONS.length) % EXAMPLE_STATIONS.length;
    const st = EXAMPLE_STATIONS[stepIdx];
    train.setAttribute('cx', String(st.x));
    train.setAttribute('cy', String(st.y));
    stopLabel.textContent = `Stop ${stepIdx + 1}/5: ${st.label}`;
  }

  const mapStage = el('div', { className: 'cs-blueprint-stage', style: 'padding: 16px;' }, [
    el('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;' }, [
      Chip({ label: HOME.exampleBadge, tone: 'accent' }),
      stopLabel,
    ]),
    svg,
    el('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin-top:8px;gap:8px;flex-wrap:wrap;' }, [
      el('span', { style: 'font-size:0.75rem;color:var(--cs-text-muted);', textContent: LABELS.possiblePath }),
      el('div', { style: 'display:flex;gap:8px;' }, [
        Button({ label: 'Prev stop', variant: 'ghost', onClick: () => setTrainStop(stepIdx - 1) }),
        Button({ label: 'Next stop', variant: 'ghost', onClick: () => setTrainStop(stepIdx + 1) }),
      ]),
    ]),
  ]);

  function startLoop() {
    if (timer || isReducedMotion()) return;
    timer = window.setInterval(() => setTrainStop(stepIdx + 1), 1600);
  }
  function stopLoop() {
    if (timer) {
      window.clearInterval(timer);
      timer = null;
    }
  }
  const disconnectActivity = observeActivity(mapStage, (active) => {
    if (active) startLoop();
    else stopLoop();
  });
  if (!isReducedMotion()) startLoop();

  const signedIn = Boolean(store.getState().user?.signedIn);

  const trustItems = [...HOME.trustStrip.slice(0, 2), 'Secrets hidden before analysis; no AI in Instant mode'];

  const heroLeft = el('div', {}, [
    el('h1', { className: 'cs-hero-title', textContent: HOME.headline }),
    el('p', { className: 'cs-hero-sub', textContent: HOME.sub }),
    el('div', { className: 'cs-hero-actions' }, [
      Button({
        label: HOME.cta,
        variant: 'primary',
        onClick: () => router.navigate('/new'),
      }),
      !signedIn
        ? Button({
            label: 'Sign in',
            variant: 'ghost',
            onClick: () => router.navigate('/account'),
          })
        : null,
    ]),
    el('div', { className: 'cs-trust-strip' },
      trustItems.map((item) => el('span', { textContent: item })),
    ),
  ]);

  const hero = el('section', { className: 'cs-hero-grid' }, [heroLeft, mapStage]);

  const stepsSection = el('section', { style: 'margin-top:32px;' }, [
    el('h2', { textContent: 'How it works in 3 steps', style: 'margin:0 0 16px 0;font-size:1.25rem;' }),
    el('div', { className: 'cs-grid-3' },
      HOME.steps.map((s) =>
        Card({
          title: `${s.step}. ${s.title}`,
          body: el('p', { textContent: s.body, style: 'margin:0;color:var(--cs-text-secondary);' }),
        }),
      ),
    ),
  ]);

  function buildMiniPreviewSvg(kind) {
    const ns = 'http://www.w3.org/2000/svg';
    const s = document.createElementNS(ns, 'svg');
    s.setAttribute('viewBox', '0 0 180 56');
    s.setAttribute('width', '100%');
    s.setAttribute('height', '56');
    s.setAttribute('aria-hidden', 'true');
    const add = (tag, attrs) => {
      const n = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
      s.appendChild(n);
      return n;
    };
    if (kind === 'map') {
      add('path', { d: 'M 18 18 L 76 18 L 106 38 L 162 38', fill: 'none', stroke: 'var(--cs-line-1)', 'stroke-width': 3, 'stroke-linecap': 'round' });
      add('circle', { cx: 18, cy: 18, r: 5, fill: 'var(--cs-surface)', stroke: 'var(--cs-line-1)', 'stroke-width': 2.5 });
      add('circle', { cx: 76, cy: 18, r: 5, fill: 'var(--cs-surface)', stroke: 'var(--cs-line-2)', 'stroke-width': 2.5 });
      add('circle', { cx: 162, cy: 38, r: 5, fill: 'var(--cs-surface)', stroke: 'var(--cs-line-3)', 'stroke-width': 2.5 });
    } else if (kind === 'journey') {
      add('path', { d: 'M 20 28 L 160 28', fill: 'none', stroke: 'var(--cs-border-strong)', 'stroke-width': 2, 'stroke-dasharray': '4 3' });
      add('circle', { cx: 24, cy: 28, r: 5, fill: 'var(--cs-line-1)' });
      add('circle', { cx: 90, cy: 28, r: 6, fill: 'var(--cs-accent)' });
      add('circle', { cx: 156, cy: 28, r: 5, fill: 'var(--cs-ok)' });
    } else if (kind === 'anatomy') {
      add('rect', { x: 10, y: 14, width: 38, height: 28, rx: 4, fill: 'var(--cs-surface-2)', stroke: 'var(--cs-line-1)', 'stroke-width': 1.5 });
      add('line', { x1: 48, y1: 28, x2: 64, y2: 28, stroke: 'var(--cs-line-1)', 'stroke-width': 2 });
      add('rect', { x: 64, y: 8, width: 52, height: 40, rx: 6, fill: 'var(--cs-accent-tint)', stroke: 'var(--cs-accent)', 'stroke-width': 2 });
      add('line', { x1: 116, y1: 28, x2: 132, y2: 28, stroke: 'var(--cs-ok)', 'stroke-width': 2 });
      add('rect', { x: 132, y: 14, width: 38, height: 28, rx: 4, fill: 'var(--cs-ok-bg)', stroke: 'var(--cs-ok)', 'stroke-width': 1.5 });
    } else {
      add('circle', { cx: 42, cy: 28, r: 18, fill: 'none', stroke: 'var(--cs-border)', 'stroke-width': 5 });
      add('circle', { cx: 42, cy: 28, r: 18, fill: 'none', stroke: 'var(--cs-ok)', 'stroke-width': 5, 'stroke-dasharray': '92 113', transform: 'rotate(-90 42 28)' });
      add('rect', { x: 78, y: 16, width: 84, height: 8, rx: 3, fill: 'var(--cs-ok)' });
      add('rect', { x: 78, y: 30, width: 56, height: 8, rx: 3, fill: 'var(--cs-warn)' });
    }
    return s;
  }

  const deliverables = [
    ['map', 'Code Map', 'Interactive module lines, fare-zone levels, and cycle highlights.'],
    ['journey', 'Guided Journey', 'Step-by-step possible call path from entry point to leaf helper.'],
    ['anatomy', 'Function Anatomy', 'Parameters, returns, raises, side effects, and source-grounded claims.'],
    ['health', 'Health & Exports', 'Centrality hotspots, dead-code candidates, and Markdown/JSON/HTML bundles.'],
  ];

  const whatYouGet = el('section', { style: 'margin-top:32px;' }, [
    el('h2', { textContent: 'What you get', style: 'margin:0 0 16px 0;font-size:1.25rem;' }),
    el('div', { className: 'cs-grid-4' },
      deliverables.map(([kind, title, desc]) =>
        Card({
          title,
          body: el('div', { style: 'display:flex;flex-direction:column;gap:10px;' }, [
            buildMiniPreviewSvg(kind),
            el('p', { textContent: desc, style: 'margin:0;color:var(--cs-text-secondary);font-size:0.875rem;' }),
          ]),
        }),
      ),
    ),
  ]);

  root.replaceChildren(hero, stepsSection, whatYouGet);

  return () => {
    stopLoop();
    disconnectActivity();
  };
}
