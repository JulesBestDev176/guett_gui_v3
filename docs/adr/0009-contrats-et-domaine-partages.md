# ADR 0009 — Contrats Zod et règles pures partagés front/back

**Statut :** accepté (12/12/2026).

## Contexte
Le front doit prévisualiser (âge des œufs, échéances J7/J21/J24, tranche de prix d'un lot, contrôle de capacité) instantanément et hors ligne, avec exactement les mêmes règles que le serveur. V2 avait dû dupliquer des règles dans un adaptateur de démonstration.

## Décision
1. `libs/domain` : fonctions **pures** TypeScript sans dépendance de framework (dates via `date-fns`/`@date-fns/tz` uniquement) : calendriers, âges, validité, tranches, indicateurs, prévisions, consanguinité.
2. `libs/contracts` : schémas **Zod** des requêtes/réponses, enums, codes d'erreur ; utilisés par `nestjs-zod` (validation + OpenAPI) et par Angular (types + validateurs de formulaires).
3. Le serveur reste l'autorité : le front prévisualise, le serveur valide et décide.

## Conséquences
- Une règle = une implémentation = un test.
- Un changement de contrat casse la compilation des deux côtés (détection précoce).
