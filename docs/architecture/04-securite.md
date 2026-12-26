# Sécurité : authentification, CASL, limitation de débit

## 1. Authentification

| Élément             | Choix                                                                                                    |
| ------------------- | -------------------------------------------------------------------------------------------------------- |
| Identifiant         | e-mail **ou** téléphone (stocké en E.164, saisi au format du pays de l'élevage, ex. `+221…`)                                                          |
| Mot de passe        | ≥ 8 caractères, vérifié contre une liste de mots de passe courants ; haché **argon2id**                  |
| Jeton d'accès       | JWT signé (EdDSA ou HS256 avec secret ≥ 32 o), **15 min**, contient `sub`, `sid` (session) — pas les rôles |
| Jeton de rafraîchissement | opaque (256 bits), stocké **haché**, cookie `httpOnly; Secure; SameSite=Strict; Path=/api/v1/auth`, 30 jours glissants |
| Rotation            | chaque refresh émet un nouveau jeton ; réutilisation d'un ancien jeton ⇒ révocation de toute la famille (vol détecté) |
| Stockage côté PWA   | jeton d'accès **en mémoire** uniquement ; au démarrage, appel `/auth/refresh` silencieux                  |
| Déconnexion         | révoque la famille ; « déconnecter tous mes appareils » révoque toutes les familles                       |
| Membre désactivé    | sessions révoquées immédiatement (R-M-4) ; le guard vérifie l'adhésion à chaque requête (cache 60 s)     |
| Mot de passe oublié | demande par e-mail uniquement ; réponse générique contre l'énumération ; lien à usage unique valable 30 min |
| Hors ligne          | les opérations sont mises en file sans jeton ; elles sont envoyées après un refresh réussi                |

Pourquoi pas Keycloak (V2) : un fournisseur d'identité séparé est lourd pour quelques associés et ralentit le démarrage. L'interface `AuthModule` est isolée : passer à Keycloak/OIDC plus tard ne touche pas les modules métier ([ADR 0004](../adr/0004-auth-integree-multi-elevage.md)).

La demande de récupération ne révèle jamais si l'adresse est associée à un compte. Le jeton de réinitialisation est stocké haché ; sa consommation met à jour le mot de passe et révoque les sessions de rafraîchissement actives dans la même transaction. Les comptes sans adresse e-mail ne peuvent pas utiliser la récupération automatique.

### CSRF

Les appels métier utilisent `Authorization: Bearer` (pas de cookie) → non exposés au CSRF. Le seul cookie sert à `/auth/refresh` et `/auth/logout`, protégés par `SameSite=Strict` **et** un en-tête obligatoire `X-Requested-With: guettgui` (refus sinon).

## 2. Contexte de requête et isolement par élevage

1. `JwtAuthGuard` → utilisateur.
2. `FarmContextGuard` → élevage courant (seul élevage de l'utilisateur, ou `X-Farm-Id` vérifié) + adhésion active + rôle ; stockés dans `nestjs-cls`.
3. **Extension Prisma** `farmScope` : ajoute `farmId` à tout `where` / `data` des modèles métier ; lève une erreur si un modèle métier est interrogé sans contexte. Test de non-fuite avec **deux élevages** dans la suite d'intégration (R-T-1).

## 3. Autorisations avec CASL

### Définition (API)

```ts
// apps/api/src/shared/authz/ability.factory.ts
type Actions = 'manage' | 'read' | 'create' | 'update' | 'cancel' | 'forceCapacity' | 'export';
type Subjects = InferSubjects<PrismaSubjects> | 'Report' | 'FarmExport' | 'DemoData' | 'all';

export function defineAbilityFor(m: { role: Role; userId: string }) {
  const { can, cannot, build } = new AbilityBuilder<AppAbility>(createPrismaAbility);
  switch (m.role) {
    case 'ADMIN':
      can('manage', 'all');
      break;
    case 'MANAGER':
      can('manage', 'all');
      cannot('manage', ['Membership', 'Invitation', 'FarmExport', 'DemoData']);
      cannot(['update', 'manage'], ['Farm', 'FarmSettings']);
      can('read', ['Farm', 'FarmSettings', 'Membership']);
      cannot('forceCapacity', 'IncubationBatch');
      cannot('read', 'AuditLog', { entityType: { in: ['Membership', 'Invitation', 'FarmSettings'] } });
      break;
    case 'VIEWER':
      can('read', 'all');
      can('export', 'Report');
      cannot('read', ['Membership', 'Invitation']);
      // qui a fait quoi : visible par tous sur les objets métier (R-T-10)
      cannot('read', 'AuditLog', { entityType: { in: ['Membership', 'Invitation', 'FarmSettings'] } });
      break;
  }
  return build();
}
```

### Application

- Décorateur `@CheckPolicies((a) => a.can('create', 'IncubationBatch'))` + `PoliciesGuard` global : **aucune route sans politique** (un test parcourt toutes les routes et échoue si une route n'a ni `@CheckPolicies` ni `@Public`).
- Règles conditionnelles (ex. journal filtré) appliquées en base avec `accessibleBy(ability).AuditLog`.
- Les règles sont sérialisées dans `GET /me` (`ability.rules`) ; Angular reconstruit l'ability (`@casl/angular`, pipe `ableTo` / directive) **uniquement pour masquer** les boutons. Le serveur reste la seule autorité.
- Matrice fonctionnelle : [07-roles-et-permissions.md](../fonctionnel/07-roles-et-permissions.md). Tests : une table `rôle × action × sujet → attendu` générée depuis cette matrice.

## 4. Limitation de débit (`@nestjs/throttler`)

| Profil (nommé)  | Cible                                       | Limite                  | Clé              |
| --------------- | ------------------------------------------- | ----------------------- | ---------------- |
| `default`       | toute l'API                                  | 300 req / 60 s          | utilisateur, sinon IP |
| `burst`         | toute l'API                                 | 20 req / 1 s            | utilisateur ou IP |
| `auth-login`    | `/auth/login`                               | 5 / 60 s et 20 / 15 min | IP + identifiant |
| `auth-sensitive`| `/auth/register`, `/password/*`, `/invitations/*/accept` | 3 / 15 min  | IP               |
| `sync`          | `/sync/batch`                               | 30 / 60 s (≤ 50 opérations par appel) | utilisateur |
| `reports`       | `/reports/*`                                | 10 / 60 s               | utilisateur      |
| `files`         | `POST /files`                               | 30 / 60 s               | utilisateur      |

- `ThrottlerGuard` personnalisé : `getTracker()` = `userId` si connecté, sinon IP (`trust proxy` configuré pour lire `X-Forwarded-For` du seul reverse proxy). Derrière le tunnel Cloudflare, cette IP est une adresse interne commune à tous : l'adresse du visiteur vient alors de `CF-Connecting-IP`, qui n'est jamais cru sur une demande arrivée directement d'Internet.
- Un jeton de session déjà remplacé et rejoué plus de 10 secondes après ferme toute la famille (SEC-11).
- Réponse `429` avec `Retry-After` ; la PWA affiche « Trop de tentatives, réessayez dans N s ».
- Stockage mémoire en V1 ; `@nest-lab/throttler-storage-redis` si plusieurs instances.
- En complément : blocage progressif du compte après 10 échecs (délai exponentiel, pas de verrouillage définitif pour éviter le déni de service).

## 5. Protection générale

| Sujet           | Mesure                                                                                             |
| --------------- | -------------------------------------------------------------------------------------------------- |
| En-têtes        | `helmet` (CSP stricte pour la PWA : `default-src 'self'`, images `self data: blob:`), HSTS         |
| CORS            | désactivé en production (même origine) ; liste blanche en dev                                      |
| Validation      | Zod strict (`.strict()` : champs inconnus refusés), tailles max des chaînes, `ParseUUIDPipe`       |
| Corps           | limite 1 Mo JSON ; fichiers 5 Mo, types MIME vérifiés par signature, images ré-encodées (sharp)    |
| Fichiers        | servis par URL signée à durée courte, jamais publics                                               |
| Secrets         | variables d'environnement, jamais dans le dépôt ; `.env.example` sans valeurs                      |
| Journal         | `AuditInterceptor` + écriture explicite dans les cas d'usage (avant/après, motif) ; table append-only (droits SQL : pas d'`UPDATE/DELETE` pour l'utilisateur applicatif) |
| Logs            | pas de mots de passe, jetons ni numéros complets dans les logs (masquage pino)                     |
| Dépendances     | `npm audit` en CI, Renovate                                                                        |
| Données perso   | clients : nom + téléphone + zone seulement (minimisation) ; export/suppression d'un client sur demande (anonymisation, ventes conservées) |
| Sauvegardes     | `pg_dump` quotidien chiffré (age/GPG) hors serveur, rétention 30 j, test de restauration mensuel  |
