# API REST

## 1. Conventions

| Sujet            | Règle                                                                                                                              |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Base             | `/api/v1` ; l'élevage courant vient de la session (`X-Farm-Id` facultatif quand l'utilisateur a plusieurs élevages)                |
| Style            | Ressources au pluriel, kebab-case ; **actions métier** en sous-ressources verbales quand ce n'est pas un CRUD (`/batches/{id}/close`) |
| Format           | JSON camelCase ; dates `YYYY-MM-DD`, horodatages ISO-8601 UTC ; montants entiers en plus petite unité de la devise de l'élevage (champ `currency` dans `/me`)                                              |
| Validation       | Schémas Zod de `libs/contracts`, 400 avec détails par champ                                                                        |
| Lecture liste    | `?page=&pageSize=` (max 100) ou `?cursor=` ; filtres explicites (`?status=ACTIVE&from=&to=`) ; tri `?sort=-date`                   |
| Concurrence      | `ETag: "<version>"` en réponse ; `If-Match` exigé sur `PATCH` et actions sur ressources versionnées → `412` si périmé (R-T-5)     |
| Idempotence      | `Idempotency-Key` (UUID) **exigé** sur tout `POST` ; rejoué = même réponse (R-T-4)                                                  |
| Erreurs          | `application/problem+json` : `{ type, title, status, code, detail, errors? }` ; `code` métier stable (ex. `EGG_EXPIRED`, `INCUBATOR_CAPACITY_EXCEEDED`, `INSUFFICIENT_AVAILABLE`) traduit côté front |
| Documentation    | OpenAPI 3.1 générée (`/api/docs` hors production) ; client Angular généré depuis l'OpenAPI ou appel direct typé par `libs/contracts` |
| Auteurs          | Toute ressource contient `meta { createdAt, createdBy{id,name}, updatedAt, updatedBy{id,name}, version }` et ses acteurs (`takenBy`, `deliveredBy`, `receivedBy`, `loadedBy`…) ; listes filtrables par `?createdBy=` (R-T-10) |
| Race             | Les listes et indicateurs de production acceptent `?breedId=` ; les créations de production exigent une race (déduite du groupe ou du chargement quand c'est possible) |
| Prévisions       | Toute réponse prévisionnelle contient `kind: "forecast"`, `computedAt`, `period`, `assumptions[]`, `reliability`                  |

### Codes métier principaux

| Code                               | HTTP | Règle  |
| ---------------------------------- | ---- | ------ |
| `EGG_EXPIRED`                      | 422  | R-P-6, R-P-11 |
| `EGG_NOT_FERTILE`                  | 422  | R-P-10 |
| `BREED_MISMATCH`                   | 422  | R-I-10, R-L-2, R-C-1c |
| `SUBSCRIPTION_INACTIVE`            | 402  | R-AB-2 |
| `SEATS_FULL`                       | 409  | R-AB-5 |
| `INSUFFICIENT_AVAILABLE`           | 409  | R-P-9, R-V-3 |
| `INCUBATOR_CAPACITY_EXCEEDED`      | 422  | R-I-2  |
| `INCUBATOR_NOT_ACTIVE`             | 422  | R-I-3  |
| `BATCH_BALANCE_INVALID`            | 422  | R-E-3, R-E-6 |
| `BATCH_CLOSED`                     | 422  | R-E-7  |
| `ASSIGNMENT_OVERLAP`               | 422  | R-C-4  |
| `INBREEDING_CONFIRMATION_REQUIRED` | 422  | R-C-7 (renvoie l'analyse ; rejouer avec `inbreedingAck`) |
| `LAST_ADMIN`                       | 422  | R-M-1  |
| `VERSION_CONFLICT`                 | 412  | R-T-5  |

## 2. Endpoints

### Auth et élevage

| Méthode | Chemin | Rôle min | F |
| ------- | ------ | -------- | - |
| POST | `/auth/register` (premier compte + élevage) | public, throttlé | F-01-1 |
| POST | `/auth/login` · `/auth/refresh` · `/auth/logout` · `/auth/logout-all` | public / connecté | F-01-2 |
| POST | `/auth/password/forgot` · `/auth/password/reset` | public, throttlé | F-01-3 |
| GET  | `/me` (utilisateur, élevages, rôle, règles CASL sérialisées) | connecté | — |
| GET/PATCH | `/farm` · `/farm/settings` | VIEWER / ADMIN | F-02-1 |
| GET | `/farm/members` | MANAGER | F-01-5 |
| PATCH | `/farm/members/{id}` (rôle, statut) | ADMIN | F-01-5 |
| POST | `/farm/invitations` · GET `/invitations/{token}` · POST `/invitations/{token}/accept` | ADMIN / public | F-01-4 |
| GET | `/audit-logs?entityType=&entityId=&userId=&from=&to=` | VIEWER (objets métier) | F-01-6 |
| GET | `/history/{entityType}/{entityId}` (historique d'une fiche : auteur, avant/après, motif) | VIEWER | F-01-8 |
| GET | `/activity?limit=&userId=` (fil d'activité des associés) | VIEWER | F-01-9 |
| GET | `/reports/members?from=&to=` (ventes, livraisons, encaissements, dépenses par membre) | VIEWER | F-01-10 |
| DELETE | `/farm/demo-data` | ADMIN | F-02-6 |

### Référentiels (`/referentials/...`)

`breeds`, `lineages`, `withdrawal-reasons`, `egg-defect-types`, `death-causes`, `symptoms`, `age-brackets`, `expense-categories`, `customer-channels`, `vaccination-protocols` : `GET` liste, `POST`, `PATCH /{id}`, `POST /{id}/archive`.

### Cheptel (`flock`)

| Méthode | Chemin | F |
| ------- | ------ | - |
| GET/POST | `/animals` (filtres sexe, statut, groupe, génération) | F-03-1/3 |
| GET/PATCH | `/animals/{id}` | F-03-1 |
| POST | `/animals/purchase` (reproducteur acheté, mâle ou femelle, + dépense facultative) | F-03-2 |
| POST | `/animals/{id}/events` (isolement, décès, vente, réforme…) | F-03-4 |
| GET | `/animals/{id}/pedigree` (ascendants, descendants, pères probables) | F-03-6 |
| POST | `/onboarding/initial-state` (situation initiale en lot) | F-03-5 |
| GET/POST/PATCH | `/breeding-groups`, `/breeding-groups/{id}` | F-04-1 |
| GET | `/breeding-groups/{id}/composition?date=` | F-04-2 |
| POST | `/breeding-groups/{id}/assignments` · `/assignments/{id}/end` | F-04-2 |
| POST | `/breeding-groups/{id}/inbreeding-check` (simulation sans écrire) | F-04-4 |
| GET/POST/PATCH | `/housings` | F-09-1 |
| GET | `/rearing-lots?status=&ageBracket=` · `/rearing-lots/{id}` (avec origines, événements) | F-10-1 |
| POST | `/rearing-lots/{id}/deaths` · `/moves` · `/adjustments` | F-10-2/3 |
| POST | `/rearing-lots/{id}/split` (tri par sexe) | F-10-4 |
| POST | `/rearing-lots/{id}/promote` (→ animaux) | F-10-5 |
| GET/POST | `/rearing-lots/{id}/weighings` | F-10-6 |

### Couvoir (`hatchery`)

| Méthode | Chemin | F |
| ------- | ------ | - |
| POST | `/egg-collections` (ponte du jour) | F-05-1 |
| GET | `/egg-collections?from=&to=&groupId=` · `/egg-lots` · `/egg-lots/{id}` | F-05-2/3 |
| GET | `/egg-stock` (collectes disponibles, âge, état) | F-06-1 |
| POST | `/egg-collections/{id}/movements` (maison, perte, périmé, ajustement ; les ventes passent par `sales`) | F-06-2 |
| POST | `/egg-stock/expire-all` (sortie groupée des périmés) | F-06-3 |
| GET/POST/PATCH | `/incubators` · `/incubators/{id}` (type, places, occupation, chargements actifs) | F-07-1/2 |
| GET | `/incubators/{id}/turning-checks?date=` · POST `/turning-checks/{id}/done` (couveuse manuelle) | F-07-7 |
| GET | `/incubators/{id}/load-proposal?breedId=&quantity=` (FIFO, fécondables valides) | F-07-3 |
| POST | `/incubators/{id}/batches` (`sources[]`, `loadedAt`, `forceCapacityReason?`) | F-07-3 |
| GET | `/batches/{id}` (calendrier, bilan, historique) | F-07-4 |
| POST | `/batches/{id}/candlings` | F-08-1 |
| POST | `/batches/{id}/removals` · POST `/removals/bulk` | F-08-2 |
| POST | `/batches/{id}/replace` (retrait + nouveau chargement) | F-07-5 |
| POST | `/batches/{id}/hatches` | F-08-4 |
| POST | `/chick-transfers` (`lines[{batchId, quantity}]`, lot cible ou nouveau, poussinière, vaccination) | F-09-2/3 |
| POST | `/batches/{id}/close` (`remaining[{reasonId, quantity}]`) | F-08-5 |
| GET | `/hatchery/report?from=&to=&incubatorId=` (bilan avec taux) | F-08-6 |

### Ventes (`sales`)

| Méthode | Chemin | F |
| ------- | ------ | - |
| GET/POST/PATCH | `/customers` (`?q=` nom ou numéro) · `/customers/{id}` (historique, solde) | F-11-1, F-13-3 |
| GET/POST | `/price-list` (actuelle, historique) | F-11-2 |
| GET | `/availability?date=&breedId=&product=&ageBracketId=&sex=` (sujets ou œufs) · `/availability/calendar?from=&to=&breedId=` | F-12-1 |
| GET/POST | `/orders` · GET/PATCH `/orders/{id}` | F-12-2 |
| POST | `/orders/{id}/confirm` · `/cancel` · `/lines/{lineId}/reservations` | F-12-2/4 |
| GET | `/orders/waitlist` | F-12-3 |
| POST | `/orders/{id}/deliveries` | F-13-1 |
| POST | `/payments` · POST `/payments/{id}/cancel` | F-13-2 |
| POST | `/quick-sales` (vente comptoir : sujets ou œufs) | F-13-4, F-13-6 |
| GET | `/egg-sale-proposal?breedId=&product=HATCHING_EGG|TABLE_EGG&quantity=` (collectes FIFO compatibles) | F-13-6 |
| GET | `/orders/{id}/share-text` (texte WhatsApp) | F-13-5 |
| GET | `/receivables` (clients qui doivent) | F-13-3 |

### Argent et stocks

| Méthode | Chemin | F |
| ------- | ------ | - |
| GET/POST/PATCH | `/suppliers` | F-14-3 |
| GET/POST | `/expenses?month=&categoryId=` · PATCH `/expenses/{id}` · POST `/expenses/{id}/cancel` | F-14-1 |
| POST | `/expenses/{id}/confirm` (dépense mensuelle) | F-14-2 |
| GET/POST/PATCH | `/recurring-expenses` | F-14-2 |
| GET | `/expenses/summary?from=&to=` | F-14-4 |
| GET/POST/PATCH | `/stock-items` · GET `/stock-items/{id}/movements` | F-15-1 |
| POST | `/stock-purchases` (dépense + entrée) | F-15-2 |
| POST | `/stock-items/{id}/consumptions` · `/adjustments` | F-15-3 |

### Santé

| Méthode | Chemin | F |
| ------- | ------ | - |
| GET/POST/PATCH | `/health-episodes` · `/{id}/symptoms` · `/{id}/close` | F-16-1 |
| POST | `/treatments` · PATCH `/treatments/{id}` (résultat) | F-16-2 |
| GET/POST | `/vaccinations?status=planned` · POST `/vaccinations/{id}/done` | F-16-3 |
| GET/POST/PATCH | `/health-products` · GET `/health-products/{id}/usage` | F-16-4 |
| GET | `/health/history?targetType=&targetId=` | F-16-6 |

### Pilotage, alertes, fichiers, synchro

| Méthode | Chemin | F |
| ------- | ------ | - |
| GET | `/today` (tâches du jour + chiffres clés, un seul appel) | F-17-1 |
| GET | `/indicators/production?from=&to=&groupBy=` · `/indicators/finance` | F-17-2/3 |
| GET | `/search?q=` | F-17-4 |
| GET | `/reports/{type}.{csv|pdf}?from=&to=` | F-17-5 |
| GET | `/planning/hatch-calendar` · `/planning/capacity` · `/planning/renewal` · POST `/planning/simulate` | F-18 |
| GET | `/alerts?status=OPEN` · POST `/alerts/{id}/done` · `/alerts/{id}/snooze` | F-19-2 |
| POST/DELETE | `/push-subscriptions` | F-19-3 |
| POST | `/files` (multipart, ≤ 5 Mo, images/PDF) · GET `/files/{id}` (URL signée) | — |
| POST | `/sync/batch` (rejeu ordonné de N opérations, réponse par opération) | F-20-2 |
| GET | `/health` · `/ready` | — |

### Abonnements et plateforme

| Méthode | Chemin | F |
| ------- | ------ | - |
| GET | `/subscription` (page de l'élevage) | F-22-1 |
| GET | `/platform/overview` · `/platform/farms?q=&state=&page=` · `/platform/farms/{id}` | F-22-3 |
| POST | `/platform/farms/{id}/renewals` · `/seats` · `/offer` · `/suspend` · `/resume` · `/events/{eventId}/cancel` | F-22-3 |
| GET/PUT | `/platform/settings` | F-22-4 |
| POST | `/platform/farms/{id}/members/{userId}/password-link` | F-22-5 |

Une écriture d'un élevage dont l'abonnement est terminé ou suspendu répond 402.

### Site d'annonces

| Méthode | Chemin | F |
| ------- | ------ | - |
| GET | `/market/config` · `/market/listings` · `/market/listings/{id}` · `/market/photos/{id}` (public) | F-23-1 |
| POST | `/market/listings/{id}/contact` · `/market/listings/{id}/report` · `/market/messages` (public) | F-23-1 |
| POST | `/market/access/code` · `/market/access` (numéro, puis code) | F-23-2 |
| GET/POST | `/market/my-listings` · POST `/market/my-listings/photos` (`X-Advertiser-Token`) | F-23-2, F-23-3 |
| PATCH/POST | `/market/my-listings/{id}` · `/decision` · `/extend` (`X-Advertiser-Token`) | F-23-3 |
| POST | `/auth/market/login` · `/refresh` · `/phone-code` · `/reset-password` (administration) | F-23-5 |
| GET | `/market/session` · `/market/admin/overview?period=week\|month\|year` · `/sellers` · `/payments` · `/payments/history` · `/categories` · `/listings` · `/phones` · `/reports` · `/messages` · `/settings` | F-23-4, F-23-5, F-23-7 |
| POST | `/market/admin/payments/{id}/confirm` · `/refuse` · `/listings/{id}/block` · `/phones/block` · `/phones/unblock` · `/reports/{id}/handle` · `/messages/{id}/handle` · `/categories` · `/categories/order` | F-23-4, F-23-5, F-23-7 |
| PATCH | `/market/admin/settings` | F-23-5 |

L'en-tête `X-Language: ar` donne les messages d'erreur du site d'annonces en arabe et fixe la langue des messages WhatsApp du vendeur (R-PA-13) ; sans lui, tout reste en français.

Les réponses publiques n'ont pas de `meta` : l'auteur d'une annonce est un numéro, qui ne se donne qu'à la demande (R-PA-6).

## 3. Pourquoi un endpoint `/today` et pas GraphQL

L'écran d'accueil agrège des données de 6 modules. Plutôt qu'un schéma GraphQL général, un endpoint **composé côté serveur** (BFF-in-API) renvoie exactement ce que l'écran affiche, en une requête, cachable par le service worker. Même logique pour `/availability/calendar` et `/planning/*`. Voir [ADR 0003](../adr/0003-rest-plutot-que-graphql.md).
