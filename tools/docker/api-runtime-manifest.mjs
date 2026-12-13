// Manifeste d'exécution de l'API : dépendances détectées par le build (dist/apps/api/package.json),
// épinglées aux versions exactes installées dans le monorepo (package-lock racine), plus la CLI Prisma
// (migrations au démarrage). Évite les plages « ^ » et le lockfile élagué incomplet de Nx.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const distPkg = join(root, 'dist/apps/api/package.json');
const pkg = JSON.parse(readFileSync(distPkg, 'utf8'));
const version = (name) => JSON.parse(readFileSync(join(root, 'node_modules', name, 'package.json'), 'utf8')).version;
// @prisma/client : runtime du client généré (src/generated), invisible pour l'analyse de Nx.
const deps = { ...pkg.dependencies, '@prisma/client': '', prisma: '', dotenv: '' };
pkg.dependencies = Object.fromEntries(Object.keys(deps).sort().map((name) => [name, version(name)]));
delete pkg.devDependencies;
writeFileSync(distPkg, JSON.stringify(pkg, null, 2) + '\n');
console.log(`Manifeste d'exécution : ${Object.keys(pkg.dependencies).length} dépendances épinglées.`);
