/**
 * CodeScribe AI v2 — Not Found & Error Pattern View (#/*)
 */

import { Button, Card, EmptyState, ErrorPanel } from '../components/index.js';
import { ERRORS } from '../copy/strings.js';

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

export async function renderNotFoundView({ root, route, router }) {
  const sampleError = ERRORS.NOT_FOUND;

  root.replaceChildren(
    el('div', { className: 'cs-stack' }, [
      EmptyState({
        title: '404 — Page not found',
        body: `No CodeScribe view matches "${route.path}".`,
        action: el('div', { className: 'cs-row-gap' }, [
          Button({ label: 'Go Home', variant: 'primary', onClick: () => router.navigate('/') }),
          Button({ label: 'Analyze Python code', variant: 'secondary', onClick: () => router.navigate('/new') }),
        ]),
      }),
      ErrorPanel({
        title: sampleError.title,
        detail: `${sampleError.detail} Next step: ${sampleError.action}`,
        code: 'NOT_FOUND',
        requestId: 'route-404',
      }),
      Card({
        title: 'How CodeScribe reports errors (problem+json)',
        body: el('p', {
          className: 'cs-muted-sm',
          textContent: 'Every API error includes a stable error code, plain-English explanation, file:line (for syntax errors), request ID, retry timer (for rate limits), and a concrete next step.',
        }),
      }),
    ]),
  );
}
