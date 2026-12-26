# Conventions de programmation

Règles **obligatoires** pour tout le code de Ngunu gui. Chaque règle a un identifiant `C-<domaine>-<n>` citable en revue. Une règle « (lint) » est vérifiée automatiquement en CI ; les autres le sont en revue ([checklist de revue](../qualite/CHECKLISTS.md#2-revue-de-code)). Déroger à une règle exige un commentaire `// DEROGATION C-xx-n : raison` et l'accord en revue.

## 1. Généralités

| ID | Règle |
| -- | ----- |
| C-G-1 | TypeScript `strict: true`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride` (lint/tsc). |
| C-G-2 | Pas de `any` (lint `no-explicit-any` en erreur), pas de `as` non justifié, pas de `!` non nul sauf invariant commenté. |
| C-G-3 | Pas d'`enum` TypeScript : unions de chaînes `as const` dans `libs/contracts` (alignées sur les enums Prisma). |
| C-G-4 | Code en **anglais** selon le [glossaire](../fonctionnel/GLOSSAIRE.md) ; commentaires en français autorisés ; interface en clés de traduction (C-L-1). |
| C-G-5 | Fichiers en `kebab-case` ; classes `PascalCase` ; fonctions/variables `camelCase` ; constantes `UPPER_SNAKE` ; suffixes : `.use-case.ts`, `.controller.ts`, `.repository.ts`, `.facade.ts`, `.page.ts`, `.component.ts`, `.store.ts`, `.api.ts`, `.spec.ts`. |
| C-G-6 | Une fonction fait une chose ; ≤ 40 lignes visées, complexité cyclomatique ≤ 10 (lint `complexity`). |
| C-G-7 | Aucune valeur métier en dur : race, durées (7 j, J21…), ratio, devise, fuseau, indicatif, moyens de paiement viennent des paramètres (R-T-11, R-T-12) — script CI de détection. |
| C-G-8 | Pas de code mort, pas de `console.log` (lint), pas de `TODO` sans identifiant de tâche (`TODO(T2.3)`). |
| C-G-9 | Imports : alias Nx (`@guettgui/domain`, `@guettgui/contracts`), pas de chemins relatifs qui remontent hors du projet ; ordre trié (lint `import/order`) ; frontières Nx respectées (lint `enforce-module-boundaries`). |
| C-G-10 | Prettier fait foi (largeur 100, guillemets simples, virgules finales) ; aucun débat de style en revue. |
| C-G-11 | Dépendances : version épinglée (`save-exact`), licence compatible (MIT/Apache/BSD/ISC), justification dans la PR pour toute nouvelle dépendance de production. |

## 2. Domaine (`libs/domain`)

| ID | Règle |
| -- | ----- |
| C-D-1 | Fonctions **pures** uniquement : pas d'E/S, pas de `Date.now()`/`new Date()` sans paramètre, pas de dépendance Angular/Nest/Prisma (lint frontières). |
| C-D-2 | Le temps est passé en paramètre (`today: LocalDate`, `tz`) ou par une `Clock` ; types `LocalDate` (`YYYY-MM-DD`) distincts des `Instant` (UTC). |
| C-D-3 | L'argent est un type de marque `Money = { amountMinor: number; currency: CurrencyCode }` ; opérations via `addMoney`, `multiplyMoney`, `roundMoney` ; additions de devises différentes = erreur. |
| C-D-4 | Les quantités sont des entiers non négatifs vérifiés (`assertNonNegativeInt`). |
| C-D-5 | Chaque règle `R-…` implémentée ici a son test, nommé `R-x-n …` (ex. `it('R-P-6 refuse un œuf de 8 jours')`). |
| C-D-6 | Une prévision renvoie toujours `{ kind: 'forecast', value, period, assumptions, reliability, computedAt }`. |
| C-D-7 | Un indicateur renvoie `{ value: number | null, numerator, denominator, reason? }` ; jamais `0` à la place de `null`. |

## 3. API NestJS

| ID | Règle |
| -- | ----- |
| C-A-1 | Structure par module : `api/` (controllers, mappers), `application/` (un cas d'usage par fichier, méthode `execute`), `domain/`, `infrastructure/` (repositories Prisma), `events/`. |
| C-A-2 | Un controller ne contient **aucune** logique métier : validation (Zod) → cas d'usage → mapping de réponse. |
| C-A-3 | Toute route a `@CheckPolicies(...)` ou `@Public()` (test automatique) et un profil throttler si différent du défaut. |
| C-A-4 | Tout `POST` exige `Idempotency-Key` ; tout `PATCH`/action sur ressource versionnée exige `If-Match`. |
| C-A-5 | Les entrées sont validées par les schémas `libs/contracts` en mode `.strict()` (champs inconnus refusés : pas d'assignation de masse). |
| C-A-6 | Les erreurs métier sont des classes `DomainError(code, details)` traduites en `problem+json` par un filtre unique ; jamais de `throw new Error('texte')` exposé au client ; jamais de stack en production. |
| C-A-7 | Un cas d'usage qui écrit s'exécute dans **une** transaction (`@Transactional()`), écrit le journal d'audit dans la même transaction et émet ses événements **après commit**. |
| C-A-8 | Les décréments de quantités partagées utilisent l'écriture conditionnelle (`updateMany … where qty >= n`) ; 0 ligne modifiée ⇒ `INSUFFICIENT_AVAILABLE` / `CAPACITY_EXCEEDED`. Interdit : lire puis écrire sans verrou. |
| C-A-9 | Un module n'importe pas les repositories d'un autre : il utilise sa **façade** exportée (lint `no-restricted-imports` par module). |
| C-A-10 | Toute ressource renvoyée contient `meta` (auteurs, dates, version) — R-T-10. |
| C-A-11 | Pagination obligatoire sur les listes (max 100) ; pas de liste non bornée. |
| C-A-12 | Logs via `Logger` pino uniquement, JSON, avec `requestId`, sans données personnelles (téléphone masqué `+221 77 *** ** 67`), sans secret, sans corps de requête d'auth. D'une demande, seuls restent l'identifiant, la méthode, le chemin sans recherche, le navigateur, le statut et la durée (`core/request-log.ts`). |
| C-A-13 | Configuration lue **une seule fois** et validée au démarrage (`ConfigModule` + Zod) ; le service refuse de démarrer si une variable manque. |
| C-A-14 | Jobs planifiés : idempotents, verrou consultatif, `job_runs` tracé, temps lu via `Clock`. |

## 4. Base de données (Prisma / PostgreSQL)

| ID | Règle |
| -- | ----- |
| C-B-1 | Tables `snake_case` pluriel, colonnes `snake_case` (`@@map`/`@map`), modèles Prisma `PascalCase` singulier. |
| C-B-2 | Toute table métier : `id uuid` (v7), `farm_id`, `created_at/by`, `updated_at/by`, `version` ; index composite commençant par `farm_id`. |
| C-B-3 | Toute colonne de quantité/montant : `CHECK (>= 0)` dans la migration SQL. |
| C-B-4 | Migrations **uniquement** via `prisma migrate dev` puis revue du SQL ; jamais `db push` hors local ; jamais modifier une migration déjà fusionnée. |
| C-B-5 | Migrations **rétrocompatibles** (expand → migrate → contract) : ajouter une colonne nullable, déployer, remplir, puis rendre obligatoire dans une migration suivante ; jamais renommer/supprimer une colonne utilisée par la version en production. |
| C-B-6 | Pas de requête N+1 : `include`/`select` explicites ; toute requête de liste a son index (vérifié par `EXPLAIN` dans la PR si nouvelle requête lourde). |
| C-B-7 | SQL brut seulement via `$queryRaw` paramétré (jamais de concaténation de chaînes) ou TypedSQL. |
| C-B-8 | Pas de suppression physique de données métier (R-T-3) ; l'utilisateur SQL applicatif n'a pas `DELETE`/`UPDATE` sur `audit_logs`. |
| C-B-9 | Seeds idempotents (`upsert`), séparés : référence (pays, devises) / valeurs de départ d'élevage / données d'exemple (`is_demo`). |

## 5. Frontend Angular

| ID | Règle |
| -- | ----- |
| C-F-1 | Composants **standalone**, `ChangeDetectionStrategy.OnPush`, application **zoneless** ; `input()`, `output()`, `model()` signals ; contrôle de flux `@if/@for/@switch` (`track` obligatoire). |
| C-F-2 | Structure `features/<f>/{data-access,pages,ui}` ; une feature n'importe pas une autre (lint) ; `ui/` sans injection de service de données. |
| C-F-3 | Données serveur uniquement via TanStack Query (`injectQuery`/`injectMutation`) et les clés de `query-keys.ts` ; mutations via `OutboxService`. |
| C-F-4 | Pas de `subscribe` manuel sans `takeUntilDestroyed` ; préférer signals et `toSignal`. |
| C-F-5 | Formulaires : Reactive Forms typés, validateurs issus des schémas Zod ; message d'erreur sous chaque champ ; bouton désactivé pendant l'envoi (anti double-clic). |
| C-F-6 | Toute chaîne visible passe par Transloco (C-L-1) ; montants via le pipe `money`, dates via `localDate`, âges via `age`, quantités via `qty` (unité toujours affichée). |
| C-F-7 | Chaque page gère ses 5 états : chargement (squelette), vide (avec action), erreur (réessayer), accès refusé, hors ligne. |
| C-F-8 | Visibilité par droits uniquement via la directive `*ableTo` ; jamais de test de rôle en dur (`role === 'ADMIN'`). |
| C-F-9 | Chaque fiche et ligne de liste métier affiche `audit-meta` (R-T-10). |
| C-F-10 | Accessibilité : éléments natifs (`button`, `a`, `label for`), `aria-label` sur boutons-icônes, cibles ≥ 44 px, focus visible, pas d'info par la seule couleur ; test axe en e2e. |
| C-F-11 | Performance : routes lazy, `@defer` pour graphiques et sections lourdes, `NgOptimizedImage`, pas de bibliothèque > 30 ko gzip sans accord ; budgets `angular.json` bloquants. |
| C-F-12 | Sécurité : pas de `innerHTML`/`bypassSecurityTrust*` (lint), jeton d'accès en mémoire seulement, rien de sensible dans `localStorage`. |
| C-F-13 | Styles : classes Tailwind et jetons du design system ; pas de couleur hexadécimale en dur dans les composants. |

## 6. Localisation

| ID | Règle |
| -- | ----- |
| C-L-1 | Aucune chaîne d'interface en dur : `tr('pages.ecran.element')`, jamais dans une constante de module ; un pluriel passe `count`. Chaque clé existe en français et en arabe, chaque texte du serveur affiché passe par `serverText`. Classes logiques (`ms-`, `pe-`, `start-`, `text-start`) plutôt que gauche/droite. |
| C-L-2 | Aucune devise, fuseau, indicatif, format de date ou moyen de paiement en dur (architecture/09). |
| C-L-3 | Formatage par `Intl` avec la locale de l'élevage ; dates métier via `Clock`/`libs/domain/time`. |
| C-L-4 | Téléphones : E.164 en base, `libphonenumber-js` pour la saisie et l'affichage. |

## 7. Tests

| ID | Règle |
| -- | ----- |
| C-T-1 | Toute règle `R-…` a au moins un test portant son identifiant dans son nom ; script CI qui vérifie que chaque `R-…` du document 02 apparaît dans un test. |
| C-T-2 | Tests déterministes : `Clock` figée, UUID/générateurs injectés, pas de `sleep`, pas de dépendance à l'ordre. |
| C-T-3 | Intégration API sur **PostgreSQL réel** (Testcontainers), base réinitialisée par fichier ; jamais de mock de Prisma pour tester une règle de données. |
| C-T-4 | Chaque correction de bogue commence par un test qui échoue. |
| C-T-5 | Seuils de couverture bloquants : `libs/domain` 95 % lignes / 90 % branches ; `apps/api` 80 % ; `apps/web` 60 % (composants `shared/ui` 80 %). |
| C-T-6 | Données de test via fabriques (`buildEggCollection({...})`), jamais de copie de données réelles de clients. |

## 8. Git et livraison

| ID | Règle |
| -- | ----- |
| C-V-1 | Branches : `main` (production, protégée), `develop` (recette), `feat/T2.3-chargement`, `fix/…`, `chore/…`. |
| C-V-2 | Conventional Commits en français : `feat(hatchery): chargement FIFO (T2.3)` ; commitlint en hook. |
| C-V-3 | PR obligatoire vers `develop`/`main`, CI verte, 1 revue (ou auto-revue avec checklist si développeur seul), squash merge. |
| C-V-4 | Une PR = une tâche (ou une sous-partie cohérente), < 600 lignes modifiées hors fichiers générés. |
| C-V-5 | Versionnage sémantique de l'application (`v1.4.0`), tag sur `main`, `CHANGELOG.md` généré depuis les commits ; la version est affichée dans Paramètres › À propos. |
| C-V-6 | Jamais de secret dans le dépôt (gitleaks en hook et en CI) ; `.env` ignoré, `.env.example` à jour. |
| C-V-7 | Documentation mise à jour dans la même PR (glossaire, API, règles, ADR si décision). |

## 9. Sécurité (règles de code)

| ID | Règle |
| -- | ----- |
| C-S-1 | Toute requête métier passe par le contexte d'élevage (extension `farmScope`) ; aucun `farmId` accepté depuis le corps de requête. |
| C-S-2 | Identifiants dans les URL : UUID validés (`ParseUUIDPipe`) ; un objet d'un autre élevage répond **404** (pas 403, pour ne rien révéler). |
| C-S-3 | Mots de passe : argon2id (paramètres OWASP), jamais journalisés ; comparaison de jetons en temps constant. |
| C-S-4 | Messages d'authentification génériques (« identifiant ou mot de passe incorrect ») ; « mot de passe oublié » répond toujours pareil (pas d'énumération de comptes). |
| C-S-5 | Fichiers : type vérifié par signature, taille limitée, nom régénéré, images ré-encodées (suppression EXIF/GPS), servis par URL signée. |
| C-S-6 | Aucune donnée personnelle ou secret dans les URL, les logs, les notifications push, les messages d'erreur. |
| C-S-7 | Toute sortie générée (PDF, CSV) échappe les champs saisis (CSV : neutraliser `=`, `+`, `-`, `@` en début de cellule — injection de formules). |
