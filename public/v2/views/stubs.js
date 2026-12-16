/**
 * CodeScribe AI v2 — Route Stubs for P4/P5-P6 Views
 * Ensures all 14 hash routes mount cleanly without error.
 */

import { Button, Card, EmptyState } from '../components/index.js';
import { EMPTY_STATES } from '../copy/strings.js';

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

function mountStub(root, title, bodyText, action = null) {
  root.replaceChildren(
    Card({
      title,
      body: el('p', { textContent: bodyText, style: 'margin:0;color:var(--cs-text-secondary);' }),
      actions: action,
    }),
  );
}

export function renderMapStub({ root, route, router }) {
  mountStub(
    root,
    'Interactive Code Map',
    `Map stage for job ${route.params.job} (Phase 4 Core View).`,
    Button({ label: 'Back to overview', variant: 'secondary', onClick: () => router.navigate(`/p/${encodeURIComponent(route.params.job)}`) }),
  );
}

export function renderJourneyStub({ root, route, router }) {
  mountStub(
    root,
    'Guided Journey',
    `Step-by-step possible path for job ${route.params.job} (Phase 4 Core View).`,
    Button({ label: 'Back to overview', variant: 'secondary', onClick: () => router.navigate(`/p/${encodeURIComponent(route.params.job)}`) }),
  );
}

export function renderFunctionStub({ root, route, router }) {
  mountStub(
    root,
    `Function: ${route.params.id}`,
    `Function anatomy & grounding for ${route.params.id} (Phase 4 Core View).`,
    Button({ label: 'Back to overview', variant: 'secondary', onClick: () => router.navigate(`/p/${encodeURIComponent(route.params.job)}`) }),
  );
}

export function renderHealthView({ root, route }) {
  mountStub(root, 'Repository Health', `Cycles, hotspots, and coverage for job ${route.params.job} (Phase 5).`);
}

export function renderExportView({ root, route }) {
  mountStub(root, 'Export Bundle', `Markdown, JSON, and HTML exports for job ${route.params.job} (Phase 5).`);
}

export function renderHowView({ root }) {
  mountStub(root, 'How CodeScribe AI Works', 'Fact-first static AST extraction, NetworkX graph ranking, and verified AI explanations.');
}

export function renderLibraryView({ root, router }) {
  root.replaceChildren(
    EmptyState({
      title: EMPTY_STATES.noHistory.title,
      body: EMPTY_STATES.noHistory.body,
      action: Button({ label: 'Analyze code', variant: 'primary', onClick: () => router.navigate('/new') }),
    }),
  );
}

export function renderStatusView({ root }) {
  mountStub(root, 'System Health & Status', 'API, database, and AI provider status telemetry (Phase 6).');
}

export function renderAccountView({ root }) {
  mountStub(root, 'Account & Privacy', 'Sign in, quota usage, Export My Data, and Erase My Data controls (Phase 6).');
}

export function renderNotFoundView({ root, router }) {
  root.replaceChildren(
    EmptyState({
      title: 'Page not found',
      body: 'The requested CodeScribe route does not exist.',
      action: Button({ label: 'Go Home', variant: 'primary', onClick: () => router.navigate('/') }),
    }),
  );
}
