// PERF-1 : JS initial ≤ 300 ko gzip, chaque chunk chargé à la demande ≤ 150 ko gzip.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const dir = process.argv[2] ?? 'dist/apps/web/browser';
const html = readFileSync(join(dir, 'index.html'), 'utf8');
const read = (f) => readFileSync(join(dir, f), 'utf8');
const gz = (f) => gzipSync(readFileSync(join(dir, f)), { level: 9 }).length;

// Fichiers initiaux : scripts de index.html + leurs imports statiques (pas les import() dynamiques).
const initial = new Set();
const queue = [...html.matchAll(/(?:src|href)="([^"]+\.js)"/g)].map((m) => m[1]);
while (queue.length) {
  const f = queue.pop();
  if (initial.has(f)) continue;
  initial.add(f);
  const code = read(f);
  for (const m of code.matchAll(/(?:^|[;\s}])(?:import|export)\s*(?:[\w${},*\s]+from\s*)?["']\.\/([\w.-]+\.js)["']/g)) queue.push(m[1]);
}

let initialTotal = 0;
const problems = [];
for (const f of readdirSync(dir).filter((x) => x.endsWith('.js'))) {
  const size = gz(f);
  if (initial.has(f)) initialTotal += size;
  else if (size > 150 * 1024) problems.push(`${f} : ${(size / 1024).toFixed(1)} ko gzip > 150 ko`);
}
console.log(`JS initial : ${(initialTotal / 1024).toFixed(1)} ko gzip sur ${initial.size} fichiers (limite 300 ko)`);
if (initialTotal > 300 * 1024) problems.push('JS initial au-dessus de 300 ko gzip');
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log('Budgets PERF-1 respectés.');
