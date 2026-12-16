import { el } from './components/_dom.js';
import * as C from './components/index.js';
import { escapeHtml, renderMarkdownInto } from './safe/index.js';

const root = document.getElementById('matrix-root');
const themeBtn = document.getElementById('matrix-theme-toggle');

themeBtn?.addEventListener('click', () => {
  const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', cur === 'dark' ? 'light' : 'dark');
});

function row(title, nodes) {
  return C.Card({
    title,
    body: el('div', { className: 'cs-tabs' }, nodes),
  });
}

const mdTarget = el('div', { className: 'secondary' });
renderMarkdownInto(mdTarget, '**Verified** safe Markdown + `<img src=x onerror=alert(1)>` neutralized.');

root.append(
  row('1. Button (variants & states)', [
    C.Button({ label: 'Primary', variant: 'primary' }),
    C.Button({ label: 'Secondary', variant: 'secondary' }),
    C.Button({ label: 'Ghost', variant: 'ghost' }),
    C.Button({ label: 'Danger', variant: 'danger' }),
    C.Button({ label: 'Pressed', variant: 'secondary', pressed: true }),
    C.Button({ label: 'Disabled', variant: 'primary', disabled: true }),
    C.Button({ label: 'Loading', variant: 'primary', loading: true }),
    C.Button({ label: 'Error', variant: 'secondary', error: true }),
  ]),
  row('2. Chip / Badge', [
    C.Chip({ label: 'Neutral' }),
    C.Chip({ label: 'Verified', tone: 'ok' }),
    C.Chip({ label: 'Degraded', tone: 'warn' }),
    C.Chip({ label: 'Cycle', tone: 'danger' }),
    C.Chip({ label: 'Heuristic', dashed: true, interactive: true }),
  ]),
  row('3. Tabs & 5. SegmentedControl', [
    C.Tabs({
      items: [
        { id: 'a', label: 'Map' },
        { id: 'b', label: 'Docs' },
        { id: 'c', label: 'Disabled', disabled: true },
      ],
      activeId: 'a',
    }),
    C.SegmentedControl({
      items: [
        { value: 'structure', label: 'Structure' },
        { value: 'zones', label: 'Zones' },
        { value: 'cycles', label: 'Cycles' },
      ],
      value: 'structure',
    }),
  ]),
  row('6. GlossaryTerm & 9. Toast', [
    C.GlossaryTerm({ term: 'Fare zone', definition: 'Dependency-ordered layer where callers sit above callees.' }),
    C.Toast({ message: 'Export ready for download.', tone: 'ok' }),
    C.Toast({ message: 'AI fallback used for 1 symbol.', tone: 'warn' }),
  ]),
  row('10. Stepper & 11. PipelineStation', [
    C.Stepper({
      stages: [
        { label: 'Parse', status: 'done', count: '12/12' },
        { label: 'Graph', status: 'active', count: '9 edges' },
        { label: 'Docs', status: 'pending', count: '0/12' },
        { label: 'Verify', status: 'error', count: '1 warn' },
      ],
    }),
  ]),
  row('12. StatTile & 13. Ring', [
    C.StatTile({ label: 'Symbols', value: 12, note: '5 modules' }),
    C.Ring({ value: 75, max: 100, label: '75%' }),
  ]),
  row('14. Station, 15. Track, 16. Legend, 17. MiniMap, 18. Scrubber', [
    C.Station({ name: 'Worker.dispatch', lineIndex: 2, active: true }),
    C.Track({ lineIndex: 1 }),
    C.Track({ lineIndex: 5, ambiguous: true }),
    C.Track({ cycle: true }),
    C.Legend({ items: [{ label: '__init__.py', colorVar: 'var(--cs-line-1)' }, { label: 'worker.py', colorVar: 'var(--cs-line-2)' }] }),
    C.MiniMap(),
    C.Scrubber({ min: 0, max: 4, value: 2, label: 'Depth' }),
  ]),
  row('19. CodeBlock, 20. EmptyState, 21. ErrorPanel, 22. Skeleton & safe/', [
    C.CodeBlock({ title: 'example.py', code: 'def greet(name: str) -> str:\n    return f"hi {name}"' }),
    C.EmptyState({ title: 'No cycles found', description: 'Your dependency graph is acyclic.', actionLabel: 'Reset lens' }),
    C.ErrorPanel({ title: 'Rate limit reached', detail: 'Retry after cooldown.', requestId: 'req_123' }),
    C.Skeleton({ width: '160px', height: '20px' }),
    mdTarget,
    el('span', { className: 'mono' }, escapeHtml('<safe>')),
  ])
);

const drawer = C.Drawer({ title: 'Station Details (Closed by default)', open: false });
const dialog = C.Dialog({ title: 'Erase data (Closed by default)', message: 'Type DELETE to confirm.', open: false });
root.append(drawer, dialog);
