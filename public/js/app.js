/**
 * Main UI controller for CodeScribe AI.
 */

import * as api from "./api.js";
import { getAuthState, initAuth, onAuthChange, signIn, signOut } from "./auth.js";
import { escapeHtml, highlightCodeBlock, renderMarkdownSafe, renderMermaidSafe } from "./render.js";

const SAMPLE_PYTHON = `def normalize(text: str, strip_whitespace: bool = True) -> str:
    """Normalize user input string."""
    if not isinstance(text, str):
        raise ValueError("text must be a string")
    cleaned = text.strip() if strip_whitespace else text
    return cleaned.lower()


def main() -> int:
    print(normalize("  Hello CodeScribe "))
    return 0
`;

const ERROR_SAMPLES = {
  EMPTY_INPUT: { code: "EMPTY_INPUT", status: 400, detail: "Input code cannot be empty." },
  SYNTAX_ERROR: { code: "SYNTAX_ERROR", status: 400, detail: "SyntaxError in app.py at line 12: unexpected EOF.", file: "app.py", line: 12 },
  UNSUPPORTED_SOURCE: { code: "UNSUPPORTED_SOURCE", status: 400, detail: "Unsupported source kind." },
  INVALID_URL: { code: "INVALID_URL", status: 400, detail: "Only https://github.com/owner/repo URLs are allowed." },
  INPUT_TOO_LARGE: { code: "INPUT_TOO_LARGE", status: 413, detail: "Upload exceeds the 4 MB limit." },
  NO_PYTHON_FILES: { code: "NO_PYTHON_FILES", status: 422, detail: "No .py files were found in the input." },
  UNAUTHENTICATED: { code: "UNAUTHENTICATED", status: 401, detail: "Sign in to access this resource." },
  AUTH_REQUIRED_FOR_MODE: { code: "AUTH_REQUIRED_FOR_MODE", status: 401, detail: "Sign in to use Standard AI mode, GitHub import, or zip upload." },
  NOT_FOUND: { code: "NOT_FOUND", status: 404, detail: "Job or symbol not found." },
  PRIVATE_OR_MISSING_REPO: { code: "PRIVATE_OR_MISSING_REPO", status: 404, detail: "Repository is private or does not exist." },
  IDEMPOTENCY_CONFLICT: { code: "IDEMPOTENCY_CONFLICT", status: 409, detail: "Idempotency-Key was reused with a different request body." },
  RATE_LIMITED: { code: "RATE_LIMITED", status: 429, detail: "Too many requests. Please wait before retrying.", retry_after_seconds: 15 },
  QUOTA_EXCEEDED: { code: "QUOTA_EXCEEDED", status: 429, detail: "Daily standard job quota reached.", retry_after_seconds: 3600 },
  UPSTREAM_FETCH_FAILED: { code: "UPSTREAM_FETCH_FAILED", status: 502, detail: "GitHub upstream fetch failed." },
  OVERLOADED: { code: "OVERLOADED", status: 503, detail: "Workers are busy. Please retry shortly.", retry_after_seconds: 10 },
  INTERNAL: { code: "INTERNAL", status: 500, detail: "Unexpected internal error." },
};

const appState = {
  screen: "analyze",
  sourceKind: "paste",
  currentJobId: null,
  currentJob: null,
  tree: null,
  selectedSymbolId: null,
  diagramType: "architecture",
  pollTimer: null,
  flatTreeIds: [],
};

const $ = (id) => document.getElementById(id);

function showError(err) {
  const banner = $("error-banner");
  const problem = err?.problem || { code: "INTERNAL", detail: err?.message || "Request failed." };
  const extras = [];
  if (problem.file) extras.push(`file: ${problem.file}${problem.line ? `:${problem.line}` : ""}`);
  if (problem.retry_after_seconds) extras.push(`retry after ${problem.retry_after_seconds}s`);
  if (problem.request_id) extras.push(`request_id: ${problem.request_id}`);

  $("error-title").textContent = `${problem.code || "ERROR"} (${problem.status || err?.status || ""})`;
  $("error-detail").textContent = problem.detail + (extras.length ? ` [${extras.join(" | ")}]` : "");
  banner.classList.remove("hidden");
}

function clearError() {
  $("error-banner").classList.add("hidden");
}

function showWarning(text) {
  const el = $("warning-banner");
  if (!text) {
    el.classList.add("hidden");
    return;
  }
  $("warning-detail").textContent = text;
  el.classList.remove("hidden");
}

function switchScreen(name) {
  appState.screen = name;
  for (const tab of document.querySelectorAll(".nav-tab")) {
    const active = tab.dataset.screen === name;
    tab.setAttribute("aria-selected", String(active));
  }
  for (const panel of document.querySelectorAll("[data-panel]")) {
    panel.classList.toggle("hidden", panel.dataset.panel !== name);
  }
  if (name === "diagrams" && appState.currentJobId) loadDiagram();
  if (name === "insights" && appState.currentJobId) loadInsights();
  if (name === "history") loadHistory();
  if (name === "status") loadStatus();
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem("codescribe_theme", theme);
  $("theme-toggle").textContent = theme === "dark" ? "Light theme" : "Dark theme";
}

function renderAuthHeader(auth) {
  const badge = $("auth-badge");
  const signInBtn = $("sign-in-btn");
  const signOutBtn = $("sign-out-btn");
  const modeSelect = $("mode-select");

  if (auth.mockMode) {
    badge.textContent = `Mock: ${auth.user?.id || "demo"}`;
    badge.className = "badge badge-amber";
    signInBtn.classList.add("hidden");
    signOutBtn.classList.add("hidden");
  } else if (auth.signedIn) {
    badge.textContent = auth.user?.fullName || auth.user?.id || "Signed in";
    badge.className = "badge badge-green";
    signInBtn.classList.add("hidden");
    signOutBtn.classList.remove("hidden");
  } else {
    badge.textContent = "Anonymous (Quick only)";
    badge.className = "badge badge-neutral";
    signInBtn.classList.remove("hidden");
    signOutBtn.classList.add("hidden");
  }

  const standardOpt = modeSelect.querySelector('option[value="standard"]');
  if (standardOpt) {
    standardOpt.disabled = !auth.signedIn && !auth.mockMode;
    if (!auth.signedIn && !auth.mockMode && modeSelect.value === "standard") {
      modeSelect.value = "quick";
    }
  }
  updatePrivacyNotice();
}

function updatePrivacyNotice() {
  const mode = $("mode-select").value;
  const notice = $("privacy-notice");
  if (mode === "quick") {
    notice.textContent = "Quick mode: analyzed deterministically with Python AST on the server. No source code is sent to any LLM provider.";
  } else {
    notice.textContent = "Standard mode: secrets are redacted first; AST facts and delimited symbol excerpts are sent to the active LLM provider (Gemini, Groq, Cerebras, or OpenRouter) and verified before display.";
  }
}

function setSourceKind(kind) {
  appState.sourceKind = kind;
  for (const btn of document.querySelectorAll("[data-source-tab]")) {
    btn.setAttribute("aria-pressed", String(btn.dataset.sourceTab === kind));
    btn.classList.toggle("btn-primary", btn.dataset.sourceTab === kind);
  }
  $("source-paste-box").classList.toggle("hidden", kind !== "paste");
  $("source-github-box").classList.toggle("hidden", kind !== "github");
  $("source-zip-box").classList.toggle("hidden", kind !== "zip");
}

function renderProgress(job) {
  const card = $("progress-card");
  if (!job) {
    card.classList.add("hidden");
    return;
  }
  card.classList.remove("hidden");
  const done = job.progress?.done ?? 0;
  const total = job.progress?.total ?? 0;
  const pct = total > 0 ? Math.round((done / total) * 100) : (job.done ? 100 : 10);
  $("progress-fill").style.width = `${pct}%`;
  $("progress-summary").textContent = `Job ${job.job_id} | Status: ${job.status} | Stage: ${job.stage || "analyze"} | ${done}/${total} symbols (${pct}%)`;
  const providers = job.providers ? Object.entries(job.providers).map(([k, v]) => `${k}: ${v}`).join(", ") : "none";
  $("progress-meta").textContent = `Cache hits: ${job.cache_hits ?? 0} | Degraded: ${job.degraded_count ?? 0} | Providers: ${providers}`;
}

async function handleAnalyzeSubmit(e) {
  e.preventDefault();
  clearError();
  showWarning("");
  if (appState.pollTimer) {
    clearTimeout(appState.pollTimer);
    appState.pollTimer = null;
  }

  const mode = $("mode-select").value;
  const includeTests = $("include-tests").checked;
  const payload = {
    kind: appState.sourceKind,
    code: $("code-input").value,
    url: $("github-url").value.trim(),
    ref: $("github-ref").value.trim(),
    file: $("zip-file").files?.[0] || null,
    mode,
    includeTests,
    idempotencyKey: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
  };

  try {
    const res = await api.analyzeCode(payload);
    appState.currentJobId = res.job_id;
    const redaction = (res.warnings || []).find((w) => w.code === "SECRETS_REDACTED");
    if (redaction) {
      showWarning(`${redaction.count} potential secret(s) were redacted before storage and LLM calls.`);
    }

    if (res.status === "done" || res.status === "done_degraded") {
      const job = await api.getJob(res.job_id);
      appState.currentJob = job;
      renderProgress(job);
      await loadWorkspace(res.job_id);
      switchScreen("workspace");
    } else {
      await pollAdvance(res.job_id);
    }
  } catch (err) {
    showError(err);
  }
}

async function pollAdvance(jobId) {
  try {
    const job = await api.advanceJob(jobId);
    appState.currentJob = job;
    renderProgress(job);
    if (job.done) {
      await loadWorkspace(jobId);
      switchScreen("workspace");
      return;
    }
    const delay = Math.max(250, Number(job.next_poll_ms || 500));
    appState.pollTimer = setTimeout(() => pollAdvance(jobId), delay);
  } catch (err) {
    showError(err);
  }
}

function flattenTree(node, depth = 0, out = []) {
  if (!node) return out;
  out.push({ node, depth });
  for (const child of node.children || []) {
    flattenTree(child, depth + 1, out);
  }
  return out;
}

function statusBadgeClass(status) {
  if (status === "ready") return "badge-green";
  if (status === "degraded") return "badge-amber";
  if (status === "failed") return "badge-red";
  return "badge-neutral";
}

function renderTree() {
  const list = $("symbol-tree");
  const filter = ($("tree-filter").value || "").trim().toLowerCase();
  const flat = flattenTree(appState.tree?.root);
  appState.flatTreeIds = [];
  list.innerHTML = "";

  for (const { node, depth } of flat) {
    if (filter && !node.name.toLowerCase().includes(filter) && !(node.qualified_name || "").toLowerCase().includes(filter)) {
      continue;
    }
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "tree-item-btn";
    btn.style.paddingLeft = `${0.5 + depth * 0.85}rem`;
    btn.dataset.symbolId = node.id;
    const isSelectable = node.kind === "class" || node.kind === "function" || node.kind === "method";
    if (isSelectable) appState.flatTreeIds.push(node.id);
    btn.setAttribute("aria-current", String(appState.selectedSymbolId === node.id));
    btn.innerHTML = `<span>${escapeHtml(node.name)} <small class="badge badge-neutral">${escapeHtml(node.kind)}</small></span><span class="badge ${statusBadgeClass(node.doc_status)}">${escapeHtml(node.doc_status)}</span>`;
    btn.addEventListener("click", () => {
      if (isSelectable) selectSymbol(node.id);
    });
    li.appendChild(btn);
    list.appendChild(li);
  }
}

async function selectSymbol(symbolId) {
  appState.selectedSymbolId = symbolId;
  renderTree();
  try {
    const sym = await api.getSymbol(appState.currentJobId, symbolId);
    renderSymbolDetail(sym);
  } catch (err) {
    showError(err);
  }
}

function renderSymbolDetail(sym) {
  const panel = $("symbol-detail");
  const doc = sym.doc || {};
  const grounding = sym.grounding || { score: 0, badge: "amber", issues: [] };
  const prov = sym.provenance || {};
  const badgeClass = grounding.badge === "green" ? "badge-green" : grounding.badge === "red" ? "badge-red" : "badge-amber";

  const paramsRows = (sym.params || [])
    .map((p) => `<tr><td><code>${escapeHtml(p.name)}</code></td><td><code>${escapeHtml(p.annotation || "-")}</code></td><td><code>${escapeHtml(p.default ?? "-")}</code></td><td>${escapeHtml(p.kind)}</td></tr>`)
    .join("");

  const callsList = (sym.calls || []).map((c) => `<li><code>${escapeHtml(c.target)}</code> <span class="badge badge-neutral">${escapeHtml(c.confidence)}</span></li>`).join("") || "<li>None</li>";
  const calledByList = (sym.called_by || []).map((c) => `<li><code>${escapeHtml(c.source)}</code> <span class="badge badge-neutral">${escapeHtml(c.confidence)}</span></li>`).join("") || "<li>None</li>";
  const issuesHtml = (grounding.issues || []).length
    ? `<div class="alert alert-warning"><div><strong>Verifier issues:</strong><ul>${grounding.issues.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul></div></div>`
    : "";

  panel.innerHTML = `
    <div class="row" style="justify-content: space-between;">
      <div>
        <h2 style="margin: 0;">${escapeHtml(sym.qualified_name)}</h2>
        <p style="margin: 0.2rem 0; color: var(--text-muted);">${escapeHtml(sym.file)}:${sym.start_line}-${sym.end_line} | Rank: ${Number(sym.rank || 0).toFixed(2)} ${sym.is_entry_point ? '<span class="badge badge-green">Entry point</span>' : ""}</p>
      </div>
      <div class="row">
        <span class="badge ${badgeClass}">Grounding: ${Math.round((grounding.score || 0) * 100)}% (${escapeHtml(grounding.badge)})</span>
        <span class="badge badge-neutral">${escapeHtml(sym.doc_tier || "offline")}</span>
      </div>
    </div>
    <pre class="code-block"><code class="language-python">${escapeHtml(sym.signature || "")}</code></pre>
    ${issuesHtml}
    <h3>Summary</h3>
    <div>${renderMarkdownSafe(doc.summary || "No summary available.")}</div>
    ${doc.description ? `<h3>Description</h3><div>${renderMarkdownSafe(doc.description)}</div>` : ""}
    ${paramsRows ? `<h3>Parameters</h3><table><thead><tr><th>Name</th><th>Type</th><th>Default</th><th>Kind</th></tr></thead><tbody>${paramsRows}</tbody></table>` : ""}
    ${doc.returns ? `<p><strong>Returns:</strong> ${escapeHtml(doc.returns)}</p>` : ""}
    ${(doc.raises || []).length ? `<p><strong>Raises:</strong> ${doc.raises.map((r) => `<code>${escapeHtml(r)}</code>`).join(", ")}</p>` : ""}
    ${(doc.side_effects || []).length ? `<p><strong>Side effects:</strong> ${doc.side_effects.map(escapeHtml).join("; ")}</p>` : ""}
    ${doc.example ? `<h3>Example</h3><pre class="code-block"><code class="language-python">${escapeHtml(doc.example)}</code></pre>` : ""}
    <div class="evidence-strip">
      <strong>Evidence &amp; Call Graph</strong> (Python is dynamic; call edges carry confidence labels)
      <div class="grid-2" style="margin-top: 0.5rem;">
        <div><strong>Calls</strong><ul>${callsList}</ul></div>
        <div><strong>Called by</strong><ul>${calledByList}</ul></div>
      </div>
      <p style="margin: 0.4rem 0 0 0; color: var(--text-muted);">
        Provenance: provider=${escapeHtml(prov.provider || "offline")}, model=${escapeHtml(prov.model || "-")}, cache_hit=${String(Boolean(prov.cache_hit))}, prompt=${escapeHtml(prov.prompt_version || "-")}
      </p>
    </div>
  `;
  for (const block of panel.querySelectorAll("pre code")) {
    highlightCodeBlock(block);
  }
}

async function loadWorkspace(jobId) {
  const [tree, overview] = await Promise.all([api.getTree(jobId), api.getOverview(jobId)]);
  appState.tree = tree;
  $("overview-title").textContent = overview.title || "Repository Overview";
  $("overview-summary").textContent = overview.summary || "";
  renderTree();
  if (appState.flatTreeIds.length > 0) {
    await selectSymbol(appState.flatTreeIds[0]);
  }
}

async function loadDiagram() {
  if (!appState.currentJobId) return;
  try {
    const type = $("diagram-type").value;
    const root = $("diagram-root").value.trim();
    const depth = Number($("diagram-depth").value || 3);
    const data = await api.getDiagram(appState.currentJobId, type, root, depth);
    $("diagram-meta").textContent = data.truncated
      ? `Pruned by PageRank (${data.hidden_nodes} nodes hidden)`
      : "Full diagram rendered in strict mode";
    $("diagram-raw").textContent = data.mermaid || "";
    await renderMermaidSafe($("mermaid-container"), data.mermaid);
  } catch (err) {
    showError(err);
  }
}

async function loadInsights() {
  if (!appState.currentJobId) return;
  try {
    const data = await api.getInsights(appState.currentJobId);
    const covBefore = Math.round((data.coverage?.before || 0) * 100);
    const covAfter = Math.round((data.coverage?.after || 0) * 100);
    $("insights-content").innerHTML = `
      <div class="grid-3">
        <div class="card"><h3>Docstring Coverage</h3><p>${covBefore}% before &rarr; <strong>${covAfter}%</strong> after</p></div>
        <div class="card"><h3>Entry Points</h3><p>${(data.entry_points || []).map((x) => `<code>${escapeHtml(x)}</code>`).join("<br/>") || "None detected"}</p></div>
        <div class="card"><h3>Dependency Cycles</h3><p>${(data.cycles || []).length ? `${data.cycles.length} cycle(s)` : "No cycles detected"}</p></div>
      </div>
      <div class="grid-2">
        <div class="card"><h3>Central Symbols (PageRank)</h3><ul>${(data.central || []).map((c) => `<li><code>${escapeHtml(c.id)}</code> (${Number(c.rank).toFixed(3)})</li>`).join("") || "<li>None</li>"}</ul></div>
        <div class="card"><h3>Complexity Hotspots</h3><ul>${(data.hotspots || []).map((h) => `<li><code>${escapeHtml(h.id)}</code> — ${h.lines} lines, ${h.branches} branches, ${h.params} params</li>`).join("") || "<li>None</li>"}</ul></div>
      </div>
      <div class="card"><h3>Dead-Code Candidates</h3><p>${(data.dead_code_candidates || []).map((d) => `<code>${escapeHtml(d)}</code>`).join(", ") || "None"}</p></div>
    `;
  } catch (err) {
    showError(err);
  }
}

async function loadHistory() {
  try {
    const data = await api.listJobs();
    const tbody = $("history-rows");
    tbody.innerHTML = "";
    for (const job of data.items || []) {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td><code>${escapeHtml(job.job_id.slice(0, 8))}...</code></td>
        <td>${escapeHtml(job.source?.label || job.source?.kind || "-")}</td>
        <td><span class="badge badge-neutral">${escapeHtml(job.mode)}</span></td>
        <td><span class="badge ${job.status === "done" ? "badge-green" : "badge-amber"}">${escapeHtml(job.status)}</span></td>
        <td>${escapeHtml(job.created_at || "-")}</td>
        <td class="row">
          <button type="button" class="btn open-job-btn" data-id="${escapeHtml(job.job_id)}">Open</button>
          <button type="button" class="btn btn-danger del-job-btn" data-id="${escapeHtml(job.job_id)}">Delete</button>
        </td>
      `;
      tbody.appendChild(tr);
    }
    for (const btn of tbody.querySelectorAll(".open-job-btn")) {
      btn.addEventListener("click", async () => {
        appState.currentJobId = btn.dataset.id;
        await loadWorkspace(btn.dataset.id);
        switchScreen("workspace");
      });
    }
    for (const btn of tbody.querySelectorAll(".del-job-btn")) {
      btn.addEventListener("click", async () => {
        await api.deleteJob(btn.dataset.id);
        await loadHistory();
      });
    }
  } catch (err) {
    showError(err);
  }
}

async function loadStatus() {
  try {
    const [health, status] = await Promise.all([api.getHealth(), api.getStatus()]);
    const providers = Object.entries(health.providers || {})
      .map(([k, v]) => `<li><code>${escapeHtml(k)}</code>: <span class="badge ${v === "up" ? "badge-green" : "badge-neutral"}">${escapeHtml(v)}</span></li>`)
      .join("");
    $("status-content").innerHTML = `
      <div class="grid-2">
        <div class="card">
          <h3>System Health</h3>
          <p>API: <span class="badge badge-green">${escapeHtml(health.status)}</span> | DB: <span class="badge ${health.db === "ok" ? "badge-green" : "badge-red"}">${escapeHtml(health.db)}</span> | Auth: <code>${escapeHtml(health.auth_mode)}</code></p>
          <ul>${providers}</ul>
        </div>
        <div class="card">
          <h3>24h Metrics</h3>
          <p>Jobs: <strong>${status.jobs ?? 0}</strong> | Cache hit ratio: <strong>${Math.round((status.cache_hit_ratio || 0) * 100)}%</strong></p>
          <p>Latency p50: <strong>${status.latency_ms?.p50 ?? 0} ms</strong> | p95: <strong>${status.latency_ms?.p95 ?? 0} ms</strong></p>
          <p>Degraded share: <strong>${Math.round((status.degraded_share || 0) * 100)}%</strong> | Error rate: <strong>${Math.round((status.error_rate || 0) * 100)}%</strong> | Est. cost: <strong>$${Number(status.cost_estimate_usd || 0).toFixed(4)}</strong></p>
        </div>
      </div>
    `;
  } catch (err) {
    showError(err);
  }
}

async function handleExport(format) {
  if (!appState.currentJobId) return;
  try {
    const { blob, filename } = await api.downloadExport(appState.currentJobId, format);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  } catch (err) {
    showError(err);
  }
}

function wireEvents() {
  for (const tab of document.querySelectorAll(".nav-tab")) {
    tab.addEventListener("click", () => switchScreen(tab.dataset.screen));
  }
  for (const btn of document.querySelectorAll("[data-source-tab]")) {
    btn.addEventListener("click", () => setSourceKind(btn.dataset.sourceTab));
  }
  $("theme-toggle").addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme") || "light";
    applyTheme(current === "dark" ? "light" : "dark");
  });
  $("sign-in-btn").addEventListener("click", signIn);
  $("sign-out-btn").addEventListener("click", signOut);
  $("error-dismiss").addEventListener("click", clearError);
  $("mode-select").addEventListener("change", updatePrivacyNotice);
  $("load-sample-btn").addEventListener("click", () => {
    setSourceKind("paste");
    $("code-input").value = SAMPLE_PYTHON;
  });
  $("analyze-form").addEventListener("submit", handleAnalyzeSubmit);
  $("tree-filter").addEventListener("input", renderTree);
  $("diagram-refresh-btn").addEventListener("click", loadDiagram);
  $("diagram-type").addEventListener("change", loadDiagram);
  $("export-md-btn").addEventListener("click", () => handleExport("md"));
  $("export-json-btn").addEventListener("click", () => handleExport("json"));
  $("export-html-btn").addEventListener("click", () => handleExport("html"));

  $("export-my-data-btn").addEventListener("click", async () => {
    try {
      const data = await api.exportMyData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "codescribe-my-data.json";
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      showError(err);
    }
  });

  $("erase-my-data-btn").addEventListener("click", async () => {
    if (!window.confirm("Permanently erase all your CodeScribe jobs and data?")) return;
    try {
      await api.eraseMyData();
      await loadHistory();
    } catch (err) {
      showError(err);
    }
  });

  $("simulate-error-btn").addEventListener("click", () => {
    const code = $("simulate-error-select").value;
    if (ERROR_SAMPLES[code]) {
      showError({ problem: ERROR_SAMPLES[code], status: ERROR_SAMPLES[code].status });
    }
  });

  // Keyboard navigation for symbol tree
  $("symbol-tree").addEventListener("keydown", (e) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const ids = appState.flatTreeIds;
    if (!ids.length) return;
    e.preventDefault();
    const idx = ids.indexOf(appState.selectedSymbolId);
    const nextIdx = e.key === "ArrowDown" ? Math.min(ids.length - 1, idx + 1) : Math.max(0, idx - 1);
    selectSymbol(ids[nextIdx]);
  });
}

async function boot() {
  applyTheme(localStorage.getItem("codescribe_theme") || "light");
  wireEvents();
  onAuthChange(renderAuthHeader);
  const auth = await initAuth();
  renderAuthHeader(auth);

  if (auth.mockMode) {
    $("mock-error-simulator").classList.remove("hidden");
    const sel = $("simulate-error-select");
    for (const code of Object.keys(ERROR_SAMPLES)) {
      const opt = document.createElement("option");
      opt.value = code;
      opt.textContent = code;
      sel.appendChild(opt);
    }
    appState.currentJobId = "11111111-2222-4333-8444-555555555555";
    await loadWorkspace(appState.currentJobId);
  }
}

boot();
