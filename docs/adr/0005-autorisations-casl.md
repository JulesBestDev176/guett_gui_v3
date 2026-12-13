# ADR 0005 — Autorisations CASL, trois rôles fixes

**Statut :** accepté (12/12/2026).

## Contexte
Rôles demandés : un administrateur (gestion des utilisateurs en plus) et des gestionnaires qui peuvent tout faire sauf administrer l'élevage. V2 prévoyait des permissions `ressource.action` éditables.

## Décision
1. **CASL** (`@casl/ability`, `@casl/prisma`) côté API comme seule autorité ; `@casl/angular` côté PWA pour masquer l'interface.
2. Trois rôles **fixes** : `ADMIN`, `MANAGER`, `VIEWER` (matrice dans docs/fonctionnel/07). Pas d'éditeur de permissions en V1.
3. Guard global : toute route déclare une politique (`@CheckPolicies`) ou `@Public` — vérifié par un test.
4. Les règles sont envoyées au client via `GET /me`.

## Conséquences
- Simple à tester (matrice rôle × action × sujet).
- Un rôle supplémentaire (ex. `OPERATOR` sans finances) = quelques lignes dans la fabrique d'abilities.
