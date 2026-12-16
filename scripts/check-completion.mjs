import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MATRIX_PATH = path.join(ROOT, 'docs', 'ux', 'completion-matrix.md');

if (!fs.existsSync(MATRIX_PATH)) {
  console.error(`check-completion: missing ${MATRIX_PATH}`);
  process.exit(1);
}

const lines = fs.readFileSync(MATRIX_PATH, 'utf8').split(/\r?\n/);
const tableRows = [];
let inTable = false;

for (let i = 0; i < lines.length; i += 1) {
  const line = lines[i].trim();
  if (!line.startsWith('|')) {
    inTable = false;
    continue;
  }
  const cells = line.split('|').slice(1, -1).map((c) => c.trim());
  if (cells.length === 0) continue;
  if (cells.every((c) => /^:?-+:?$/.test(c))) {
    inTable = true;
    continue;
  }
  if (!inTable) {
    // Header row
    continue;
  }
  tableRows.push({ lineNo: i + 1, cells });
}

if (tableRows.length === 0) {
  console.error('check-completion: no data rows found in docs/ux/completion-matrix.md');
  process.exit(1);
}

const errors = [];
for (const row of tableRows) {
  const joined = row.cells.join(' | ');
  if (row.cells.some((c) => c === '')) {
    errors.push(`Line ${row.lineNo}: empty cell in row (${joined})`);
    continue;
  }
  const upperCells = row.cells.map((c) => c.toUpperCase());
  if (upperCells.some((c) => c === 'FAIL' || c.startsWith('FAIL ') || c.includes('| FAIL'))) {
    errors.push(`Line ${row.lineNo}: FAIL status (${joined})`);
  }
  const unverifiedIdx = upperCells.findIndex((c) => c === 'UNVERIFIED');
  if (unverifiedIdx !== -1) {
    const reasonCell = row.cells[row.cells.length - 1] || '';
    if (reasonCell.length < 4 || reasonCell.toUpperCase() === 'UNVERIFIED') {
      errors.push(`Line ${row.lineNo}: UNVERIFIED without reason (${joined})`);
    }
  }
}

if (errors.length > 0) {
  console.error(`check-completion: FAILED (${errors.length} issue(s)):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log(`check-completion: OK (${tableRows.length} rows verified, 0 failures)`);
