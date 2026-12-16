// Analyze view: Paste, GitHub URL, and Zip upload with Quick vs AI mode.

const SAMPLE_PYTHON = `from dataclasses import dataclass

@dataclass(frozen=True)
class RateConfig:
    capacity: float
    refill_per_sec: float


def compute_wait_seconds(tokens: float, cost: float, rate: float) -> float:
    """Return seconds to wait before cost tokens are available."""
    if tokens >= cost:
        return 0.0
    if rate <= 0:
        raise ValueError("rate must be positive")
    return (cost - tokens) / rate
`;

const ERROR_HINTS = {
  EMPTY_INPUT: 'Provide Python source code, a public GitHub URL, or a zip archive.',
  SYNTAX_ERROR: 'Check the Python syntax at the indicated file and line.',
  UNSUPPORTED_SOURCE: 'Source kind must be paste, github, or zip.',
  INVALID_URL: 'Enter a public https://github.com/owner/repo URL.',
  INPUT_TOO_LARGE: 'Reduce input size below the configured limit.',
  NO_PYTHON_FILES: 'No parseable .py files were found in the submitted input.',
  UNAUTHENTICATED: 'Sign in to continue.',
  AUTH_REQUIRED_FOR_MODE: 'Sign in to use AI mode, GitHub import, or zip upload.',
  NOT_FOUND: 'The requested resource was not found.',
  PRIVATE_OR_MISSING_REPO: 'Repository is private, missing, or inaccessible.',
  IDEMPOTENCY_CONFLICT: 'Request key conflicts with a different payload.',
  RATE_LIMITED: 'Rate limit reached. Wait for the cooldown timer before retrying.',
  QUOTA_EXCEEDED: 'Daily AI job quota reached. Switch to Quick mode or try again tomorrow.',
  UPSTREAM_FETCH_FAILED: 'Could not download repository archive from GitHub.',
  OVERLOADED: 'Worker queue is at capacity. Retry after the cooldown.',
  INTERNAL: 'Unexpected server error. Retry shortly.'
};

function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = v;
    else if (k === 'disabled') node.disabled = Boolean(v);
    else if (k === 'hidden') node.hidden = Boolean(v);
    else node.setAttribute(k, String(v));
  }
  if (text) node.textContent = text;
  return node;
}

export async function mount(container, ctx) {
  const { api, auth, router, state, ui } = ctx;
  const config = auth.getConfig() || { limits: {}, ai_enabled: true };
  const limits = config.limits || {};
  const signedIn = auth.isSignedIn();
  const aiEnabled = config.ai_enabled !== false;

  let activeTab = 'paste'; // 'paste' | 'github' | 'zip'
  let activeMode = signedIn && aiEnabled ? 'standard' : 'quick';
  let includeTests = true;
  let submitting = false;
  let countdownTimer = null;

  container.textContent = '';

  const layout = el('div', { className: 'analyze-layout' });

  // Left: Main input panel
  const mainPanel = el('section', { className: 'panel' });
  const header = el('div', { className: 'panel-header' });
  const title = el('h1', { className: 'panel-title' }, 'Analyze Python repository');
  header.appendChild(title);

  const body = el('div', { className: 'panel-body', style: 'display:flex;flex-direction:column;gap:var(--sp-4);' });

  // Source tabs
  const tabsBar = el('div', { className: 'tabs', role: 'tablist', 'aria-label': 'Source input type' });
  const tabPaste = el('button', {
    type: 'button',
    className: 'tab-btn',
    role: 'tab',
    'aria-selected': 'true',
    'data-testid': 'analyze-tab-paste'
  }, 'Paste code');
  const tabGithub = el('button', {
    type: 'button',
    className: 'tab-btn',
    role: 'tab',
    'aria-selected': 'false',
    'data-testid': 'analyze-tab-github'
  }, 'GitHub URL');
  const tabZip = el('button', {
    type: 'button',
    className: 'tab-btn',
    role: 'tab',
    'aria-selected': 'false',
    'data-testid': 'analyze-tab-zip'
  }, 'Zip upload');
  tabsBar.append(tabPaste, tabGithub, tabZip);

  // Paste pane
  const panePaste = el('div', { style: 'display:flex;flex-direction:column;gap:var(--sp-2);' });
  const pasteLabelRow = el('div', { style: 'display:flex;justify-content:space-between;align-items:center;' });
  const pasteLabel = el('label', { className: 'field-label', for: 'analyze-code-input' }, 'Python source');
  const sampleBtn = el('button', { type: 'button', className: 'btn btn-ghost btn-sm' }, 'Load sample');
  pasteLabelRow.append(pasteLabel, sampleBtn);

  const codeInput = el('textarea', {
    id: 'analyze-code-input',
    className: 'textarea mono',
    rows: '12',
    placeholder: 'def handler(event: dict) -> dict:\n    return {"ok": True}',
    'data-testid': 'analyze-input-code'
  });

  const maxPasteBytes = signedIn
    ? (limits.max_paste_bytes || 200000)
    : (limits.anon_max_paste_bytes || 50000);
  const counterEl = el('div', {
    className: 'muted mono',
    style: 'font-size:12px;display:flex;justify-content:space-between;'
  });
  const counterText = el('span', {}, `0 / ${formatBytes(maxPasteBytes)}`);
  const charText = el('span', {}, '0 chars');
  counterEl.append(counterText, charText);
  panePaste.append(pasteLabelRow, codeInput, counterEl);

  // GitHub pane
  const paneGithub = el('div', { hidden: true, style: 'display:flex;flex-direction:column;gap:var(--sp-2);' });
  const urlLabel = el('label', { className: 'field-label', for: 'analyze-url-input' }, 'Public GitHub repository URL');
  const urlInput = el('input', {
    id: 'analyze-url-input',
    type: 'url',
    className: 'input mono',
    placeholder: 'https://github.com/owner/repository',
    'data-testid': 'analyze-input-url'
  });
  const refLabel = el('label', { className: 'field-label', for: 'analyze-ref-input', style: 'margin-top:var(--sp-2);' }, 'Branch or tag (optional)');
  const refInput = el('input', {
    id: 'analyze-ref-input',
    type: 'text',
    className: 'input mono',
    placeholder: 'main'
  });
  const githubNote = el('p', { className: 'muted', style: 'margin:0;font-size:12px;' },
    signedIn
      ? `Public github.com repositories only. Max ${formatBytes(limits.max_repo_bytes || 8000000)}, ${limits.max_files || 400} files.`
      : 'Sign in required for GitHub repository import.'
  );
  paneGithub.append(urlLabel, urlInput, refLabel, refInput, githubNote);

  // Zip pane
  const paneZip = el('div', { hidden: true, style: 'display:flex;flex-direction:column;gap:var(--sp-2);' });
  const fileLabel = el('label', { className: 'field-label', for: 'analyze-file-input' }, 'Python repository archive (.zip)');
  const fileInput = el('input', {
    id: 'analyze-file-input',
    type: 'file',
    accept: '.zip,application/zip',
    className: 'input',
    'data-testid': 'analyze-input-file'
  });
  const zipNote = el('p', { className: 'muted', style: 'margin:0;font-size:12px;' },
    signedIn
      ? `Max upload size ${formatBytes(limits.max_upload_bytes || 4000000)}. Symlinks and path traversal entries are rejected.`
      : 'Sign in required for zip archive upload.'
  );
  paneZip.append(fileLabel, fileInput, zipNote);

  // Inline error & warning region
  const warningBanner = el('div', { className: 'banner banner-warning', hidden: true, role: 'status' });
  const inlineError = el('div', { className: 'banner banner-error', hidden: true, role: 'alert' });

  // Submit row
  const submitRow = el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:var(--sp-3);flex-wrap:wrap;' });
  const includeTestsWrap = el('label', { style: 'display:inline-flex;align-items:center;gap:var(--sp-2);font-size:13px;color:var(--text-2);cursor:pointer;' });
  const includeTestsBox = el('input', { type: 'checkbox' });
  includeTestsBox.checked = true;
  includeTestsWrap.append(includeTestsBox, document.createTextNode('Include test files'));

  const submitBtn = el('button', {
    type: 'button',
    className: 'btn btn-primary',
    'data-testid': 'analyze-submit'
  }, 'Analyze repository');
  submitRow.append(includeTestsWrap, submitBtn);

  body.append(tabsBar, panePaste, paneGithub, paneZip, warningBanner, inlineError, submitRow);
  mainPanel.append(header, body);

  // Right: Mode & privacy panel
  const sidePanel = el('aside', { className: 'panel' });
  const sideHeader = el('div', { className: 'panel-header' });
  sideHeader.appendChild(el('h2', { className: 'panel-title' }, 'Analysis mode'));
  const sideBody = el('div', { className: 'panel-body', style: 'display:flex;flex-direction:column;gap:var(--sp-4);' });

  const modeGroup = el('div', { style: 'display:flex;flex-direction:column;gap:var(--sp-2);', role: 'radiogroup', 'aria-label': 'Analysis mode' });
  const modeQuickBtn = el('button', {
    type: 'button',
    className: 'btn',
    style: 'justify-content:space-between;width:100%;text-align:left;',
    'data-testid': 'analyze-mode-quick',
    'aria-pressed': activeMode === 'quick' ? 'true' : 'false'
  });
  modeQuickBtn.append(
    el('span', {}, 'Quick (offline)'),
    el('span', { className: 'badge' }, 'AST only')
  );

  const modeStandardBtn = el('button', {
    type: 'button',
    className: 'btn',
    style: 'justify-content:space-between;width:100%;text-align:left;',
    'data-testid': 'analyze-mode-standard',
    'aria-pressed': activeMode === 'standard' ? 'true' : 'false'
  });
  modeStandardBtn.append(
    el('span', {}, 'AI mode'),
    el('span', { className: 'badge' }, aiEnabled ? 'Verified' : 'Disabled')
  );
  modeGroup.append(modeQuickBtn, modeStandardBtn);

  const authPrompt = el('div', {
    className: 'banner banner-info',
    hidden: signedIn
  });
  const authPromptBody = el('div', { className: 'banner-body' });
  authPromptBody.appendChild(el('div', { className: 'banner-text' }, 'Sign in to use AI mode, GitHub import, and zip upload.'));
  const signInCta = el('button', { type: 'button', className: 'btn btn-sm' }, 'Sign in');
  signInCta.addEventListener('click', () => auth.openSignIn());
  authPrompt.append(authPromptBody, signInCta);

  const privacyBox = el('div', {
    style: 'padding:var(--sp-3);border:1px solid var(--border);border-radius:var(--r-md);background:var(--bg-0);font-size:12px;color:var(--text-2);display:flex;flex-direction:column;gap:var(--sp-1);'
  });
  const privacyTitle = el('div', { style: 'font-weight:500;color:var(--text-1);' }, 'Data handling');
  const privacyText = el('p', { style: 'margin:0;' });
  privacyBox.append(privacyTitle, privacyText);

  sideBody.append(modeGroup, authPrompt, privacyBox);
  sidePanel.append(sideHeader, sideBody);

  layout.append(mainPanel, sidePanel);
  container.appendChild(layout);

  function updateModeUI() {
    modeQuickBtn.setAttribute('aria-pressed', activeMode === 'quick' ? 'true' : 'false');
    modeStandardBtn.setAttribute('aria-pressed', activeMode === 'standard' ? 'true' : 'false');
    modeQuickBtn.className = activeMode === 'quick' ? 'btn btn-primary' : 'btn';
    modeStandardBtn.className = activeMode === 'standard' ? 'btn btn-primary' : 'btn';
    modeStandardBtn.disabled = !aiEnabled;

    if (activeMode === 'quick') {
      privacyText.textContent = 'Source code is parsed with Python ast only. Nothing is sent to external AI providers.';
    } else {
      privacyText.textContent = 'Detected secrets are redacted first. Redacted AST facts and delimited source excerpts are sent to configured AI providers (Gemini, Groq, Cerebras, or OpenRouter).';
    }
  }

  function updateTabUI() {
    const map = [
      ['paste', tabPaste, panePaste],
      ['github', tabGithub, paneGithub],
      ['zip', tabZip, paneZip]
    ];
    for (const [key, btn, pane] of map) {
      const selected = activeTab === key;
      btn.setAttribute('aria-selected', selected ? 'true' : 'false');
      pane.hidden = !selected;
    }
  }

  function updateByteCounter() {
    const text = codeInput.value || '';
    const bytes = new TextEncoder().encode(text).length;
    counterText.textContent = `${formatBytes(bytes)} / ${formatBytes(maxPasteBytes)}`;
    counterText.style.color = bytes > maxPasteBytes ? 'var(--err)' : 'var(--text-3)';
    charText.textContent = `${text.length} chars`;
  }

  function clearFeedback() {
    if (countdownTimer) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }
    inlineError.hidden = true;
    inlineError.textContent = '';
    warningBanner.hidden = true;
    warningBanner.textContent = '';
    ui.clearError();
  }

  function showInlineError(err) {
    clearFeedback();
    const code = err?.code || 'INTERNAL';
    const baseMsg = err?.detail || ERROR_HINTS[code] || 'Request failed.';
    const bodyEl = el('div', { className: 'banner-body' });
    const titleEl = el('div', { className: 'banner-title' }, `${err?.title || code} (${code})`);
    const detailEl = el('div', { className: 'banner-text' });

    let extra = baseMsg;
    if (code === 'SYNTAX_ERROR' && err?.file) {
      extra += ` File: ${err.file}${err.line ? `:${err.line}` : ''}.`;
    }
    detailEl.textContent = extra;
    bodyEl.append(titleEl, detailEl);

    if ((code === 'RATE_LIMITED' || code === 'OVERLOADED') && Number(err?.retry_after_seconds) > 0) {
      let remaining = Number(err.retry_after_seconds);
      const timerLine = el('div', { className: 'mono', style: 'font-size:12px;margin-top:var(--sp-1);' }, `Retry available in ${remaining}s`);
      bodyEl.appendChild(timerLine);
      submitBtn.disabled = true;
      countdownTimer = setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) {
          clearInterval(countdownTimer);
          countdownTimer = null;
          timerLine.textContent = 'Cooldown finished. You may retry.';
          submitBtn.disabled = false;
        } else {
          timerLine.textContent = `Retry available in ${remaining}s`;
        }
      }, 1000);
    }

    inlineError.appendChild(bodyEl);
    inlineError.hidden = false;
  }

  function showWarnings(warnings) {
    const redacted = (warnings || []).find((w) => w.code === 'SECRETS_REDACTED');
    if (!redacted) return;
    warningBanner.textContent = '';
    const bodyEl = el('div', { className: 'banner-body' });
    bodyEl.appendChild(el('div', { className: 'banner-title' }, 'Secrets redacted'));
    bodyEl.appendChild(el('div', { className: 'banner-text' },
      `${redacted.count} potential secret${redacted.count === 1 ? '' : 's'} detected and redacted before storage or provider calls.`));
    warningBanner.appendChild(bodyEl);
    warningBanner.hidden = false;
  }

  tabPaste.addEventListener('click', () => { activeTab = 'paste'; updateTabUI(); clearFeedback(); });
  tabGithub.addEventListener('click', () => { activeTab = 'github'; updateTabUI(); clearFeedback(); });
  tabZip.addEventListener('click', () => { activeTab = 'zip'; updateTabUI(); clearFeedback(); });

  modeQuickBtn.addEventListener('click', () => { activeMode = 'quick'; updateModeUI(); });
  modeStandardBtn.addEventListener('click', () => {
    if (!aiEnabled) return;
    activeMode = 'standard';
    updateModeUI();
  });

  includeTestsBox.addEventListener('change', () => { includeTests = includeTestsBox.checked; });
  sampleBtn.addEventListener('click', () => {
    codeInput.value = SAMPLE_PYTHON;
    updateByteCounter();
    clearFeedback();
  });
  codeInput.addEventListener('input', updateByteCounter);

  async function handleSubmit() {
    if (submitting) return;
    clearFeedback();

    if (activeMode === 'standard' && !auth.isSignedIn()) {
      showInlineError({ code: 'AUTH_REQUIRED_FOR_MODE', title: 'Sign in required for AI mode' });
      return;
    }

    if (activeTab === 'paste') {
      const code = codeInput.value;
      if (!code.trim()) {
        showInlineError({ code: 'EMPTY_INPUT', title: 'Empty input' });
        return;
      }
      const bytes = new TextEncoder().encode(code).length;
      if (bytes > maxPasteBytes) {
        showInlineError({
          code: 'INPUT_TOO_LARGE',
          title: 'Input exceeds size limit',
          detail: `Input is ${formatBytes(bytes)}, limit is ${formatBytes(maxPasteBytes)}.`
        });
        return;
      }
    } else if (activeTab === 'github') {
      const url = urlInput.value.trim();
      if (!url) {
        showInlineError({ code: 'EMPTY_INPUT', title: 'Empty input' });
        return;
      }
      if (!/^https:\/\/github\.com\/[^/\s]+\/[^/\s]+/i.test(url)) {
        showInlineError({ code: 'INVALID_URL', title: 'Invalid GitHub URL' });
        return;
      }
    } else if (activeTab === 'zip') {
      const file = fileInput.files && fileInput.files[0];
      if (!file) {
        showInlineError({ code: 'EMPTY_INPUT', title: 'No archive selected' });
        return;
      }
      const maxUpload = limits.max_upload_bytes || 4000000;
      if (file.size > maxUpload) {
        showInlineError({
          code: 'INPUT_TOO_LARGE',
          title: 'Archive exceeds size limit',
          detail: `Archive is ${formatBytes(file.size)}, limit is ${formatBytes(maxUpload)}.`
        });
        return;
      }
    }

    submitting = true;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Analyzing...';

    try {
      let res;
      if (activeTab === 'zip') {
        const fd = new FormData();
        fd.append('file', fileInput.files[0]);
        fd.append('mode', activeMode);
        fd.append('include_tests', includeTests ? 'true' : 'false');
        res = await api.analyzeZip(fd);
      } else {
        const payload = {
          source: {
            kind: activeTab,
            code: activeTab === 'paste' ? codeInput.value : '',
            url: activeTab === 'github' ? urlInput.value.trim() : '',
            ref: activeTab === 'github' ? refInput.value.trim() : ''
          },
          mode: activeMode,
          options: { include_tests: includeTests }
        };
        res = await api.analyze(payload);
      }

      if (res?.warnings && res.warnings.length > 0) {
        showWarnings(res.warnings);
        state.setState({ lastJobWarnings: res.warnings });
      }
      router.navigate(`/job/${encodeURIComponent(res.job_id)}`);
    } catch (err) {
      showInlineError(err);
    } finally {
      submitting = false;
      if (!countdownTimer) {
        submitBtn.disabled = false;
      }
      submitBtn.textContent = 'Analyze repository';
    }
  }

  submitBtn.addEventListener('click', handleSubmit);

  updateTabUI();
  updateModeUI();
  updateByteCounter();

  return () => {
    if (countdownTimer) clearInterval(countdownTimer);
  };
}
