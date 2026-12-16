/**
 * CodeScribe AI v2 — App Shell, Line Strip, Command Palette, Glossary & Route Dispatcher
 */

import { Button, Chip, Drawer, Dialog } from '../components/index.js';
import { GLOSSARY, MODES } from '../copy/strings.js';
import { isReducedMotion, setReduceMotion } from '../fx/motion.js';
import { transitionView } from '../fx/transitions.js';
import { readStored, writeStored } from '../store/index.js';

import { renderHomeView } from './home.js';
import { renderNewView } from './new.js';
import { renderBuildingView } from './building.js';
import { renderOverviewView } from './overview.js';
import { mount as mountMapView } from './map.js';
import { mount as mountJourneyView } from './journey.js';
import { mount as mountFunctionView } from './function.js';
import { mount as mountHealthView } from './health.js';
import { mount as mountExportView } from './export.js';
import { renderHowView } from './how.js';
import { renderLibraryView } from './library.js';
import { renderStatusView } from './status.js';
import { renderAccountView } from './account.js';
import { renderNotFoundView } from './notfound.js';

const adaptMount = (fn) => (ctx) => fn(ctx.root, { ...ctx, params: ctx.route?.params || {}, query: ctx.route?.query || {} });

const VIEW_MAP = {
  home: renderHomeView,
  new: renderNewView,
  building: renderBuildingView,
  overview: renderOverviewView,
  map: adaptMount(mountMapView),
  journey: adaptMount(mountJourneyView),
  function: adaptMount(mountFunctionView),
  health: adaptMount(mountHealthView),
  export: adaptMount(mountExportView),
  how: renderHowView,
  library: renderLibraryView,
  status: renderStatusView,
  account: renderAccountView,
  notfound: renderNotFoundView,
};

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = v;
    else if (k === 'textContent') node.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else {
      node.setAttribute(k, String(v));
    }
  }
  for (const c of Array.isArray(children) ? children : [children]) {
    if (c === null || c === undefined) continue;
    node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return node;
}

export function mountShell({ headerEl, mainEl, store, actions, api = null, onThemeChange }) {
  let router = null;
  let currentCleanup = null;
  let currentAbort = null;
  let currentRoute = { name: 'home', params: {}, query: {}, path: '/' };

  const levelSelect = el('select', {
    className: 'cs-select-inline',
    'aria-label': 'Reading level',
  }, [
    el('option', { value: 'beginner', textContent: 'Level: Beginner' }),
    el('option', { value: 'builder', textContent: 'Level: Builder' }),
    el('option', { value: 'expert', textContent: 'Level: Expert' }),
  ]);
  levelSelect.value = readStored('cs2:level', 'beginner');
  levelSelect.addEventListener('change', () => {
    writeStored('cs2:level', levelSelect.value);
    if (router) router.updateQuery({ lvl: levelSelect.value });
  });

  const themeSelect = el('select', {
    className: 'cs-select-inline',
    'aria-label': 'Color theme',
    'data-testid': 'theme-toggle',
  }, [
    el('option', { value: 'system', textContent: 'Theme: System' }),
    el('option', { value: 'light', textContent: 'Theme: Light' }),
    el('option', { value: 'dark', textContent: 'Theme: Dark' }),
  ]);
  themeSelect.value = store.getState().theme || document.documentElement.dataset.theme || 'light';
  themeSelect.addEventListener('change', () => {
    if (onThemeChange) onThemeChange(themeSelect.value);
  });

  const reduceMotionBtn = Button({
    label: isReducedMotion() ? 'Motion: Off' : 'Motion: On',
    variant: 'ghost',
    pressed: isReducedMotion(),
    onClick: () => {
      const next = !isReducedMotion();
      setReduceMotion(next);
      writeStored('cs2:reduce_motion', next);
      reduceMotionBtn.textContent = next ? 'Motion: Off' : 'Motion: On';
      reduceMotionBtn.setAttribute('aria-pressed', String(next));
    },
  });

  const glossaryBtn = Button({
    label: 'Glossary',
    variant: 'ghost',
    onClick: () => openGlossaryDrawer(),
  });

  const cmdBtn = Button({
    label: 'Search (Ctrl+K)',
    variant: 'secondary',
    onClick: () => openCommandPalette(),
  });

  const accountChipHost = el('span');
  const provenanceHost = el('span');
  const navHost = el('nav', { className: 'cs-nav', 'aria-label': 'Primary navigation' });
  const lineStripHost = el('div');

  const utilityGroup = el('div', { className: 'cs-shell-utility' }, [
    levelSelect,
    themeSelect,
    reduceMotionBtn,
    glossaryBtn,
  ]);

  const controlsToggleBtn = el('button', {
    type: 'button',
    className: 'cs-btn cs-btn-ghost cs-controls-toggle',
    'aria-expanded': 'false',
    textContent: 'Controls ▾',
    onClick: () => {
      const open = utilityGroup.classList.toggle('is-open');
      controlsToggleBtn.setAttribute('aria-expanded', String(open));
      controlsToggleBtn.textContent = open ? 'Controls ▴' : 'Controls ▾';
    },
  });

  const topbar = el('header', { className: 'cs-shell-bar' }, [
    el('div', { className: 'cs-shell-inner' }, [
      el('div', { className: 'cs-nav' }, [
        el('a', { href: '#/', className: 'cs-brand' }, [
          el('span', { className: 'cs-brand-mark', textContent: 'CS' }),
          el('span', { textContent: 'CodeScribe AI' }),
        ]),
        navHost,
      ]),
      el('div', { className: 'cs-shell-controls' }, [
        provenanceHost,
        controlsToggleBtn,
        utilityGroup,
        cmdBtn,
        accountChipHost,
      ]),
    ]),
  ]);

  headerEl.replaceChildren(topbar, lineStripHost);

  function renderNavAndLineStrip(route) {
    const topLinks = [
      { label: 'Analyze', href: '#/new', active: route.name === 'home' || route.name === 'new' },
      { label: 'Library', href: '#/library', active: route.name === 'library' },
      { label: 'How it works', href: '#/how', active: route.name === 'how' },
      { label: 'Status', href: '#/status', active: route.name === 'status' },
    ];

    navHost.replaceChildren(
      ...topLinks.map((item) =>
        el('a', {
          href: item.href,
          className: 'cs-nav-link',
          'aria-current': item.active ? 'page' : null,
          textContent: item.label,
        }),
      ),
    );

    const state = store.getState();
    const activeTheme = state.theme || document.documentElement.dataset.theme || 'light';
    if (themeSelect.value !== activeTheme && ['system', 'light', 'dark'].includes(activeTheme)) {
      themeSelect.value = activeTheme;
    }
    const userLabel = state.user?.signedIn
      ? (state.user.email || (state.config?.authMode === 'dev' ? 'Local user' : 'Signed in'))
      : 'Sign in';
    accountChipHost.replaceChildren(
      el('a', {
        href: '#/account',
        className: 'cs-nav-link',
        'data-testid': state.user?.signedIn ? 'user-menu' : 'signin-button',
        textContent: userLabel,
      }),
    );

    if (state.activeJob) {
      const modeInfo = state.activeJob.mode === 'standard' ? MODES.smart : MODES.instant;
      provenanceHost.replaceChildren(
        Chip({ label: `${modeInfo.label} · ${state.activeJob.status || 'ready'}`, tone: 'neutral' }),
      );
    } else {
      provenanceHost.replaceChildren();
    }

    const jobId = route.params?.job;
    const isProjectRoute = jobId && ['overview', 'map', 'journey', 'function', 'health', 'export'].includes(route.name);
    if (isProjectRoute) {
      const enc = encodeURIComponent(jobId);
      const subLinks = [
        { label: 'Overview', href: `#/p/${enc}`, active: route.name === 'overview' },
        { label: 'Map', href: `#/p/${enc}/map`, active: route.name === 'map' },
        { label: 'Journey', href: `#/p/${enc}/journey`, active: route.name === 'journey' },
        { label: 'Health', href: `#/p/${enc}/health`, active: route.name === 'health' },
        { label: 'Export', href: `#/p/${enc}/export`, active: route.name === 'export' },
      ];
      lineStripHost.replaceChildren(
        el('div', { className: 'cs-line-strip' }, [
          el('div', { className: 'cs-line-strip-inner' }, [
            el('nav', { className: 'cs-line-tabs', 'aria-label': 'Project views' },
              subLinks.map((s) =>
                el('a', {
                  href: s.href,
                  className: 'cs-line-tab',
                  'aria-current': s.active ? 'page' : null,
                  textContent: s.label,
                }),
              ),
            ),
            el('span', { className: 'mono', style: 'font-size:0.75rem;color:var(--cs-text-muted);', textContent: `job:${jobId.slice(0, 8)}` }),
          ]),
        ]),
      );
    } else {
      lineStripHost.replaceChildren();
    }
  }

  function openGlossaryDrawer() {
    const body = el('div', { className: 'cs-glossary-list' },
      Object.values(GLOSSARY).map((g) =>
        el('div', { className: 'cs-glossary-item' }, [
          el('strong', { textContent: g.term }),
          el('p', { textContent: g.definition, style: 'margin:4px 0 0 0;color:var(--cs-text-secondary);font-size:0.875rem;' }),
        ]),
      ),
    );
    const drawer = Drawer({
      title: 'Code Map Glossary',
      open: true,
      content: body,
      onClose: () => drawer.remove(),
    });
    document.body.appendChild(drawer);
  }

  function openCommandPalette() {
    const input = el('input', {
      type: 'search',
      placeholder: 'Jump to route, glossary, or action...',
      style: 'width:100%;min-height:44px;padding:8px 12px;border:1px solid var(--cs-border-strong);border-radius:8px;background:var(--cs-surface);color:var(--cs-text);',
    });
    const list = el('div', { className: 'cs-palette-list' });
    const items = [
      { label: 'Home (Example Map)', hint: '#/', run: () => router?.navigate('/') },
      { label: 'Analyze New Python Code', hint: '#/new', run: () => router?.navigate('/new') },
      { label: 'Saved Library', hint: '#/library', run: () => router?.navigate('/library') },
      { label: 'How CodeScribe Works', hint: '#/how', run: () => router?.navigate('/how') },
      { label: 'System Status', hint: '#/status', run: () => router?.navigate('/status') },
      { label: 'Open Glossary', hint: '9 terms', run: () => openGlossaryDrawer() },
      { label: 'Toggle Reduce Motion', hint: isReducedMotion() ? 'Off' : 'On', run: () => reduceMotionBtn.click() },
    ];

    const dlg = Dialog({
      title: 'Command Palette',
      body: el('div', {}, [input, list]),
      open: true,
      onClose: () => dlg.remove(),
    });

    function renderItems(q = '') {
      const needle = q.trim().toLowerCase();
      const matched = items.filter((i) => !needle || i.label.toLowerCase().includes(needle));
      list.replaceChildren(
        ...matched.map((item) =>
          el('button', {
            type: 'button',
            className: 'cs-palette-item',
            onClick: () => {
              dlg.remove();
              item.run();
            },
          }, [
            el('span', { textContent: item.label }),
            el('span', { className: 'cs-kbd', textContent: item.hint }),
          ]),
        ),
      );
    }

    input.addEventListener('input', () => renderItems(input.value));
    renderItems();
    document.body.appendChild(dlg);
    setTimeout(() => input.focus(), 0);
  }

  function openShortcutsDialog() {
    const rows = [
      ['Ctrl/Cmd + K', 'Open command palette'],
      ['?', 'Show keyboard shortcuts'],
      ['/', 'Focus search / filter (on Map)'],
      ['Arrow keys', 'Move between connected stations'],
      ['Enter', 'Open selected station'],
      ['Esc', 'Close drawer or dialog'],
    ];
    const body = el('div', { className: 'cs-palette-list' },
      rows.map(([k, desc]) =>
        el('div', { className: 'cs-palette-item' }, [
          el('span', { textContent: desc }),
          el('span', { className: 'cs-kbd', textContent: k }),
        ]),
      ),
    );
    const dlg = Dialog({
      title: 'Keyboard Shortcuts',
      body,
      open: true,
      onClose: () => dlg.remove(),
    });
    document.body.appendChild(dlg);
  }

  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openCommandPalette();
    } else if (e.key === '?' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
      e.preventDefault();
      openShortcutsDialog();
    }
  });

  store.subscribe(() => renderNavAndLineStrip(currentRoute));

  async function renderRoute(route) {
    currentRoute = route;
    if (route.query?.lvl && ['beginner', 'builder', 'expert'].includes(route.query.lvl)) {
      levelSelect.value = route.query.lvl;
      writeStored('cs2:level', route.query.lvl);
    }

    if (currentCleanup) {
      try { currentCleanup(); } catch {}
      currentCleanup = null;
    }
    if (currentAbort) {
      currentAbort.abort();
    }
    currentAbort = new AbortController();

    mainEl.dataset.page = route.name;
    renderNavAndLineStrip(route);

    const viewFn = VIEW_MAP[route.name] || renderNotFoundView;
    await transitionView(mainEl, async () => {
      mainEl.replaceChildren();
      const container = el('div', { className: 'cs-view-container' });
      mainEl.appendChild(container);
      const cleanup = await viewFn({
        root: container,
        route,
        store,
        actions,
        api,
        client: api,
        router,
        signal: currentAbort.signal,
        openGlossary: openGlossaryDrawer,
      });
      if (typeof cleanup === 'function') {
        currentCleanup = cleanup;
      }
    });
  }

  return {
    renderRoute,
    setRouter: (r) => { router = r; },
  };
}
