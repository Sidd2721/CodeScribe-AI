/**
 * CodeScribe AI v2 — Saved Library / Job History View (#/library)
 */

import { Button, Chip, EmptyState, ErrorPanel, MiniMap, Skeleton } from '../components/index.js';
import { EMPTY_STATES, LABELS, MODES } from '../copy/strings.js';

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

export async function renderLibraryView({ root, store, actions, api, router, signal }) {
  const gridHost = el('div');
  const pagerHost = el('div', { className: 'cs-row-gap' });
  const errorHost = el('div');

  let items = [];
  let nextCursor = null;

  function statusSummary(job) {
    if (!job.done) {
      return {
        chip: Chip({ label: 'Paused: open to continue', tone: 'warn' }),
        note: 'This analysis only advances while its build page is open.',
      };
    }
    if (job.status === 'done_degraded' || (job.degradedCount ?? 0) > 0) {
      return {
        chip: Chip({ label: 'Completed (fallback)', tone: 'warn' }),
        note: LABELS.degradedBody,
      };
    }
    return {
      chip: Chip({ label: 'Ready', tone: 'ok' }),
      note: 'All symbols extracted and ready to explore.',
    };
  }

  function renderCards() {
    if (!items.length) {
      gridHost.replaceChildren(
        EmptyState({
          title: EMPTY_STATES.noHistory.title,
          body: EMPTY_STATES.noHistory.body,
          action: Button({
            label: 'Try the example project',
            variant: 'primary',
            onClick: () => router.navigate('/new'),
          }),
        }),
      );
      pagerHost.replaceChildren();
      return;
    }

    gridHost.replaceChildren(
      el('div', { className: 'cs-library-grid' },
        items.map((job) => {
          const enc = encodeURIComponent(job.jobId);
          const modeLabel = job.mode === 'standard' ? MODES.smart.label : MODES.instant.label;
          const st = statusSummary(job);
          const created = job.createdAt ? new Date(job.createdAt).toLocaleString() : 'Recent';

          return el('article', { className: 'cs-library-card' }, [
            el('div', { className: 'cs-row-between' }, [
              el('span', { className: 'mono', style: 'font-size:0.8125rem;', textContent: job.sourceLabel || `job:${job.jobId.slice(0, 8)}` }),
              Chip({ label: modeLabel, tone: 'neutral' }),
            ]),
            MiniMap({ width: 240, height: 84 }),
            el('div', { className: 'cs-row-between' }, [
              st.chip,
              el('span', { className: 'cs-muted-sm', textContent: created }),
            ]),
            el('p', { className: 'cs-muted-sm', textContent: st.note }),
            el('div', { className: 'cs-row-between' }, [
              job.done
                ? Button({
                    label: 'Open',
                    variant: 'primary',
                    onClick: () => router.navigate(`/p/${enc}`),
                  })
                : Button({
                    label: 'Resume',
                    variant: 'primary',
                    onClick: () => router.navigate(`/build/${enc}`),
                  }),
              Button({
                label: 'Delete',
                variant: 'ghost',
                onClick: async () => {
                  try {
                    await actions.deleteJob(job.jobId, { signal });
                    items = items.filter((i) => i.jobId !== job.jobId);
                    renderCards();
                  } catch (err) {
                    errorHost.replaceChildren(
                      ErrorPanel({
                        title: err?.code || 'Delete failed',
                        detail: err?.detail || err?.message || 'Could not delete job.',
                      }),
                    );
                  }
                },
              }),
            ]),
          ]);
        }),
      ),
    );

    if (nextCursor) {
      pagerHost.replaceChildren(
        Button({
          label: 'Load more analyses',
          variant: 'secondary',
          onClick: () => loadPage(nextCursor, true),
        }),
      );
    } else {
      pagerHost.replaceChildren();
    }
  }

  async function loadPage(cursor = null, append = false) {
    if (!api) {
      items = store.getState().recentJobs || [];
      renderCards();
      return;
    }
    try {
      const res = await api.listJobs({ limit: 12, cursor }, { signal });
      const fetched = res?.items || [];
      items = append ? [...items, ...fetched] : fetched;
      nextCursor = res?.nextCursor || null;
      renderCards();
    } catch (err) {
      // Fall back to locally remembered recentJobs if signed out or offline
      const local = store.getState().recentJobs || [];
      if (local.length) {
        items = local;
        renderCards();
      } else if (err?.status === 401) {
        items = [];
        renderCards();
      } else {
        errorHost.replaceChildren(
          ErrorPanel({
            title: err?.code || 'Could not load library',
            detail: err?.detail || err?.message || 'Sign in or try again.',
          }),
        );
        renderCards();
      }
    }
  }

  gridHost.replaceChildren(Skeleton({ lines: 3 }));
  root.replaceChildren(
    el('div', { className: 'cs-stack' }, [
      el('div', { className: 'cs-row-between' }, [
        el('div', {}, [
          el('h1', { textContent: 'Saved Library', style: 'margin:0 0 6px 0;font-size:1.5rem;' }),
          el('p', { className: 'cs-muted', textContent: 'Reopen completed Code Maps or resume paused analyses.' }),
        ]),
        Button({ label: 'New analysis', variant: 'primary', onClick: () => router.navigate('/new') }),
      ]),
      errorHost,
      gridHost,
      pagerHost,
    ]),
  );

  await loadPage(null, false);
}
