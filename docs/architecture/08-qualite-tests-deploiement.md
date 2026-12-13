# Qualité, tests, déploiement

> Les documents de référence sont désormais : [CONVENTIONS](../conventions/CONVENTIONS.md), [exigences non fonctionnelles](../qualite/EXIGENCES-NON-FONCTIONNELLES.md), [stratégie de tests](../qualite/STRATEGIE-DE-TESTS.md) et [checklists](../qualite/CHECKLISTS.md). En cas d'écart, ils font foi ; cette page garde la vue d'ensemble du déploiement.

## 1. Définition de « fini » pour une tâche

Une tâche de [TASKS.md](../plan/TASKS.md) est cochée quand :

1. le code respecte la structure (module hexagonal côté API, feature côté web) et les frontières Nx ;
2. chaque règle `R-…` concernée a son test (nom du test contient l'identifiant) ;
3. `nx affected -t lint typecheck test build` est vert ;
4. le parcours e2e de l'UC concerné passe sur viewport mobile ;
5. la documentation est à jour (glossaire si nouveau terme, API si nouvel endpoint, ADR si décision).

## 2. Pyramide de tests

| Niveau        | Outil                                  | Cible                                                                                     |
| ------------- | -------------------------------------- | ----------------------------------------------------------------------------------------- |
| Domaine       | Vitest                                 | `libs/domain` : 100 % des règles de calcul (âges, calendriers, taux, prévisions, prix). Exemple de référence des indicateurs obligatoire. |
| Cas d'usage   | Jest/Vitest + PostgreSQL Testcontainers | chaque cas d'usage : nominal, chaque erreur métier, concurrence (2 chargements simultanés sur la même collecte → un seul passe), isolement 2 élevages |
| API           | Supertest                              | auth, CASL (matrice rôle × route), throttler (429), idempotence, `If-Match`               |
| Composants    | Vitest + Angular Testing Library       | `shared/ui`, formulaires critiques (ponte, chargement)                                    |
| E2E           | Playwright (Chromium mobile + WebKit)  | un scénario par critère d'acceptation du MVP ; hors ligne ; accessibilité (axe)          |

Données de test : fabriques (`test/factories`) ; aucune dépendance à l'ordre des tests.

## 3. Conventions de code

- TypeScript `strict`, pas de `any` (lint), pas d'`enum` TS côté contracts (unions + enums Prisma).
- Nommage : code anglais (glossaire), UI française ; fichiers kebab-case ; cas d'usage `VerbNounUseCase`.
- Commits : Conventional Commits en français (`feat(hatchery): chargement FIFO de couveuse`), un commit = une tâche vérifiée.
- Branches : `main` (production), `develop` (intégration), `feat/T2.3-chargement`.
- Revue : toute PR passe la CI ; checklist sécurité pour auth/CASL/finances.

## 4. CI (GitHub Actions)

1. `npm ci` + cache Nx.
2. `nx format:check`, `nx affected -t lint typecheck test` (Postgres en service).
3. `nx affected -t build` (budgets Angular).
4. `prisma migrate diff` : refuse une migration manquante.
5. E2E Playwright sur `develop` (docker compose de test).
6. `npm audit --audit-level=high`.
7. Sur `develop` / `main` : images Docker analysées (Trivy) et publiées sur GHCR, déploiement Coolify (API) puis vérification de la version en ligne — détail : [DEPLOIEMENT](../exploitation/DEPLOIEMENT.md).

## 5. Environnements et déploiement

| Environnement | Contenu                                                                                     |
| ------------- | ------------------------------------------------------------------------------------------- |
| Local         | `docker compose -f infra/docker-compose.dev.yml up` : Postgres, MinIO, Mailpit ; `nx serve api` + `nx serve web` (proxy `/api`) |
| Recette       | VPS, sous-domaine `recette.`, données d'exemple                                             |
| Production    | VPS (2 vCPU, 4 Go suffisent), Coolify : Traefik (TLS auto) → `web` (Caddy : fichiers statiques + relais `/api`) + `api` ; `postgres` ; `minio` ; `backup` |

- Migrations Prisma appliquées au démarrage du conteneur API (`prisma migrate deploy`), jamais `db push` en production.
- Image API multi-étapes (Node LTS alpine, utilisateur non root) ; healthcheck `/ready`.
- Variables : `DATABASE_URL`, `JWT_SECRET` (ou clés), `REFRESH_COOKIE_SECRET`, `VAPID_PUBLIC/PRIVATE`, `S3_*`, `SMTP_*`, `APP_URL`, `DEFAULT_COUNTRY=SN` (profil pays proposé à l'inscription ; le serveur tourne en UTC).
- Sauvegardes : conteneur `backup` (pg_dump quotidien + fichiers MinIO), chiffrement, envoi hors site (S3 externe / Backblaze), rétention 30 j ; procédure de restauration documentée dans `infra/README.md` et testée chaque mois.
- Supervision : `/health` surveillé (Uptime Kuma), logs JSON consultables, alerte e-mail si échec de sauvegarde ou de job quotidien.

## 6. Observabilité

- `requestId` propagé (en-tête `X-Request-Id`) et présent dans logs, journal et erreurs affichées (« Code incident : … »).
- Métriques simples : temps de réponse par route, erreurs 5xx, durée des jobs (logs structurés suffisent en V1).
- Erreurs front remontées à l'API (`POST /client-errors`, throttlé) sans données personnelles.
