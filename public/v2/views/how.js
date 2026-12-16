/**
 * CodeScribe AI v2 — How It Works View (#/how)
 * data-rep="R10" (7-chapter pipeline story, security model, fact-vs-claim, FAQ, glossary)
 */

import { Card, Chip } from '../components/index.js';
import { GLOSSARY, LABELS } from '../copy/strings.js';

const CHAPTERS = [
  { id: 'input', num: '1', title: 'Input', body: 'Accepts pasted Python (up to 50 KB), a public GitHub URL, or a bounded .zip archive (up to 4 MB) with strict SSRF and path-traversal checks.' },
  { id: 'safety', num: '2', title: 'Safety', body: 'Secrets and bare tokens are redacted before any optional AI step, and uploaded code is never imported, compiled, or executed.' },
  { id: 'skeleton', num: '3', title: 'Skeleton', body: 'Python\'s standard-library AST parser extracts modules, classes, functions, parameters, return types, raises, and docstrings deterministically.' },
  { id: 'map', num: '4', title: 'Map', body: 'Graph algorithms compute caller-above-callee levels (Fare Zones), PageRank centrality, entry points, and dependency cycles.' },
  { id: 'explain', num: '5', title: 'Explain', body: 'In Instant mode, no AI is called. In Smart mode, constrained LLM providers explain the extracted facts in plain English.' },
  { id: 'fact-check', num: '6', title: 'Fact-check', body: 'A deterministic verifier checks every AI claim against AST signatures and edges; unverified or failed outputs fall back to offline docs.' },
  { id: 'export', num: '7', title: 'Export', body: 'Download self-contained JSON, Markdown, HTML, or Mermaid diagrams with grounding scores and provider provenance intact.' },
];

const FAQS = [
  ['Does CodeScribe run my code?', 'No. CodeScribe reads Python source text as an abstract syntax tree (AST) and never imports or executes your files.'],
  ['What does "Possible path, not a recording of a run" mean?', 'Static analysis infers call edges from syntax and heuristics without executing your program, so dynamic branches are possible paths rather than runtime traces.'],
  ['What happens if an AI provider is unavailable?', 'The job finishes as done_degraded and replaces any unverified or timed-out symbol explanations with deterministic offline documentation.'],
];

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

export async function renderHowView({ root }) {
  const supportsScrollTimeline = typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('animation-timeline: scroll()');
  const progressLabel = el('span', { className: 'mono', textContent: 'Chapter 1 / 7: Input' });
  const progressFill = el('div', { className: 'cs-how-fill' });

  const progressBar = el('div', { className: 'cs-how-progress' }, [
    el('div', { className: 'cs-row-between' }, [
      progressLabel,
      Chip({ label: supportsScrollTimeline ? 'Scroll-linked' : 'Observer-tracked', tone: 'neutral' }),
    ]),
    el('div', { className: 'cs-how-track' }, [progressFill]),
  ]);

  const chapterCards = CHAPTERS.map((ch, idx) =>
    el('article', { className: `cs-chapter-card${idx === 0 ? ' is-active' : ''}`, 'data-chapter': String(idx) }, [
      el('div', { className: 'cs-row-between' }, [
        el('h3', { textContent: `${ch.num}. ${ch.title}`, style: 'margin:0;font-size:1rem;' }),
        Chip({ label: `Stage ${ch.num}`, tone: 'accent' }),
      ]),
      el('p', { textContent: ch.body, className: 'cs-muted', style: 'margin-top:8px;font-size:0.875rem;' }),
    ]),
  );

  let io = null;
  if (typeof IntersectionObserver !== 'undefined') {
    io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const idx = Number(entry.target.getAttribute('data-chapter') || 0);
            const ch = CHAPTERS[idx];
            if (ch) {
              progressLabel.textContent = `Chapter ${ch.num} / 7: ${ch.title}`;
              progressFill.style.width = `${Math.round(((idx + 1) / CHAPTERS.length) * 100)}%`;
              chapterCards.forEach((c, i) => c.classList.toggle('is-active', i === idx));
            }
          }
        }
      },
      { threshold: 0.35 },
    );
    chapterCards.forEach((c) => io.observe(c));
  }

  const securityCard = Card({
    title: 'Security model in plain words',
    body: el('ul', { style: 'margin:0;padding-left:20px;display:flex;flex-direction:column;gap:8px;color:var(--cs-text-secondary);' }, [
      el('li', { textContent: LABELS.neverExecuted }),
      el('li', { textContent: 'GitHub imports block private IPs, redirects to internal hosts, and non-GitHub origins.' }),
      el('li', { textContent: 'ZIP archives enforce a 4 MB ceiling and reject symlink/path-traversal entries.' }),
      el('li', { textContent: 'All rendered Markdown and SVG diagrams are sanitized in strict mode with DOMPurify.' }),
    ]),
  });

  const trustCard = Card({
    title: 'Why the AI part is trustworthy (Fact vs. Claim)',
    body: el('div', { className: 'cs-stack' }, [
      el('p', { className: 'cs-muted', textContent: 'CodeScribe separates deterministic source facts from natural-language explanations:' }),
      el('div', { className: 'cs-kv-list' }, [
        el('div', { className: 'cs-kv-item' }, [
          el('strong', { textContent: 'Extracted Facts (AST)' }),
          el('p', { className: 'cs-muted-sm', textContent: 'Exact symbol names, parameters, type hints, return types, raises, and call edges.' }),
        ]),
        el('div', { className: 'cs-kv-item' }, [
          el('strong', { textContent: 'Verified Claims (AI)' }),
          el('p', { className: 'cs-muted-sm', textContent: 'Plain-English summaries checked against extracted facts; mismatches are discarded.' }),
        ]),
      ]),
    ]),
  });

  const faqCard = Card({
    title: 'Frequently Asked Questions',
    body: el('div', { className: 'cs-stack' },
      FAQS.map(([q, a]) =>
        el('div', {}, [
          el('strong', { textContent: q }),
          el('p', { className: 'cs-muted-sm', textContent: a, style: 'margin-top:4px;' }),
        ]),
      ),
    ),
  });

  const glossaryCard = Card({
    title: 'Code Map Glossary',
    body: el('div', { className: 'cs-glossary-list' },
      Object.values(GLOSSARY).map((g) =>
        el('div', { className: 'cs-glossary-item' }, [
          el('strong', { textContent: g.term }),
          el('p', { className: 'cs-muted-sm', textContent: g.definition, style: 'margin-top:4px;' }),
        ]),
      ),
    ),
  });

  const wrapper = el('div', { className: 'cs-stack', 'data-rep': 'R10' }, [
    el('div', {}, [
      el('h1', { textContent: 'How CodeScribe AI Works', style: 'margin:0 0 6px 0;font-size:1.5rem;' }),
      el('p', { className: 'cs-muted', textContent: 'Seven deterministic and verified stages from Python source to interactive Code Map.' }),
    ]),
    progressBar,
    el('section', { className: 'cs-chapter-grid' }, chapterCards),
    el('div', { className: 'cs-grid-2' }, [securityCard, trustCard]),
    faqCard,
    glossaryCard,
  ]);

  root.replaceChildren(wrapper);
  return () => {
    if (io) io.disconnect();
  };
}
