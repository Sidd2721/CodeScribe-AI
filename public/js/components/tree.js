// Left-pane symbol tree with search, keyboard arrow navigation, and windowed rendering.

const ROW_HEIGHT = 32;
const VIEWPORT_HEIGHT = 480;
const OVERSCAN = 8;

const KIND_TAG = {
  project: 'proj',
  package: 'pkg',
  module: 'mod',
  class: 'cls',
  function: 'fn',
  method: 'mth'
};

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = v;
    else node.setAttribute(k, String(v));
  }
  if (text) node.textContent = text;
  return node;
}

function flattenTree(root, expandedSet, query, depth = 0, out = []) {
  if (!root) return out;
  const q = query.trim().toLowerCase();

  function matchesSubtree(node) {
    if (!q) return true;
    const name = (node.name || '').toLowerCase();
    const qname = (node.qualified_name || '').toLowerCase();
    if (name.includes(q) || qname.includes(q)) return true;
    return Array.isArray(node.children) && node.children.some(matchesSubtree);
  }

  function walk(node, d) {
    if (!matchesSubtree(node)) return;
    const hasChildren = Array.isArray(node.children) && node.children.length > 0;
    const isExpanded = q ? true : expandedSet.has(node.id);
    out.push({ node, depth: d, hasChildren, isExpanded });
    if (hasChildren && isExpanded) {
      for (const child of node.children) {
        walk(child, d + 1);
      }
    }
  }

  walk(root, depth);
  return out;
}

export function createTreeComponent(container, { treeData, selectedId, onSelect }) {
  container.textContent = '';

  const expandedSet = new Set();
  if (treeData?.root?.id) {
    expandedSet.add(treeData.root.id);
    for (const child of treeData.root.children || []) {
      expandedSet.add(child.id);
    }
  }

  let searchQuery = '';
  let currentSelectedId = selectedId || null;
  let focusedIndex = 0;
  let visibleRows = [];

  const wrapper = el('div', { style: 'display:flex;flex-direction:column;height:100%;' });

  // Search box
  const searchWrap = el('div', { style: 'padding:var(--sp-3);border-bottom:1px solid var(--border);' });
  const searchInput = el('input', {
    type: 'search',
    className: 'input',
    placeholder: 'Filter symbols...',
    'aria-label': 'Filter symbols',
    style: 'padding:6px var(--sp-2);font-size:13px;'
  });
  searchWrap.appendChild(searchInput);

  // Windowed scroll viewport
  const viewport = el('div', {
    'data-testid': 'tree-root',
    role: 'tree',
    tabindex: '0',
    'aria-label': 'Repository symbols',
    style: `position:relative;height:${VIEWPORT_HEIGHT}px;overflow-y:auto;outline:none;`
  });
  const spacer = el('div', { style: 'position:relative;width:100%;' });
  const listHost = el('div', { style: 'position:absolute;left:0;right:0;top:0;' });
  spacer.appendChild(listHost);
  viewport.appendChild(spacer);

  wrapper.append(searchWrap, viewport);
  container.appendChild(wrapper);

  function rebuildRows() {
    visibleRows = flattenTree(treeData?.root, expandedSet, searchQuery);
    if (currentSelectedId) {
      const idx = visibleRows.findIndex((r) => r.node.id === currentSelectedId);
      if (idx >= 0) focusedIndex = idx;
    }
    if (focusedIndex >= visibleRows.length) {
      focusedIndex = Math.max(0, visibleRows.length - 1);
    }
    renderWindow();
  }

  function renderWindow() {
    const total = visibleRows.length;
    spacer.style.height = `${total * ROW_HEIGHT}px`;

    const scrollTop = viewport.scrollTop;
    const startIdx = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
    const visibleCount = Math.ceil(VIEWPORT_HEIGHT / ROW_HEIGHT) + OVERSCAN * 2;
    const endIdx = Math.min(total, startIdx + visibleCount);

    listHost.style.transform = `translateY(${startIdx * ROW_HEIGHT}px)`;
    listHost.textContent = '';

    if (total === 0) {
      const empty = el('div', { className: 'muted', style: 'padding:var(--sp-4);font-size:13px;' }, 'No matching symbols.');
      listHost.appendChild(empty);
      return;
    }

    for (let i = startIdx; i < endIdx; i++) {
      const { node, depth, hasChildren, isExpanded } = visibleRows[i];
      const isSelected = node.id === currentSelectedId;
      const isFocused = i === focusedIndex;

      const row = el('div', {
        role: 'treeitem',
        'aria-level': String(depth + 1),
        'aria-selected': isSelected ? 'true' : 'false',
        'aria-expanded': hasChildren ? (isExpanded ? 'true' : 'false') : undefined,
        style: [
          `height:${ROW_HEIGHT}px`,
          `padding:0 var(--sp-2) 0 ${8 + depth * 14}px`,
          'display:flex',
          'align-items:center',
          'gap:var(--sp-2)',
          'cursor:pointer',
          'font-size:13px',
          'user-select:none',
          isSelected ? 'background:var(--accent-subtle);color:var(--text-1);' : '',
          !isSelected && isFocused ? 'background:var(--bg-2);' : ''
        ].filter(Boolean).join(';')
      });

      const toggle = el('span', {
        className: 'mono muted',
        style: 'width:14px;text-align:center;flex-shrink:0;font-size:11px;'
      }, hasChildren ? (isExpanded ? 'v' : '>') : '');

      const kindTag = el('span', {
        className: 'mono muted',
        style: 'font-size:11px;flex-shrink:0;width:28px;'
      }, KIND_TAG[node.kind] || node.kind || '');

      const nameSpan = el('span', {
        style: 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;'
      }, node.name || node.id);

      const statusColor =
        node.doc_status === 'ready' ? 'var(--ok)'
          : node.doc_status === 'degraded' ? 'var(--warn)'
            : node.doc_status === 'failed' ? 'var(--err)'
              : 'var(--text-3)';
      const dot = el('span', {
        title: `Doc status: ${node.doc_status || 'pending'}`,
        style: `width:6px;height:6px;border-radius:50%;background:${statusColor};flex-shrink:0;`
      });

      row.append(toggle, kindTag, nameSpan, dot);

      row.addEventListener('click', (e) => {
        e.stopPropagation();
        focusedIndex = i;
        if (hasChildren && (node.kind === 'project' || node.kind === 'package' || node.kind === 'module')) {
          if (expandedSet.has(node.id)) expandedSet.delete(node.id);
          else expandedSet.add(node.id);
          rebuildRows();
        } else {
          if (hasChildren && !expandedSet.has(node.id)) {
            expandedSet.add(node.id);
          }
          currentSelectedId = node.id;
          rebuildRows();
          if (onSelect) onSelect(node.id);
        }
      });

      listHost.appendChild(row);
    }
  }

  function ensureVisible(idx) {
    const top = idx * ROW_HEIGHT;
    const bottom = top + ROW_HEIGHT;
    if (top < viewport.scrollTop) viewport.scrollTop = top;
    else if (bottom > viewport.scrollTop + VIEWPORT_HEIGHT) viewport.scrollTop = bottom - VIEWPORT_HEIGHT;
  }

  viewport.addEventListener('scroll', renderWindow);
  searchInput.addEventListener('input', () => {
    searchQuery = searchInput.value;
    focusedIndex = 0;
    viewport.scrollTop = 0;
    rebuildRows();
  });

  viewport.addEventListener('keydown', (e) => {
    if (visibleRows.length === 0) return;
    const item = visibleRows[focusedIndex];
    if (!item) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      focusedIndex = Math.min(visibleRows.length - 1, focusedIndex + 1);
      ensureVisible(focusedIndex);
      renderWindow();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      focusedIndex = Math.max(0, focusedIndex - 1);
      ensureVisible(focusedIndex);
      renderWindow();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (item.hasChildren && !item.isExpanded) {
        expandedSet.add(item.node.id);
        rebuildRows();
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (item.hasChildren && item.isExpanded) {
        expandedSet.delete(item.node.id);
        rebuildRows();
      }
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (item.node.kind === 'project' || item.node.kind === 'package' || item.node.kind === 'module') {
        if (expandedSet.has(item.node.id)) expandedSet.delete(item.node.id);
        else expandedSet.add(item.node.id);
        rebuildRows();
      } else {
        currentSelectedId = item.node.id;
        rebuildRows();
        if (onSelect) onSelect(item.node.id);
      }
    }
  });

  rebuildRows();

  return {
    setSelected(symbolId) {
      currentSelectedId = symbolId;
      rebuildRows();
    }
  };
}
