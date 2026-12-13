# ADR 0003 — REST + OpenAPI plutôt que GraphQL

**Statut :** accepté (12/12/2026).

## Contexte
La question GraphQL a été posée. Besoins : saisies hors ligne rejouées avec idempotence, cache par le service worker, limitation de débit par route, autorisations CASL par action, un seul client (la PWA), écrans d'agrégation (Aujourd'hui, disponibilités, planification).

## Décision
1. **REST JSON** versionné (`/api/v1`), décrit en **OpenAPI 3.1** généré depuis les schémas Zod partagés.
2. Les écritures sont des **actions métier** explicites (`POST /batches/{id}/close`) plutôt qu'un CRUD générique.
3. Les écrans d'agrégation ont des **endpoints composés** côté serveur (`/today`, `/availability`, `/planning/*`) : une requête par écran.

## Pourquoi pas GraphQL
- Le cache HTTP et le service worker (`dataGroups` par URL) fonctionnent naturellement avec REST ; avec GraphQL (POST unique) il faut un cache client spécifique.
- `Idempotency-Key`, `If-Match`/ETag, throttler par route et CASL par action s'expriment simplement par route REST ; en GraphQL il faut les réimplémenter par résolveur et gérer la complexité/profondeur des requêtes (risque de déni de service).
- Un seul client maîtrisé : la flexibilité de requête de GraphQL n'apporte presque rien.
- Moins de dépendances et une courbe d'apprentissage nulle pour générer vite.

## Conséquences
- Si un jour une app tierce ou un tableau de bord très variable apparaît, un endpoint GraphQL **en lecture seule** pourra être ajouté à côté sans toucher au reste.
