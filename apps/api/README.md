# API Guett Gui (NestJS + Prisma + PostgreSQL)

Monolithe modulaire : un module par contexte métier dans `src/modules/<ctx>/`. Les règles pures sont dans
`libs/domain`, les schémas d'entrée (Zod `.strict()`) et les types de réponse dans `libs/contracts`.
**Les réponses doivent avoir exactement la forme renvoyée par le mode démo du front**
(`apps/web/src/app/core/mock/views.ts` et `routes-*.ts`) : le front a été construit dessus.

## Démarrer

```bash
docker compose -f infra/docker-compose.dev.yml up -d postgres   # PostgreSQL 16 sur le port 5434
cp .env.example .env && cp .env apps/api/.env                     # variables validées au démarrage
cd apps/api && npx prisma migrate dev && npx prisma db seed        # schéma + données de référence
npx nx serve api                                                   # http://localhost:3000/api/v1
```

Le démarrage valide toutes les variables de `.env`. Pour les invitations et la récupération de mot de passe, renseigner `RESEND_API_KEY`, `EMAIL_FROM` (adresse d'un domaine vérifié chez Resend), `PUBLIC_APP_URL` (origine publique de la PWA) et `EMAIL_OUTBOX_ENCRYPTION_KEY`. Générer cette dernière avec `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"` ; elle doit décoder en exactement 32 octets. Garder les valeurs réelles dans les variables d'environnement ou un gestionnaire de secrets, jamais dans Git.

Schéma : ne pas éditer `prisma/schema.prisma` à la main ; modifier la spécification
`tools/prisma/gen-schema.py` puis `python tools/prisma/gen-schema.py`, puis
`npx prisma migrate dev --name <nom>` (contraintes `CHECK` ajoutées à la main dans le SQL, C-B-3).

## Socle (`src/core`)

| Élément | Rôle |
| --- | --- |
| `Context` (`context.ts`) | requête courante : `userId`, `farmId`, `role`, `ifMatch`, `requestId` (AsyncLocalStorage) |
| `AuthGuard` | jeton d'accès + adhésion **vérifiée à chaque requête** (accès retiré = effet immédiat) |
| `@CheckPolicies(action, sujet)` / `@Public()` | obligatoire sur chaque route (CASL, `policies.ts`) ; une route sans politique est refusée |
| `IdempotencyInterceptor` | tout `POST` authentifié exige `Idempotency-Key` ; rejeu = même réponse |
| `ProblemFilter` + `DomainError` | erreurs `application/problem+json` avec `code` de `ERROR_CODES` |
| `PrismaService.tx(fn)` | une transaction par cas d'usage qui écrit |
| `AuditService.log(db, …)` | journal « qui a fait quoi », dans la même transaction |
| `created()` / `touched()` | colonnes d'auteur à la création / mise à jour (version +1) |
| `MetaService` | `await meta.load()` une fois, puis `meta.meta(row)` et `meta.actor(id)` sans N+1 |
| `checkVersion(row)` | `If-Match` → 412 `VERSION_CONFLICT` |
| `SequenceService.next(db, clé)` | numéros lisibles (`CMD-2026-045`, n° de chargement) |
| `FarmTime.today()` | jour local de l'élevage (jamais `new Date()` dans le métier) |
| `DomainEvents` | réactions entre modules **dans la même transaction** (`on` dans `onModuleInit`, `emit(db, …)`) |
| `toLocal` / `fromLocal` (`dates.ts`) | colonnes `date` ↔ `YYYY-MM-DD` |

## Écrire un module

```
src/modules/<ctx>/
  api/<ctx>.controller.ts      validation Zod → service → DTO ; aucune logique
  application/<ctx>.service.ts cas d'usage (lecture et écriture)
  application/<ctx>.view.ts    lignes Prisma → DTO de libs/contracts (+ meta)
  facade.ts                    ce que les autres modules ont le droit d'appeler
  <ctx>.module.ts              puis ajouter le module à src/modules/index.ts
```

Règles (extraits de `docs/conventions/CONVENTIONS.md` et du `CLAUDE.md` racine) :

- **Toute** requête Prisma filtre par `farmId: Context.farmId()` ; un objet d'un autre élevage = 404.
- Un module ne lit ni n'écrit les tables d'un autre : il passe par la `facade.ts` de ce module ou par un `DomainEvents`.
- Quantités partagées (œufs disponibles, effectifs, places, stocks) : **écriture conditionnelle**, jamais lire-puis-écrire :
  ```ts
  const r = await db.eggCollection.updateMany({ where: { id, farmId, available: { gte: q } }, data: { available: { decrement: q } } });
  if (r.count !== 1) conflict('INSUFFICIENT_AVAILABLE', 'Il manque des œufs');
  ```
- Pas de suppression physique ; annulation = statut + motif.
- Rien en dur (race, durées, devise, fuseau, vaccins…) : paramètres d'élevage ou de race (ADR 0010, 0012).
- Taux sans assez de données → `RateValue` « insuffisant », jamais 0 % ; prévisions marquées `kind: 'forecast'`.
- Dates métier = jour local de l'élevage ; montants = entiers en plus petite unité.
- Chaque ressource renvoyée porte `meta` ; chaque écriture est journalisée (`AuditService`).

## Tests d'intégration (`apps/api/test`)

Boîte noire sur une base réelle : `test/global-setup.ts` démarre un PostgreSQL 16 jetable (Testcontainers),
applique les migrations et les données de référence, puis lance l'API **construite** (`dist/apps/api/main.js`)
sur un port libre. Les tests parlent HTTP avec `test/client.ts` (clé d'idempotence automatique, cookie de session).

```bash
npx nx test api          # construit l'API puis lance tous les fichiers test/*.spec.ts (Docker requis)
npx vitest run --config apps/api/vitest.config.mts test/sales.spec.ts   # un seul fichier (après `nx build api`)
```

- Chaque règle `R-…` a au moins un test dont le nom contient son identifiant (garde `tools/guards`).
- Chaque test crée son propre élevage (`newFarm()`) : pas de nettoyage, pas de dépendance entre tests.
- Concurrence : envoyer les requêtes en parallèle (`Promise.all`) et vérifier les totaux (jamais de survente).

## Intégration avec l'app

```bash
docker compose -f infra/docker-compose.dev.yml up -d   # PostgreSQL :5434 + Mailpit
npx nx build api && (cd apps/api && npx prisma migrate deploy && npx tsx prisma/seed.ts && node ../../dist/apps/api/main.js)
npx nx serve web --configuration=api                   # app sur :4200, /api → :3000 (proxy)
npx playwright test -c apps/web-e2e/playwright.api.config.mts   # parcours e2e sur la vraie API (app servie sur :4201)
```
