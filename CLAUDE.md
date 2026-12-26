# Ngunu gui V3 — consignes pour générer le code

- **Source de vérité** : `docs/`. Avant une tâche, lire sa ligne dans `docs/plan/TASKS.md`, puis les F/UC/R/C/SEC… qu'elle cite. Règles métier `R-…` : `docs/fonctionnel/02-regles-metier.md` ; conventions `C-…` : `docs/conventions/CONVENTIONS.md` ; exigences : `docs/qualite/EXIGENCES-NON-FONCTIONNELLES.md` ; tests : `docs/qualite/STRATEGIE-DE-TESTS.md`.
- **Nommage** : code en anglais selon `docs/fonctionnel/GLOSSAIRE.md` ; interface et docs en français. Un terme absent du glossaire y est ajouté avant d'être codé.
- **Architecture** : monolithe modulaire NestJS (`apps/api/src/modules/<ctx>/{api,application,domain,infrastructure,events}`), PWA Angular (`apps/web/src/app/features/<feature>/{data-access,pages,ui}`), calculs purs dans `libs/domain`, schémas Zod dans `libs/contracts`. Pas d'accès aux tables d'un autre module.
- **Rien en dur** : aucune race (« Goliath »), durée de lot, durée de conservation, ratio ou origine de reproducteur dans le code — ce sont des paramètres (ADR 0010). Rien de propre au pays non plus : devise, fuseau, indicatif, moyens de paiement, langue viennent du profil pays de l'élevage, Sénégal par défaut (ADR 0012). Temps via `Clock`, argent via `Money`/`roundMoney`, textes via Transloco.
- **Qui a fait quoi** : toute ressource renvoie `meta` (auteurs) ; toute fiche/liste affiche `audit-meta` (ADR 0011).
- **Interdits** : suppression physique de données métier ; taux affiché à 0 % faute de données ; dose de médicament calculée ; prévision non marquée `kind: 'forecast'` ; route API sans `@CheckPolicies` ou `@Public` ; `POST` sans `Idempotency-Key` ; requête métier sans `farmId`.
- **Quantités partagées** (stock d'œufs, capacité, effectifs, stocks) : décrément par écriture conditionnelle dans la transaction, jamais lire-puis-écrire.
- **Tests** : chaque règle `R-…` a un test dont le nom contient son identifiant ; intégration sur PostgreSQL réel (Testcontainers) ; e2e Playwright en viewport mobile.
- **Fini** = lint + typecheck + tests + build verts, e2e de l'UC vert, docs à jour ; cocher la tâche dans le même commit.
- **Commits** : Conventional Commits en français.
- **Montants** : entiers dans la plus petite unité de la devise de l'élevage (FCFA par défaut). **Dates métier** : jour local de l'élevage (`Africa/Dakar` par défaut).
- **Fini** = cocher la [checklist « fini »](docs/qualite/CHECKLISTS.md) ; chaque lot se clôt par sa tâche `T*.V`.
