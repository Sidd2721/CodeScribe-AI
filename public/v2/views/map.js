// View 5: Full-bleed Code Map (#/p/:job/map) — R1, R2, R7, R8, R9, R13
// Fixes D1, D2, D5, D6, D7, D8 and implements S5 non-moving lens morphing.

import { el, svgEl } from '../components/_dom.js';
import { Button, Chip, Drawer, EmptyState, MiniMap, SegmentedControl } from '../components/index.js';
import { buildGraphModel, computeLayoutAsync, createSpatialIndex, resolveLabels } from '../engine/index.js';
import { selectCodeGraph, selectCycleNodeIds, selectLens } from '../store/selectors.js';

const LENSES = [
  { value: 'structure', label: 'Structure' },
  { value: 'zones', label: 'Zones' },
  { value: 'importance', label: 'Importance' },
  { value: 'trust', label: 'Trust' },
  { value: 'cycles', label: 'Cycles' },
];

function readCamera(jobId) {
  try {
    const raw = window.sessionStorage.getItem(`cs2:cam:${jobId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.x === 'number' && typeof parsed?.y === 'number' && typeof parsed?.scale === 'number') {
      return parsed;
    }
  } catch { /* ignore storage errors */ }
  return null;
}

function writeCamera(jobId, cam) {
  try {
    window.sessionStorage.setItem(`cs2:cam:${jobId}`, JSON.stringify(cam));
  } catch { /* ignore storage errors */ }
}

export async function mount(container, ctx = {}) {
  const { params = {}, query = new URLSearchParams(), store, actions, router } = ctx;
  const jobId = params.id || params.job || 'sample';
  const ac = new AbortController();
  const { signal } = ac;

  container.textContent = '';
  const root = el('div', { className: 'cs-view-stack', 'data-rep': 'R1 R2 R7 R8 R9 R13' });
  container.appendChild(root);

  if (actions?.loadJobWorkspace && !store?.getState?.().graph) {
    try {
      await actions.loadJobWorkspace(jobId, { signal });
    } catch { /* handled below if graph remains empty */ }
  }
  if (signal.aborted) return () => ac.abort();

  const state = store?.getState?.() || {};
  const codeGraph = selectCodeGraph(state);
  if (!codeGraph || !Array.isArray(codeGraph.nodes) || codeGraph.nodes.length === 0) {
    root.appendChild(EmptyState({
      title: 'No code map available',
      description: 'Submit Python code or wait for analysis to finish extracting symbols.',
      actionLabel: 'Start new analysis',
      onAction: () => router?.navigate?.('/new'),
    }));
    return () => ac.abort();
  }

  const model = buildGraphModel(codeGraph);
  const layout = await computeLayoutAsync(model, {});
  if (signal.aborted) return () => ac.abort();

  const cycleIds = selectCycleNodeIds(state);
  const hiddenModules = new Set();
  const readQuery = (k) => (typeof query?.get === 'function' ? query.get(k) : query?.[k]);
  let activeLens = readQuery('lens') || selectLens(state) || 'structure';
  let selectedId = readQuery('sel') || state.selectedSymbolId || layout.stations[0]?.id || null;
  let viewMode = 'map'; // 'map' | 'list'
  let searchTerm = '';

  const savedCam = readCamera(jobId);
  const cam = savedCam || { x: 24, y: 24, scale: 1 };
  const stationsById = new Map((layout.stations || []).map((s) => [s.id, s]));
  const spatial = createSpatialIndex(layout.stations || []);

  // Top Bar: Lens Switcher + Map/List Toggle
  const topBar = el('div', { className: 'cs-view-bar' });
  const lensControl = SegmentedControl({
    items: LENSES,
    value: activeLens,
    ariaLabel: 'Map lens',
    onChange: (val) => {
      activeLens = val;
      store?.setLens?.(val);
      renderStage();
    },
  });
  const modeToggle = SegmentedControl({
    items: [{ value: 'map', label: 'Map' }, { value: 'list', label: 'List (A11y)' }],
    value: 'map',
    ariaLabel: 'View mode',
    onChange: (val) => {
      viewMode = val;
      stage.hidden = val !== 'map';
      listPane.hidden = val !== 'list';
    },
  });
  topBar.append(lensControl, modeToggle);

  // Left Rail: Search + Module Line Toggles
  const leftRail = el('aside', { className: 'cs-map-rail', 'aria-label': 'Map filters and legend' });
  const searchInput = el('input', {
    type: 'search',
    className: 'cs-input mono',
    placeholder: 'Search symbol (/)',
    'aria-label': 'Search symbol',
  });
  searchInput.addEventListener('input', () => {
    searchTerm = searchInput.value.trim().toLowerCase();
    renderStage();
    renderList();
  }, { signal });

  const moduleList = el('div', { className: 'cs-legend', role: 'list', 'aria-label': 'Module lines' });
  const moduleEntries = Array.isArray(model.modules)
    ? model.modules
    : Array.from(model.modules?.entries?.() || []).map(([name, nodes], i) => ({ name, colorIndex: (i % 8) + 1, nodes }));
  const moduleColorMap = new Map(moduleEntries.map((m, idx) => [m.name, m.colorIndex || ((idx % 8) + 1)]));
  moduleEntries.forEach((mod, idx) => {
    const modName = mod.name;
    const lineIdx = mod.colorIndex || ((idx % 8) + 1);
    const modCount = Array.isArray(mod.nodes) ? mod.nodes.length : 0;
    const swatch = el('span', { className: 'cs-module-swatch', 'aria-hidden': 'true' });
    swatch.style.setProperty('background-color', `var(--cs-line-${lineIdx})`);
    const toggleBtn = el('button', {
      type: 'button',
      className: 'cs-module-toggle',
      'aria-pressed': 'true',
      role: 'listitem',
    }, [
      el('span', { className: 'cs-module-name-wrap' }, [
        swatch,
        el('span', { className: 'cs-module-name' }, modName),
      ]),
      Chip({ label: String(modCount) }),
    ]);
    toggleBtn.addEventListener('click', () => {
      if (hiddenModules.has(modName)) hiddenModules.delete(modName);
      else hiddenModules.add(modName);
      toggleBtn.setAttribute('aria-pressed', String(!hiddenModules.has(modName)));
      renderStage();
      renderList();
    }, { signal });
    moduleList.appendChild(toggleBtn);
  });

  const modulesWrap = el('details', { className: 'cs-mobile-modules' }, [
    el('summary', { className: 'cs-btn cs-btn-ghost' }, `Modules (${moduleEntries.length}) ▾`),
    moduleList,
  ]);
  modulesWrap.open = window.innerWidth > 768;
  leftRail.append(searchInput, modulesWrap);

  // Center Stage: Pan/Zoom + Toolbar + Minimap + SVG/Canvas
  const stage = el('div', { className: 'cs-map-stage', tabindex: '0', 'aria-label': 'Interactive code map stage' });
  const world = el('div', { className: 'cs-map-world' });
  const canvasEl = el('canvas', { hidden: true });
  const svgLayer = svgEl('svg', {
    width: layout.width || 960,
    height: layout.height || 560,
    viewBox: `0 0 ${layout.width || 960} ${layout.height || 560}`,
    role: 'img',
    'aria-label': 'Dependency metro map',
  });
  world.append(canvasEl, svgLayer);

  const zoomOutBtn = Button({ label: '-', variant: 'ghost', onClick: () => zoomBy(0.85) });
  const zoomResetBtn = Button({ label: '100%', variant: 'ghost', onClick: () => setCamera(24, 24, 1) });
  const zoomInBtn = Button({ label: '+', variant: 'ghost', onClick: () => zoomBy(1.18) });
  const fitBtn = Button({ label: 'Fit', variant: 'ghost', onClick: () => fitToStage() });
  const toolbar = el('div', { className: 'cs-map-toolbar' }, [zoomOutBtn, zoomResetBtn, zoomInBtn, fitBtn]);
  const minimapDock = el('div', { className: 'cs-map-minimap-dock' }, [MiniMap()]);
  stage.append(world, toolbar, minimapDock);

  // Accessible List View (R13)
  const listPane = el('div', { className: 'cs-map-list', hidden: true, 'aria-label': 'Accessible symbol list' });

  // Right Inspector (Desktop) + Mobile Drawer
  const inspector = el('aside', { className: 'cs-map-inspector', 'aria-label': 'Selected station details' });
  const mobileDrawer = Drawer({ title: 'Station details', open: false });

  const shell = el('div', { className: 'cs-map-shell' }, [leftRail, stage, listPane, inspector]);
  root.append(el('h1', { className: 'sr-only' }, 'Code Map'), topBar, shell, mobileDrawer);

  function setCamera(x, y, scale) {
    cam.x = x;
    cam.y = y;
    cam.scale = Math.max(0.25, Math.min(3, scale));
    world.style.setProperty('transform', `translate(${cam.x}px, ${cam.y}px) scale(${cam.scale})`);
    zoomResetBtn.textContent = `${Math.round(cam.scale * 100)}%`;
    writeCamera(jobId, cam);
  }

  function zoomBy(factor) {
    setCamera(cam.x, cam.y, cam.scale * factor);
  }

  function fitToStage() {
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !layout.width) return setCamera(24, 24, 1);
    const sx = (rect.width - 96) / layout.width;
    const sy = rect.height && layout.height ? (rect.height - 80) / layout.height : sx;
    const scale = Math.min(1.15, Math.max(0.35, Math.min(sx, sy)));
    setCamera(24, 24, scale);
  }

  function stationStyle(st) {
    const node = model.nodesById.get(st.id) || {};
    const isCycle = cycleIds.has(st.id) || model.cycleNodeIds?.has?.(st.id);
    const matchesSearch = !searchTerm || st.id.toLowerCase().includes(searchTerm) || (node.name || '').toLowerCase().includes(searchTerm);
    const modColor = moduleColorMap.get(node.module) || ((st.lane ?? 0) % 8) + 1;
    let fill = `var(--cs-line-${modColor})`;
    let r = 7;

    if (activeLens === 'importance') r = 5 + Math.round((node.rank || 0) * 28);
    else if (activeLens === 'cycles') fill = isCycle ? 'var(--cs-danger)' : 'var(--cs-text-muted)';
    else if (activeLens === 'trust') fill = node.docStatus === 'degraded' ? 'var(--cs-warn)' : 'var(--cs-ok)';
    else if (activeLens === 'zones') fill = `var(--cs-line-${((node.level ?? 0) % 8) + 1})`;

    return { fill, r, opacity: matchesSearch ? '1' : '0.22', isCycle };
  }

  function renderInspector() {
    inspector.textContent = '';
    const st = stationsById.get(selectedId);
    const node = st ? model.nodesById.get(st.id) : null;
    if (!st || !node) {
      inspector.appendChild(EmptyState({ title: 'Select a station', description: 'Click any station or press Arrow keys to inspect it.' }));
      return;
    }

    const openFnBtn = Button({
      label: 'Open function anatomy',
      variant: 'primary',
      onClick: () => router?.navigate?.(`/p/${encodeURIComponent(jobId)}/fn/${encodeURIComponent(st.id)}`),
    });

    const isCycle = cycleIds.has(st.id) || model.cycleNodeIds?.has?.(st.id);
    const outEdges = model.outEdges?.get?.(st.id) || [];
    const inEdges = model.inEdges?.get?.(st.id) || [];
    const makeEdgeChips = (edges, key) => (edges.length > 0
      ? el('div', { className: 'cs-chip-row' }, edges.slice(0, 6).map((e) => {
          const targetId = e[key];
          const targetNode = model.nodesById.get(targetId);
          return Chip({
            label: targetNode?.name || targetId,
            dashed: e.confidence === 'ambiguous',
            interactive: true,
            onClick: () => selectStation(targetId),
          });
        }))
      : el('span', { className: 'muted' }, 'None'));

    const content = el('div', { className: 'cs-fn-meta-list' }, [
      el('h3', { className: 'cs-card-title mono' }, node.name || st.id),
      el('span', { className: 'muted mono' }, `${node.module || 'module'} · Level ${node.level ?? 0}`),
      el('div', { className: 'cs-chip-row' }, [
        Chip({ label: node.docStatus === 'degraded' ? 'Fallback docs' : 'Verified', tone: node.docStatus === 'degraded' ? 'warn' : 'ok' }),
        isCycle ? Chip({ label: 'In cycle', tone: 'danger' }) : null,
      ]),
      el('div', { className: 'cs-fn-meta-list' }, [el('strong', { className: 'muted' }, `Calls (${outEdges.length})`), makeEdgeChips(outEdges, 'target')]),
      el('div', { className: 'cs-fn-meta-list' }, [el('strong', { className: 'muted' }, `Called by (${inEdges.length})`), makeEdgeChips(inEdges, 'source')]),
      openFnBtn,
    ]);
    inspector.appendChild(content);
  }

  function selectStation(id) {
    if (!stationsById.has(id)) return;
    selectedId = id;
    store?.setState?.({ selectedSymbolId: id });
    renderStage();
    renderInspector();
    renderList();
    if (window.innerWidth <= 768) {
      const body = mobileDrawer.querySelector('.cs-drawer-body');
      if (body) {
        body.textContent = '';
        body.appendChild(inspector.cloneNode(true));
        mobileDrawer.hidden = false;
      }
    }
  }

  function renderStage() {
    svgLayer.textContent = '';
    const visibleStations = (layout.stations || []).filter((s) => !hiddenModules.has(model.nodesById.get(s.id)?.module));
    const visibleIds = new Set(visibleStations.map((s) => s.id));
    const visibleTracks = (layout.tracks || []).filter((t) => visibleIds.has(t.source) && visibleIds.has(t.target));
    const useCanvas = visibleStations.length + visibleTracks.length > 400;
    canvasEl.hidden = !useCanvas;

    if (useCanvas) {
      canvasEl.width = layout.width || 960;
      canvasEl.height = layout.height || 560;
      const ctx2d = canvasEl.getContext('2d');
      ctx2d.clearRect(0, 0, canvasEl.width, canvasEl.height);
      ctx2d.strokeStyle = '#64748b';
      ctx2d.lineWidth = 2;
      for (const tr of visibleTracks) {
        const s = stationsById.get(tr.source);
        const d = stationsById.get(tr.target);
        if (!s || !d) continue;
        ctx2d.beginPath();
        ctx2d.moveTo(s.x, s.y);
        ctx2d.lineTo(d.x, d.y);
        ctx2d.stroke();
      }
    } else {
      for (const tr of visibleTracks) {
        const srcMod = model.nodesById.get(tr.source)?.module;
        const trColor = moduleColorMap.get(srcMod) || ((tr.lane ?? 0) % 8) + 1;
        const path = svgEl('path', {
          d: tr.d || `M ${stationsById.get(tr.source)?.x || 0} ${stationsById.get(tr.source)?.y || 0} L ${stationsById.get(tr.target)?.x || 0} ${stationsById.get(tr.target)?.y || 0}`,
          fill: 'none',
          stroke: tr.cycle ? 'var(--cs-danger)' : `var(--cs-line-${trColor})`,
          'stroke-width': tr.cycle ? 3 : 2.5,
          'stroke-dasharray': tr.confidence === 'ambiguous' ? '6 4' : null,
        });
        svgLayer.appendChild(path);
      }
    }

    const labels = resolveLabels(visibleStations, cam.scale);
    const labelMap = new Map(labels.map((l) => [l.id, l]));

    for (const st of visibleStations) {
      const { fill, r, opacity } = stationStyle(st);
      const isSelected = st.id === selectedId;
      const g = svgEl('g', {
        class: 'cs-station-node',
        'data-station-id': st.id,
        tabindex: isSelected ? '0' : '-1',
        role: 'button',
        'aria-label': model.nodesById.get(st.id)?.name || st.id,
        opacity,
      });

      g.appendChild(svgEl('circle', {
        cx: st.x,
        cy: st.y,
        r: isSelected ? r + 2 : r,
        fill: 'var(--cs-surface)',
        stroke: isSelected ? 'var(--cs-accent)' : fill,
        'stroke-width': isSelected ? 4 : 3,
      }));

      const lbl = labelMap.get(st.id);
      if (lbl && lbl.visible !== false) {
        const txt = svgEl('text', {
          x: lbl.x ?? (st.x + 14),
          y: lbl.y ?? (st.y - 10),
          'font-size': '11',
          fill: 'var(--cs-text)',
          class: 'mono',
        });
        txt.textContent = model.nodesById.get(st.id)?.name || st.id;
        g.appendChild(txt);
      }

      g.addEventListener('click', (e) => {
        e.stopPropagation();
        selectStation(st.id);
      }, { signal });
      svgLayer.appendChild(g);
    }
  }

  function renderList() {
    listPane.textContent = '';
    for (const st of layout.stations || []) {
      const node = model.nodesById.get(st.id) || {};
      if (hiddenModules.has(node.module)) continue;
      if (searchTerm && !st.id.toLowerCase().includes(searchTerm)) continue;
      listPane.appendChild(Button({
        label: `${node.name || st.id} (${node.module || 'module'})`,
        variant: st.id === selectedId ? 'primary' : 'secondary',
        onClick: () => selectStation(st.id),
      }));
    }
  }

  // Pointer Events 1:1 pan + wheel zoom (single AbortController — fixes D6)
  let panning = false;
  let startX = 0;
  let startY = 0;
  stage.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.cs-map-toolbar, .cs-map-minimap-dock, .cs-station-node')) return;
    panning = true;
    startX = e.clientX - cam.x;
    startY = e.clientY - cam.y;
    stage.classList.add('is-panning');
    stage.setPointerCapture?.(e.pointerId);
  }, { signal });
  stage.addEventListener('pointermove', (e) => {
    if (!panning) return;
    setCamera(e.clientX - startX, e.clientY - startY, cam.scale);
  }, { signal });
  const endPan = () => {
    if (!panning) return;
    panning = false;
    stage.classList.remove('is-panning');
  };
  stage.addEventListener('pointerup', endPan, { signal });
  stage.addEventListener('pointercancel', endPan, { signal });
  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoomBy(e.deltaY < 0 ? 1.1 : 0.9);
  }, { passive: false, signal });

  // Keyboard navigation
  stage.addEventListener('keydown', (e) => {
    if (e.key === '/') {
      e.preventDefault();
      searchInput.focus();
    } else if (e.key === 'Escape') {
      mobileDrawer.hidden = true;
    } else if (e.key === 'Enter' && selectedId) {
      router?.navigate?.(`/p/${encodeURIComponent(jobId)}/fn/${encodeURIComponent(selectedId)}`);
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      const next = model.outEdges?.get?.(selectedId)?.[0]?.target || layout.stations[0]?.id;
      if (next) selectStation(next);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = model.inEdges?.get?.(selectedId)?.[0]?.source || layout.stations[0]?.id;
      if (prev) selectStation(prev);
    } else if (e.key === 'h') {
      const hit = spatial.hitTest?.(cam.x, cam.y, 24);
      if (hit) selectStation(hit.id);
    }
  }, { signal });

  if (savedCam) setCamera(cam.x, cam.y, cam.scale);
  else fitToStage();
  renderStage();
  renderInspector();
  renderList();

  return () => {
    ac.abort();
    svgLayer.textContent = '';
    listPane.textContent = '';
    inspector.textContent = '';
    stationsById.clear();
    hiddenModules.clear();
    moduleColorMap.clear();
  };
}
