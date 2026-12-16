// Right-pane Mermaid diagram viewer with type switch, depth control, pan/zoom, copy, download SVG, and click-to-open.

let mermaidInitialized = false;

function ensureMermaidInit() {
  if (mermaidInitialized || !window.mermaid) return;
  const theme = document.documentElement.getAttribute('data-theme') === 'light' ? 'default' : 'dark';
  window.mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme
  });
  mermaidInitialized = true;
}

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = v;
    else if (k === 'hidden') node.hidden = Boolean(v);
    else node.setAttribute(k, String(v));
  }
  if (text) node.textContent = text;
  return node;
}

export function createDiagramComponent(container, { jobId, api, onSelectSymbol }) {
  container.textContent = '';

  let activeType = 'architecture';
  let depth = 2;
  let scale = 1;
  let panX = 0;
  let panY = 0;
  let lastDiagram = null;
  let dragging = false;
  let dragStartX = 0;
  let dragStartY = 0;

  const wrapper = el('div', { style: 'display:flex;flex-direction:column;gap:var(--sp-3);' });

  // Controls bar
  const controls = el('div', { style: 'display:flex;flex-wrap:wrap;gap:var(--sp-2);align-items:center;justify-content:space-between;' });
  const typeSelect = el('select', { className: 'select', 'aria-label': 'Diagram type', style: 'width:auto;' });
  for (const [val, label] of [['architecture', 'Architecture'], ['callflow', 'Call flow'], ['class', 'Class diagram']]) {
    typeSelect.appendChild(el('option', { value: val }, label));
  }

  const depthWrap = el('label', { style: 'display:inline-flex;align-items:center;gap:var(--sp-1);font-size:12px;color:var(--text-2);' });
  depthWrap.appendChild(document.createTextNode('Depth'));
  const depthInput = el('input', {
    type: 'number',
    min: '1',
    max: '5',
    value: '2',
    className: 'input mono',
    style: 'width:56px;padding:4px 6px;font-size:12px;'
  });
  depthWrap.appendChild(depthInput);

  const actions = el('div', { style: 'display:flex;gap:var(--sp-1);align-items:center;' });
  const zoomOutBtn = el('button', { type: 'button', className: 'btn btn-ghost btn-sm', title: 'Zoom out' }, '-');
  const zoomResetBtn = el('button', { type: 'button', className: 'btn btn-ghost btn-sm', title: 'Reset zoom' }, '100%');
  const zoomInBtn = el('button', { type: 'button', className: 'btn btn-ghost btn-sm', title: 'Zoom in' }, '+');
  const copyBtn = el('button', { type: 'button', className: 'btn btn-ghost btn-sm' }, 'Copy source');
  const dlBtn = el('button', { type: 'button', className: 'btn btn-ghost btn-sm' }, 'SVG');
  actions.append(zoomOutBtn, zoomResetBtn, zoomInBtn, copyBtn, dlBtn);

  controls.append(typeSelect, depthWrap, actions);

  const truncatedNotice = el('div', { className: 'banner banner-info', hidden: true });
  const truncBody = el('div', { className: 'banner-body' });
  const truncText = el('div', { className: 'banner-text' });
  truncBody.appendChild(truncText);
  truncatedNotice.appendChild(truncBody);

  const viewport = el('div', {
    style: 'position:relative;height:380px;border:1px solid var(--border);border-radius:var(--r-md);background:var(--bg-0);overflow:hidden;cursor:grab;'
  });
  const canvas = el('div', {
    'data-testid': 'diagram-canvas',
    style: 'transform-origin:0 0;padding:var(--sp-4);min-height:100%;'
  });
  viewport.appendChild(canvas);

  const fallbackPre = el('pre', { hidden: true, style: 'max-height:240px;overflow:auto;' });

  wrapper.append(controls, truncatedNotice, viewport, fallbackPre);
  container.appendChild(wrapper);

  function applyTransform() {
    canvas.style.transform = `translate(${panX}px, ${panY}px) scale(${scale})`;
    zoomResetBtn.textContent = `${Math.round(scale * 100)}%`;
  }

  function wireNodeClicks(nodeMap) {
    if (!nodeMap || !onSelectSymbol) return;
    const svg = canvas.querySelector('svg');
    if (!svg) return;
    for (const [nodeKey, symbolId] of Object.entries(nodeMap)) {
      const candidates = svg.querySelectorAll(`[id*="${CSS.escape(nodeKey)}"]`);
      candidates.forEach((nodeEl) => {
        nodeEl.style.cursor = 'pointer';
        nodeEl.addEventListener('click', (e) => {
          e.stopPropagation();
          onSelectSymbol(symbolId);
        });
      });
    }
  }

  async function loadAndRender() {
    canvas.textContent = '';
    fallbackPre.hidden = true;
    truncatedNotice.hidden = true;
    canvas.appendChild(el('div', { className: 'muted', style: 'font-size:13px;' }, 'Rendering diagram...'));

    try {
      const data = await api.getDiagram(jobId, { type: activeType, depth });
      lastDiagram = data;

      if (data.truncated) {
        truncText.textContent = `Diagram pruned by PageRank (${data.hidden_nodes || 0} nodes hidden).`;
        truncatedNotice.hidden = false;
      }

      if (!data.mermaid) {
        canvas.textContent = '';
        canvas.appendChild(el('div', { className: 'muted' }, 'No diagram data available.'));
        return;
      }

      if (window.mermaid && typeof window.mermaid.render === 'function') {
        ensureMermaidInit();
        const renderId = `mmd_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const { svg } = await window.mermaid.render(renderId, data.mermaid);
        canvas.innerHTML = window.DOMPurify
          ? window.DOMPurify.sanitize(svg, { USE_PROFILES: { svg: true, svgFilters: true }, ADD_TAGS: ['foreignObject'] })
          : svg;
        wireNodeClicks(data.node_map);
      } else {
        throw new Error('Mermaid library not loaded');
      }
    } catch {
      canvas.textContent = '';
      canvas.appendChild(el('div', { className: 'muted', style: 'font-size:13px;' },
        'Unable to render Mermaid SVG. Showing raw Mermaid source below.'));
      if (lastDiagram?.mermaid) {
        fallbackPre.textContent = lastDiagram.mermaid;
        fallbackPre.hidden = false;
      }
    }
  }

  typeSelect.addEventListener('change', () => {
    activeType = typeSelect.value;
    scale = 1; panX = 0; panY = 0; applyTransform();
    loadAndRender();
  });
  depthInput.addEventListener('change', () => {
    depth = Math.max(1, Math.min(5, Number(depthInput.value) || 2));
    loadAndRender();
  });

  zoomInBtn.addEventListener('click', () => { scale = Math.min(2.5, +(scale + 0.15).toFixed(2)); applyTransform(); });
  zoomOutBtn.addEventListener('click', () => { scale = Math.max(0.4, +(scale - 0.15).toFixed(2)); applyTransform(); });
  zoomResetBtn.addEventListener('click', () => { scale = 1; panX = 0; panY = 0; applyTransform(); });

  viewport.addEventListener('mousedown', (e) => {
    dragging = true;
    dragStartX = e.clientX - panX;
    dragStartY = e.clientY - panY;
    viewport.style.cursor = 'grabbing';
  });
  window.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    panX = e.clientX - dragStartX;
    panY = e.clientY - dragStartY;
    applyTransform();
  });
  window.addEventListener('mouseup', () => {
    if (!dragging) return;
    dragging = false;
    viewport.style.cursor = 'grab';
  });

  copyBtn.addEventListener('click', async () => {
    if (!lastDiagram?.mermaid) return;
    try {
      await navigator.clipboard.writeText(lastDiagram.mermaid);
      copyBtn.textContent = 'Copied';
      setTimeout(() => { copyBtn.textContent = 'Copy source'; }, 1500);
    } catch {
      copyBtn.textContent = 'Failed';
    }
  });

  dlBtn.addEventListener('click', () => {
    const svgEl = canvas.querySelector('svg');
    if (!svgEl) return;
    const serialized = new XMLSerializer().serializeToString(svgEl);
    const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `codescribe-${activeType}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  });

  loadAndRender();
}
