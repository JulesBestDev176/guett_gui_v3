// Gardes exécutées en CI (T0.3). Usage : node tools/guards/run.mjs [--strict]
// Sans --strict, les gardes marquées « dette » avertissent sans faire échouer.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const ROOT = process.cwd();
const strict = process.argv.includes('--strict');
let failed = false;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (['node_modules', 'generated', 'dist', '.angular', '.nx'].includes(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|html)$/.test(name)) out.push(p);
  }
  return out;
}
const rel = (p) => relative(ROOT, p).split(sep).join('/');
const files = ['apps/api/src', 'apps/api/test', 'apps/web/src', 'apps/admin/src', 'apps/market/src', 'apps/web-e2e/src', 'apps/web-e2e/src-api', 'libs'].flatMap((d) => walk(join(ROOT, d)));
const report = (name, problems, debt = false) => {
  if (!problems.length) return console.log(`✔ ${name}`);
  const fatal = !debt || strict;
  console[fatal ? 'error' : 'warn'](`${fatal ? '✖' : '⚠'} ${name} (${problems.length})${debt && !strict ? ' — dette suivie, non bloquante' : ''}`);
  for (const p of problems.slice(0, 15)) console[fatal ? 'error' : 'warn'](`   ${p}`);
  if (problems.length > 15) console.warn(`   … et ${problems.length - 15} autres`);
  if (fatal) failed = true;
};

// 1. Valeurs métier ou pays en dur (C-G-7, C-L-2) — hors données de départ, seeds et tests.
const ALLOWED = /(\.spec\.ts|\/mock\/seed\.ts|\/mock\/reference\.ts|starter-values\.ts|prisma\/seed\.ts|\/test-utils\/|\/apps\/api\/test\/|\/apps\/web-e2e\/|environment.*\.ts)$/;
const FORBIDDEN = [/['"]Goliath['"]/, /['"]XOF['"]/, /['"]FCFA['"]/, /['"]Africa\/Dakar['"]/, /['"]\+221/, /['"]Newcastle['"]/, /['"]Gumboro['"]/];
report('Aucune valeur métier ou pays en dur', files.filter((f) => !ALLOWED.test(rel(f))).flatMap((f) => {
  const lines = readFileSync(f, 'utf8').split('\n');
  return lines.flatMap((l, i) => (FORBIDDEN.some((re) => re.test(l)) && !l.includes('guard-ok') ? [`${rel(f)}:${i + 1}: ${l.trim().slice(0, 100)}`] : []));
}));

// 2. Chaque route a @CheckPolicies ou @Public (C-A-3).
const routeProblems = [];
for (const f of files.filter((x) => x.endsWith('.controller.ts'))) {
  const src = readFileSync(f, 'utf8');
  const classPublic = /@Public\(\)\s*(@\w+\([^)]*\)\s*)*export class/.test(src);
  const lines = src.split('\n');
  lines.forEach((l, i) => {
    if (!/^\s*@(Get|Post|Patch|Put|Delete)\(/.test(l)) return;
    let j = i - 1, ok = classPublic;
    while (j >= 0 && /^\s*(@|\/\/|\*|\/\*\*)/.test(lines[j])) { if (/@(CheckPolicies|Public)\(/.test(lines[j])) ok = true; j--; }
    let k = i + 1;
    while (k < lines.length && /^\s*@/.test(lines[k])) { if (/@(CheckPolicies|Public)\(/.test(lines[k])) ok = true; k++; }
    if (!ok) routeProblems.push(`${rel(f)}:${i + 1}: ${l.trim()}`);
  });
}
report('Chaque route déclare @CheckPolicies ou @Public', routeProblems);

// 3. Idempotence globale des POST (C-A-4) : l'intercepteur est enregistré.
const appModule = readFileSync(join(ROOT, 'apps/api/src/app.module.ts'), 'utf8');
report('Idempotency-Key exigé sur les POST', /APP_INTERCEPTOR, useClass: IdempotencyInterceptor/.test(appModule) ? [] : ['IdempotencyInterceptor non enregistré']);

// 4. Chaque règle R-… a au moins un test qui la nomme (C-T-1).
const rules = [...new Set([...readFileSync(join(ROOT, 'docs/fonctionnel/02-regles-metier.md'), 'utf8').matchAll(/^\|\s*(R-[A-Z]+-\d+[a-z]?)\s*\|/gm)].map((m) => m[1]))];
const specs = files.filter((f) => f.endsWith('.spec.ts')).map((f) => readFileSync(f, 'utf8')).join('\n')
  + walk(join(ROOT, 'apps/web-e2e')).map((f) => readFileSync(f, 'utf8')).join('\n');
report(`Règles couvertes par un test (${rules.length} règles)`, rules.filter((r) => !new RegExp(`${r}\\b`).test(specs)), true);

// 5. Pas de texte français en dur dans les gabarits (C-L-1) — à migrer vers Transloco.
const tplProblems = [];
for (const f of files.filter((x) => /apps\/(web|market)\/src\/app\/.*\.ts$/.test(rel(x)) && !rel(x).includes('/mock/'))) {
  const m = readFileSync(f, 'utf8').match(/template:\s*`([\s\S]*?)`,\n/);
  if (!m) continue;
  const text = m[1].replace(/\{\{[\s\S]*?\}\}/g, '').replace(/<[^>]+>/g, ' ');
  if (/[A-Za-zÀ-ÿ’']{3,}\s+[A-Za-zÀ-ÿ’']{3,}/.test(text)) tplProblems.push(rel(f));
}
report('Textes des écrans via Transloco', tplProblems, true);

// 6. Le site d'annonces dit la même chose en arabe : aucune clé oubliée, mêmes valeurs insérées (R-PA-13).
const texts = (lang) => {
  const flat = (node, path = '') => Object.entries(node).flatMap(([k, v]) => (typeof v === 'string' ? [[path + k, v]] : flat(v, `${path}${k}.`)));
  return new Map(flat(JSON.parse(readFileSync(join(ROOT, `apps/market/src/app/i18n/${lang}.json`), 'utf8'))));
};
const slots = (text) => [...new Set(text.match(/\{\{\w+\}\}/g))].sort().join();
const french = texts('fr');
const arabic = texts('ar');
report('Site d’annonces traduit en arabe', [
  ...[...french].filter(([k, v]) => !arabic.has(k) || slots(arabic.get(k)) !== slots(v)).map(([k]) => k),
  // En plus du français : les régions et les formes du pluriel.
  ...[...arabic.keys()].filter((k) => !french.has(k) && !k.startsWith('region.') && !french.has(k.replace(/_(one|two|few|many)$/, ''))),
]);

process.exit(failed ? 1 : 0);
