# ADR 0002 — PostgreSQL + Prisma

**Statut :** accepté (12/12/2026).

## Contexte
Le domaine est très relationnel (œuf → collecte → lot → chargement → lot d'élevage → livraison → client) et plein d'invariants de quantité (disponible ≥ 0, capacité, effectifs, soldes) et d'agrégats (taux, bilans, finances). V2 utilisait MongoDB (une base par service).

## Décision
1. **PostgreSQL** (16+) : transactions ACID, contraintes `CHECK`, unicités, **contraintes d'exclusion** (affectations sans chevauchement), vues et requêtes d'agrégation pour les indicateurs.
2. **Prisma** comme ORM (connu du porteur, migrations versionnées, types générés) ; requêtes SQL brutes typées (`$queryRaw` / TypedSQL) pour les vues et indicateurs ; contraintes non exprimables en schéma Prisma ajoutées dans les migrations SQL.
3. Isolement par élevage via une **extension Prisma** qui injecte `farmId`.

## Conséquences
- Les règles d'intégrité critiques sont doublées en base (défense en profondeur).
- Les identifiants sont des UUID v7 (compatibles création hors ligne).
- Alternative écartée : MongoDB (transactions multi-documents possibles mais contraintes et agrégations relationnelles plus coûteuses), TypeORM/MikroORM (moins familiers).
