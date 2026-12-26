# Architecture — vue d'ensemble

## 1. Choix en une phrase

**Un monorepo Nx avec une PWA Angular mobile-first et une API NestJS en monolithe modulaire (hexagonal par module), PostgreSQL + Prisma, REST + OpenAPI, autorisations CASL, limitation de débit par `@nestjs/throttler`, tâches planifiées internes, le tout livré en Docker Compose.**

Pourquoi pas les 11 microservices de V2, GraphQL ou MongoDB : voir [ADR 0001](../adr/0001-monolithe-modulaire.md), [0002](../adr/0002-postgresql-prisma.md), [0003](../adr/0003-rest-plutot-que-graphql.md). En résumé : quelques utilisateurs, beaucoup de règles transactionnelles (stock d'œufs, capacité, effectifs, argent), et une urgence de livraison. Le monolithe modulaire garde des frontières nettes et pourra être découpé plus tard si un jour l'app sert d'autres éleveurs.

## 2. Topologie

```mermaid
flowchart LR
  subgraph Téléphone / PC
    PWA[PWA Angular<br/>Service Worker<br/>IndexedDB outbox]
  end
  PWA -- HTTPS REST JSON --> RP[Caddy / Traefik<br/>TLS, compression]
  RP --> API[API NestJS<br/>monolithe modulaire]
  API --> PG[(PostgreSQL)]
  API --> S3[(Stockage fichiers<br/>MinIO / disque)]
  API -. web push .-> PWA
  API -. e-mail .-> SMTP[(SMTP)]
  API -- réseau interne --> VOICE[Service vocal Python<br/>facultatif, ADR 0013]
  CRON[Planificateur interne<br/>@nestjs/schedule] --- API
  BK[Sauvegarde pg_dump<br/>chiffrée quotidienne] --- PG
```

- Un seul domaine : `https://app.<domaine>` sert la PWA, `https://app.<domaine>/api` l'API (même origine → cookies `SameSite=Strict`, pas de CORS en production).
- Redis n'est **pas** nécessaire en V1 (une seule instance d'API) ; il sera ajouté si l'on passe à plusieurs instances (stockage du throttler, verrous de tâches planifiées).

## 3. Monorepo

```
guettgui/
├─ apps/
│  ├─ web/                 # PWA Angular
│  ├─ web-e2e/             # Playwright
│  └─ api/                 # NestJS
├─ libs/
│  ├─ domain/              # TS pur : règles, calculs (dates d'incubation, indicateurs, prévisions, prix par âge)
│  ├─ contracts/           # schémas Zod + types partagés API ↔ web (DTO, enums, erreurs)
│  └─ web/ui/              # composants Angular du design system (option : dans apps/web/shared au départ)
├─ prisma/                 # schema.prisma, migrations, seed
├─ infra/                  # docker-compose (dev, prod), Caddy, sauvegardes
├─ docs/                   # cette documentation
└─ tools/                  # scripts (génération client OpenAPI, vérif frontières)
```

Règles de dépendance (tags Nx, vérifiées par `@nx/enforce-module-boundaries`) :

| Projet          | Tag                 | Peut dépendre de              |
| --------------- | ------------------- | ----------------------------- |
| `domain`        | `type:domain`       | rien (pas même Angular/Nest)  |
| `contracts`     | `type:contracts`    | `domain` (enums), `zod`        |
| `api`           | `scope:api`         | `domain`, `contracts`         |
| `web`, `web-ui` | `scope:web`         | `domain`, `contracts`         |

`libs/domain` est le cœur : **les mêmes fonctions** calculent les échéances d'un chargement, les taux, les tranches d'âge et les prévisions côté serveur (vérité) et côté PWA (aperçu instantané, hors ligne).

## 4. Modules de l'API (contextes)

| Module NestJS    | Responsabilité                                                      | Fonctionnalités |
| ---------------- | ------------------------------------------------------------------- | --------------- |
| `identity`       | Utilisateurs, auth, sessions, mots de passe                          | F-01-2, F-01-3  |
| `farm`           | Élevage, adhésions, invitations, paramètres, journal                 | F-01, F-02-1    |
| `referential`    | Races, lignées, motifs, catégories, symptômes, protocoles, tranches  | F-02            |
| `flock`          | Animaux, groupes, affectations, bâtiments, lots d'élevage, pesées    | F-03, F-04, F-09-1, F-10 |
| `hatchery`       | Collectes, lots d'œufs, mouvements, couveuses, chargements, mirages, retraits, éclosions, sorties | F-05 → F-09 |
| `sales`          | Clients, grille de prix, commandes, réservations, livraisons, paiements, disponibilités | F-11 → F-13 |
| `finance`        | Fournisseurs, dépenses, dépenses mensuelles                          | F-14            |
| `inventory`      | Articles et mouvements de stock                                      | F-15            |
| `health`         | Épisodes, décès (détails), traitements, vaccinations, produits       | F-16            |
| `planning`       | Indicateurs, prévisions, plan de renouvellement, projections         | F-17, F-18      |
| `alerts`         | Génération des tâches/alertes, centre d'alertes, push                | F-19            |
| `files`          | Photos et justificatifs                                              | —               |
| `sync`           | Endpoint de rejeu hors ligne, idempotence                            | F-20            |
| `shared` (infra) | Prisma, CLS (contexte requête), audit, CASL, throttler, erreurs, logs | —              |

### Structure interne d'un module (hexagonal léger)

```
modules/hatchery/
├─ api/              # controllers REST, DTO (depuis libs/contracts), mappers
├─ application/      # cas d'usage : LoadIncubatorUseCase, RecordCandlingUseCase…
├─ domain/           # agrégats/politiques propres au module (délègue les calculs à libs/domain)
├─ infrastructure/   # repositories Prisma, requêtes de lecture
├─ events/           # événements émis/consommés (HatchTransferred, DeliveryRecorded…)
└─ hatchery.module.ts
```

Règles :
- Un controller n'appelle **que** des cas d'usage ; un cas d'usage n'accède **qu'aux** repositories de son module.
- Un module ne lit pas les tables d'un autre module : il passe par le **service public** exporté par ce module (`FlockFacade.createRearingLotFromTransfer(...)`) ou réagit à un **événement**.
- Une opération qui touche deux modules (sortie de couveuse → lot d'élevage ; livraison → effectif du lot) s'exécute **dans une seule transaction** Prisma, propagée par `@nestjs-cls/transactional` : c'est l'avantage décisif du monolithe pour la cohérence.
- Les événements in-process (`@nestjs/event-emitter`) servent aux effets secondaires non critiques (recalcul d'alertes, notifications), émis **après commit**.

## 5. Flux d'une écriture

```mermaid
sequenceDiagram
  participant W as PWA
  participant G as Guards (Auth, Throttler, CASL)
  participant C as Controller
  participant U as Use case
  participant D as libs/domain
  participant R as Repository (Prisma)
  W->>G: POST /api/v1/incubators/{id}/batches<br/>Idempotency-Key, If-Match
  G->>C: utilisateur + farmId + ability
  C->>U: commande validée (Zod)
  U->>R: lecture couveuse, collectes (FOR UPDATE)
  U->>D: canLoad(), computeBatchSchedule()
  U->>R: insert batch, sources, mouvements, alertes, audit (1 transaction)
  U-->>C: résultat
  C-->>W: 201 + ETag
```

## 6. Choix techniques détaillés

| Couche          | Choix                                                                                          |
| --------------- | ---------------------------------------------------------------------------------------------- |
| Langage         | TypeScript strict partout ; Node LTS                                                           |
| Front           | Angular (dernière majeure stable) standalone, signals, zoneless, contrôle de flux `@if/@for`  |
| Style           | Tailwind CSS v4 + jetons du design system Ngunu gui ; Angular CDK (overlay, a11y) ; Lucide icons |
| Données front   | `@tanstack/angular-query` (cache serveur, rafraîchissement, persistance) + Dexie (IndexedDB) pour l'outbox |
| Formulaires     | Reactive Forms typés ; validation par les mêmes schémas Zod (`libs/contracts`)                 |
| Graphiques      | ECharts (`ngx-echarts`), léger et lisible sur mobile                                          |
| PWA             | `@angular/service-worker` (ngsw) + `SwPush` ; manifest Ngunu gui                               |
| Back            | NestJS (dernière majeure stable), adaptateur Fastify ou Express (Express par défaut : écosystème) |
| Validation API  | `nestjs-zod` (schémas `libs/contracts`) → OpenAPI généré                                       |
| ORM             | Prisma + PostgreSQL 16/17 ; migrations versionnées ; `@casl/prisma` pour les filtres          |
| Contexte requête | `nestjs-cls` (utilisateur, farmId, requestId) + `@nestjs-cls/transactional`                   |
| Auth            | Passport JWT ; argon2id ; refresh token rotatif en cookie httpOnly                             |
| Autorisations   | `@casl/ability` (+ `@casl/angular` côté UI)                                                    |
| Limitation      | `@nestjs/throttler` (mémoire en V1, Redis si multi-instances)                                  |
| Tâches          | `@nestjs/schedule` (cron) ; verrou `pg_advisory_lock` pour l'idempotence                       |
| Push            | `web-push` (VAPID)                                                                             |
| Fichiers        | S3 compatible (MinIO) ou disque local derrière une interface `FileStorage`                     |
| PDF / CSV       | `pdfmake` côté serveur ; CSV en flux                                                           |
| Logs            | `nestjs-pino` JSON, `requestId` ; `/health` et `/ready` (`@nestjs/terminus`)                  |
| Tests           | Vitest/Jest (domain, api), Testcontainers PostgreSQL (intégration), Playwright (e2e mobile)   |
| Qualité         | ESLint, Prettier, Husky + lint-staged, commitlint, CI GitHub Actions                           |

## 7. Documents liés

| Doc | Sujet |
| --- | ----- |
| [02-modele-de-donnees.md](02-modele-de-donnees.md) | Tables, relations, contraintes |
| [03-api-rest.md](03-api-rest.md) | Conventions et liste des endpoints |
| [04-securite.md](04-securite.md) | Auth, CASL, throttler, en-têtes, journal |
| [05-frontend-angular-pwa.md](05-frontend-angular-pwa.md) | Structure Angular, état, PWA, design |
| [06-hors-ligne-synchronisation.md](06-hors-ligne-synchronisation.md) | Outbox, idempotence, conflits |
| [07-taches-planifiees-alertes.md](07-taches-planifiees-alertes.md) | Génération des tâches, push |
| [08-qualite-tests-deploiement.md](08-qualite-tests-deploiement.md) | Tests, CI, Docker, sauvegardes |
