import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const ignored = new Set(['assets', 'dist', 'node_modules']);
const files = [];
function visit(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ignored.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) visit(full);
    else if (/\.(js|mjs|cjs|json)$/.test(entry.name)) files.push(full);
  }
}
visit(root);
const failures = [];
for (const file of files) {
  const lines = fs.readFileSync(file, 'utf8').split('\n').length - 1;
  if (lines > 300) failures.push(`${path.relative(root, file)}: ${lines} lines`);
}
if (failures.length) throw new Error(`Files over 300 lines:\n${failures.join('\n')}`);
console.log(`Checked ${files.length} source/config files: all are <= 300 lines.`);
