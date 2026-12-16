/**
 * CodeScribe AI v2 — Section 21 Copy Bank
 * Plain-language, fact-first copy adhering to the Truth Rule.
 */

export const HOME = {
  headline: 'See how your Python code fits together.',
  sub: 'Paste code or a GitHub link and get a map you can follow, step by step. We never run your code.',
  cta: 'Explain my code',
  exampleBadge: 'Example',
  steps: [
    {
      step: '1',
      title: 'Add Python source',
      body: 'Paste a snippet, link a public GitHub repo, or upload a bounded .zip archive.',
    },
    {
      step: '2',
      title: 'Extract structure safely',
      body: 'We parse syntax trees and build the dependency map without importing or executing your code.',
    },
    {
      step: '3',
      title: 'Explore the Code Map',
      body: 'Trace callers, callees, cycles, and verified explanations grounded in exact source lines.',
    },
  ],
  trustStrip: [
    'Static syntax & graph analysis only — never executes your code',
    'Verified against source signatures before display',
    'Instant offline mode keeps pasted snippets private',
  ],
};

export const MODES = {
  instant: {
    id: 'quick',
    label: 'Instant',
    badge: 'Private · No sign-in',
    summary: 'Builds your code map and structural reference directly from Python syntax in seconds.',
    truthNote: 'Deterministic structure and signatures only; no external AI provider is called.',
  },
  smart: {
    id: 'standard',
    label: 'Smart',
    badge: 'AI + Verifier · Sign-in required',
    summary: 'Adds plain-English explanations on top of your code map, checked against source facts.',
    truthNote: 'Every AI explanation is verified against extracted parameters, returns, and calls; unverified claims fall back to deterministic docs.',
  },
};

export const LABELS = {
  possiblePath: 'Possible path, not a recording of a run.',
  neverExecuted: 'Static analysis only — your code is never imported or run.',
  loadSample: 'Load example project',
  degradedTitle: 'Completed with deterministic fallback',
  degradedBody:
    'Some symbols could not be explained by the AI provider (due to verification, quota, or timeout) and were replaced with verified offline documentation.',
};

export const ERRORS = {
  EMPTY_INPUT: {
    title: 'No Python code provided',
    detail: 'Paste a Python snippet, enter a public GitHub URL, or choose a .zip archive to analyze.',
    action: 'Add Python source or load the example project.',
  },
  SYNTAX_ERROR: {
    title: 'Python syntax could not be parsed',
    detail: 'One or more files contain invalid Python syntax.',
    action: 'Check the highlighted file and line number, fix the syntax, and try again.',
  },
  INVALID_URL: {
    title: 'Invalid GitHub repository URL',
    detail: 'Only public https://github.com/<owner>/<repo> URLs are supported.',
    action: 'Verify the repository URL and optional branch or tag name.',
  },
  NO_PYTHON_FILES: {
    title: 'No Python files found',
    detail: 'The archive or repository did not contain any analyzable .py files.',
    action: 'Check that the repository has .py files or enable "Include test files".',
  },
  INPUT_TOO_LARGE: {
    title: 'Input exceeds size limit',
    detail: 'The submitted code or archive is larger than the allowed limit (50 KB paste / 4 MB .zip).',
    action: 'Trim the snippet, exclude large assets, or analyze a smaller module.',
  },
  UNAUTHENTICATED: {
    title: 'Sign-in required',
    detail: 'Smart AI analysis, GitHub imports, .zip uploads, and job history require an account.',
    action: 'Sign in to continue, or switch to Instant mode for anonymous pasted code.',
  },
  RATE_LIMITED: {
    title: 'Too many requests',
    detail: 'You have reached the short-term request limit.',
    action: 'Wait for the retry timer before starting another analysis.',
  },
  QUOTA_EXCEEDED: {
    title: 'AI quota reached',
    detail: 'Your Smart AI analysis quota for this period is exhausted.',
    action: 'Switch to Instant mode for unlimited deterministic maps, or try again later.',
  },
  OVERLOADED: {
    title: 'Service temporarily busy',
    detail: 'The analysis queue or upstream AI provider is currently overloaded.',
    action: 'Wait a moment and retry, or run in Instant mode.',
  },
  UPSTREAM_FETCH_FAILED: {
    title: 'Could not fetch GitHub repository',
    detail: 'GitHub returned an error or timed out while downloading the repository.',
    action: 'Confirm the repository is public and the branch or tag exists.',
  },
  NOT_FOUND: {
    title: 'Resource not found',
    detail: 'The requested job or symbol does not exist or belongs to another account.',
    action: 'Return to History or start a new analysis.',
  },
  INTERNAL_ERROR: {
    title: 'Unexpected analysis error',
    detail: 'Something went wrong on our side while processing your request.',
    action: 'Retry the request. If it persists, share the Request ID with support.',
  },
  NETWORK_ERROR: {
    title: 'Connection interrupted',
    detail: 'Could not reach the CodeScribe API.',
    action: 'Check your network connection and retry.',
  },
};

export const GLOSSARY = {
  ast: {
    term: 'AST (Syntax Tree)',
    definition: 'A structured tree of your Python code built by reading the text without running it.',
  },
  symbol: {
    term: 'Symbol',
    definition: 'A named building block in your repository, such as a module, class, function, or method.',
  },
  caller_callee: {
    term: 'Caller / Callee',
    definition: 'A caller invokes another symbol; a callee is the symbol being invoked.',
  },
  level: {
    term: 'Level (Fare Zone)',
    definition: 'The architectural layer of a symbol, where entry callers sit in higher zones above leaf callees in Zone 0.',
  },
  centrality: {
    term: 'Centrality (Rank)',
    definition: 'A graph score measuring how heavily other parts of the codebase depend on a symbol.',
  },
  cycle: {
    term: 'Cycle',
    definition: 'A closed loop where two or more symbols depend on each other directly or indirectly.',
  },
  entry_point: {
    term: 'Entry Point',
    definition: 'A top-level symbol or module with no internal callers, where execution typically begins.',
  },
  grounding: {
    term: 'Grounding',
    definition: 'A verification check confirming that an explanation only cites parameters, returns, and calls present in the source.',
  },
  heuristic_edge: {
    term: 'Heuristic Edge',
    definition: 'A statically inferred relationship (such as a dynamic or attribute call) that represents a possible path rather than a guaranteed runtime call.',
  },
};

export const EMPTY_STATES = {
  noJob: {
    title: 'No analysis open yet',
    body: 'Start on the Analyze screen with pasted Python, a public GitHub link, or the example project.',
  },
  noTreeMatches: {
    title: 'No matching symbols',
    body: 'Clear or broaden your filter text to see modules, classes, and functions.',
  },
  noSymbolSelected: {
    title: 'Select a station or symbol',
    body: 'Choose any node on the Code Map or in the symbol tree to inspect its contract, source evidence, and callers.',
  },
  noCycles: {
    title: 'No dependency cycles detected',
    body: 'All call relationships in this snapshot flow cleanly from callers to callees.',
  },
  noDeadCode: {
    title: 'No isolated symbols found',
    body: 'Every analyzed symbol is connected to an entry point or referenced elsewhere.',
  },
  noHistory: {
    title: 'No saved analyses yet',
    body: 'Signed-in Smart, GitHub, and .zip analyses appear here for quick reopening or export.',
  },
  noDiagrams: {
    title: 'Diagram unavailable',
    body: 'Try lowering the depth or clearing the root symbol filter to render a broader view.',
  },
};
