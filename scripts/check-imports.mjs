import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const V2_DIR = path.join(ROOT, 'public', 'v2');

// Allowed target layers per source layer (Section 31)
const ALLOWED_DEPS = {
  views: new Set(['views', 'store', 'components', 'copy', 'safe', 'fx', 'engine']),
  components: new Set(['components', 'fx', 'copy', 'safe']),
  store: new Set(['store', 'client']),
  client: new Set(['client']),
  engine: new Set(['engine']),
  fx: new Set(['fx']),
  copy: new Set(['copy']),
  safe: new Set(['safe', 'vendor']),
};

function walkJs(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'vendor') continue;
      out.push(...walkJs(full));
    } else if (entry.isFile() && (entry.name.endsWith('.js') || entry.name.endsWith('.mjs'))) {
      out.push(full);
    }
  }
  return out;
}

function getLayer(filePath) {
  const rel = path.relative(V2_DIR, filePath).replace(/\\/g, '/');
  const first = rel.split('/')[0];
  return first;
}

function extractImports(source) {
  const specs = [];
  const re = /(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g;
  let m;
  while ((m = re.exec(source)) !== null) {
    specs.push(m[1]);
  }
  return specs;
}

const files = walkJs(V2_DIR);
const violations = [];
let checkedEdges = 0;

for (const file of files) {
  const srcLayer = getLayer(file);
  if (!(srcLayer in ALLOWED_DEPS)) continue;
  const allowed = ALLOWED_DEPS[srcLayer];
  const content = fs.readFileSync(file, 'utf8');
  const imports = extractImports(content);

  for (const spec of imports) {
    if (!spec.startsWith('.')) {
      violations.push(`${path.relative(ROOT, file)}: non-relative import '${spec}' is forbidden in public/v2`);
      continue;
    }
    const targetPath = path.resolve(path.dirname(file), spec);
    const targetLayer = getLayer(targetPath);
    checkedEdges += 1;

    if (srcLayer === 'engine' && targetLayer !== 'engine') {
      violations.push(`${path.relative(ROOT, file)} (engine) -> ${spec} (${targetLayer}): engine must import nothing outside engine/`);
      continue;
    }
    if (!allowed.has(targetLayer)) {
      violations.push(`${path.relative(ROOT, file)} (${srcLayer}) -> ${spec} (${targetLayer}): forbidden by Section 31`);
    }
  }
}

if (violations.length > 0) {
  console.error(`Import boundary violations (${violations.length}):`);
  for (const v of violations) console.error(`  - ${v}`);
  process.exit(1);
}

console.log(`check-imports: OK (${files.length} files, ${checkedEdges} import edges verified, 0 violations)`);
