/**
 * CodeScribe AI v2 — New Analysis View (#/new)
 */

import { Button, Card, Chip, ErrorPanel, SegmentedControl, Stepper } from '../components/index.js';
import { HOME, LABELS, MODES } from '../copy/strings.js';

const SAMPLE_PYTHON = `def parse_port(raw: str, default: int = 8000) -> int:
    """Parse a TCP port string safely."""
    if not raw:
        return default
    port = int(raw.strip())
    if port < 1 or port > 65535:
        raise ValueError("port out of range")
    return port


def build_config(env: dict[str, str]) -> dict[str, int]:
    """Assemble runtime server settings."""
    return {
        "port": parse_port(env.get("PORT", "")),
        "workers": int(env.get("WORKERS", "2")),
    }
`;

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

export async function renderNewView({ root, store, actions, router, signal }) {
  let sourceTab = 'paste';
  let mode = 'quick';
  let includeTests = true;
  let errorState = null;
  let submitting = false;

  const state = store.getState();
  const signedIn = Boolean(state.user?.signedIn);

  const stepper = Stepper({
    steps: ['1. Source', '2. Explanation style', '3. Options', '4. Start'],
    current: 0,
  });

  const codeTextarea = el('textarea', {
    id: 'v2-code-input',
    'data-testid': 'analyze-input-code',
    placeholder: 'Paste Python code here...',
    rows: '10',
    style: 'width:100%;font-family:var(--cs-font-mono);font-size:0.875rem;padding:12px;border:1px solid var(--cs-border-strong);border-radius:8px;background:var(--cs-surface);color:var(--cs-text);',
  });

  const urlInput = el('input', {
    type: 'url',
    id: 'v2-github-url',
    'data-testid': 'analyze-input-url',
    placeholder: 'https://github.com/owner/repo',
    style: 'width:100%;min-height:44px;padding:8px 12px;border:1px solid var(--cs-border-strong);border-radius:8px;background:var(--cs-surface);color:var(--cs-text);',
  });

  const refInput = el('input', {
    type: 'text',
    id: 'v2-github-ref',
    placeholder: 'main (optional branch or tag)',
    style: 'width:100%;min-height:44px;padding:8px 12px;border:1px solid var(--cs-border-strong);border-radius:8px;background:var(--cs-surface);color:var(--cs-text);margin-top:8px;',
  });

  const zipInput = el('input', {
    type: 'file',
    id: 'v2-zip-file',
    'data-testid': 'analyze-input-file',
    accept: '.zip',
  });

  const limitMeter = el('div', { className: 'mono', style: 'font-size:0.75rem;color:var(--cs-text-muted);margin-top:6px;' });
  function updateLimitMeter() {
    if (sourceTab === 'paste') {
      const bytes = new Blob([codeTextarea.value]).size;
      limitMeter.textContent = `Paste size: ${(bytes / 1024).toFixed(1)} KB / 50.0 KB max`;
    } else if (sourceTab === 'zip') {
      const f = zipInput.files?.[0];
      limitMeter.textContent = f ? `Selected: ${f.name} (${(f.size / (1024 * 1024)).toFixed(2)} MB / 4.00 MB max)` : 'Archive limit: 4.00 MB max .zip';
    } else {
      limitMeter.textContent = 'Public GitHub repository URL required';
    }
  }
  codeTextarea.addEventListener('input', updateLimitMeter);
  zipInput.addEventListener('change', updateLimitMeter);

  const sourceBody = el('div');
  const errorHost = el('div');
  const modeNote = el('p', { style: 'margin:8px 0 0 0;font-size:0.875rem;color:var(--cs-text-secondary);' });

  function renderSourceBody() {
    if (sourceTab === 'paste') {
      sourceBody.replaceChildren(
        el('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;' }, [
          el('label', { for: 'v2-code-input', textContent: 'Python source code' }),
          Button({
            label: LABELS.loadSample,
            variant: 'ghost',
            onClick: () => {
              codeTextarea.value = SAMPLE_PYTHON;
              updateLimitMeter();
            },
          }),
        ]),
        codeTextarea,
        limitMeter,
      );
    } else if (sourceTab === 'github') {
      sourceBody.replaceChildren(
        !signedIn ? Chip({ label: 'Sign in required to import GitHub repositories', tone: 'warn' }) : null,
        el('label', { for: 'v2-github-url', textContent: 'Public GitHub URL', style: 'display:block;margin-top:8px;margin-bottom:4px;' }),
        urlInput,
        refInput,
        limitMeter,
      );
    } else {
      sourceBody.replaceChildren(
        !signedIn ? Chip({ label: 'Sign in required to upload .zip archives', tone: 'warn' }) : null,
        el('label', { for: 'v2-zip-file', textContent: 'Repository .zip archive', style: 'display:block;margin-top:8px;margin-bottom:4px;' }),
        zipInput,
        limitMeter,
      );
    }
    updateLimitMeter();
  }

  const sourceTabs = SegmentedControl({
    options: [
      { value: 'paste', label: 'Paste Python', testId: 'analyze-tab-paste' },
      { value: 'github', label: 'GitHub URL', testId: 'analyze-tab-github' },
      { value: 'zip', label: 'Upload .zip', testId: 'analyze-tab-zip' },
    ],
    value: sourceTab,
    onChange: (val) => {
      sourceTab = val;
      renderSourceBody();
    },
  });

  const instantCard = Card({
    title: `${MODES.instant.label} — ${MODES.instant.badge}`,
    body: el('div', {}, [
      el('p', { textContent: MODES.instant.summary, style: 'margin:0 0 8px 0;font-size:0.875rem;' }),
      el('p', { textContent: MODES.instant.truthNote, style: 'margin:0;font-size:0.8125rem;color:var(--cs-text-muted);' }),
    ]),
    actions: Button({
      label: 'Use Instant',
      variant: 'secondary',
      pressed: true,
      testId: 'analyze-mode-quick',
      onClick: () => selectMode('quick'),
    }),
  });

  const smartCard = Card({
    title: `${MODES.smart.label} — ${MODES.smart.badge}`,
    body: el('div', {}, [
      el('p', { textContent: MODES.smart.summary, style: 'margin:0 0 8px 0;font-size:0.875rem;' }),
      el('p', { textContent: MODES.smart.truthNote, style: 'margin:0;font-size:0.8125rem;color:var(--cs-text-muted);' }),
    ]),
    actions: Button({
      label: signedIn ? 'Use Smart' : 'Use Smart (Sign in)',
      variant: 'secondary',
      pressed: false,
      testId: 'analyze-mode-standard',
      onClick: () => selectMode('standard'),
    }),
  });

  function selectMode(nextMode) {
    mode = nextMode;
    modeNote.textContent = mode === 'quick' ? MODES.instant.truthNote : MODES.smart.truthNote;
  }
  selectMode('quick');

  const testCheck = el('input', { type: 'checkbox', id: 'v2-include-tests', checked: 'checked' });
  testCheck.addEventListener('change', () => { includeTests = testCheck.checked; });

  const submitBtn = Button({
    label: HOME.cta,
    variant: 'primary',
    testId: 'analyze-submit',
    onClick: handleSubmit,
  });

  async function handleSubmit() {
    if (submitting) return;
    errorState = null;
    errorHost.replaceChildren();
    submitting = true;
    submitBtn.disabled = true;

    try {
      let payload;
      if (sourceTab === 'paste') {
        payload = { source: { kind: 'paste', code: codeTextarea.value }, mode, options: { include_tests: includeTests } };
      } else if (sourceTab === 'github') {
        payload = {
          source: { kind: 'github', url: urlInput.value.trim(), ref: refInput.value.trim() || undefined },
          mode,
          options: { include_tests: includeTests },
        };
      } else {
        const fd = new FormData();
        if (zipInput.files?.[0]) fd.append('file', zipInput.files[0]);
        fd.append('mode', mode);
        fd.append('include_tests', String(includeTests));
        payload = fd;
      }

      const job = await actions.startAnalysis(payload, { signal });
      if (job?.jobId) {
        router.navigate(job.done ? `/p/${encodeURIComponent(job.jobId)}` : `/build/${encodeURIComponent(job.jobId)}`);
      }
    } catch (err) {
      errorState = err;
      errorHost.replaceChildren(
        ErrorPanel({
          title: err?.code || 'Analysis failed',
          detail: err?.detail || err?.message || 'Could not start analysis.',
          code: err?.code,
          requestId: err?.requestId,
        }),
      );
    } finally {
      submitting = false;
      submitBtn.disabled = false;
    }
  }

  renderSourceBody();

  root.replaceChildren(
    el('div', { style: 'display:flex;flex-direction:column;gap:20px;' }, [
      el('div', {}, [
        el('h1', { textContent: 'Analyze Python code', style: 'margin:0 0 8px 0;font-size:1.5rem;' }),
        el('p', { textContent: LABELS.neverExecuted, style: 'margin:0;color:var(--cs-text-secondary);' }),
      ]),
      stepper,
      errorHost,
      Card({ title: '1. Choose source', body: el('div', { style: 'display:flex;flex-direction:column;gap:12px;' }, [sourceTabs, sourceBody]) }),
      Card({
        title: '2. Explanation style',
        body: el('div', {}, [
          el('div', { className: 'cs-grid-2' }, [instantCard, smartCard]),
          modeNote,
        ]),
      }),
      Card({
        title: '3. Options & start',
        body: el('div', { style: 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;' }, [
          el('label', { for: 'v2-include-tests', style: 'display:inline-flex;align-items:center;gap:8px;min-height:44px;cursor:pointer;' }, [
            testCheck,
            el('span', { textContent: 'Include test files' }),
          ]),
          submitBtn,
        ]),
      }),
    ]),
  );
}
