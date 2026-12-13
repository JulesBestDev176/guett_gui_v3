# ADR 0010 — Races libres et méthode de l'éleveur en paramètres

**Statut :** accepté (12/12/2026).

## Contexte
Le premier jet supposait la race Goliath, des mâles toujours achetés et des femelles toujours gardées, des lots hebdomadaires. L'éleveur précise que ce n'est que **sa méthode actuelle** : il définit ses races (Goliath, Rainbow…), la durée d'un lot peut changer (7 j → 2 j), l'origine des reproducteurs peut évoluer.

## Décision
1. **Aucune race codée ni créée par défaut** : `Breed` est un référentiel de l'élevage avec code court et paramètres (incubation, retournement, maturité, consommation). L'assistant propose des valeurs de départ modifiables.
2. `breed_id` sur toutes les entités de production ; un groupe, un lot d'œufs, un chargement, un lot d'élevage = **une race**. Prix, disponibilités, taux et prévisions sont calculés par race.
3. Méthode de l'éleveur = **paramètres** : durée de lot, durées de conservation, ratio, **préférences d'origine** des mâles/femelles (`PURCHASE`/`IN_HOUSE`/`BOTH`), priorité des œufs à couver (couveuse ou vente). Les préférences orientent les recommandations, n'interdisent aucune saisie.
4. Ventes d'œufs : produits `HATCHING_EGG` (fécondables, âge ≤ conservation) et `TABLE_EGG` (consommation) ; la nature d'une collecte se déduit de la présence d'un mâle actif dans le groupe.

## Conséquences
- Une règle de lint/revue refuse tout littéral de race ou de durée métier dans le code (`'Goliath'`, `7` jours…) hors tests et valeurs de départ de l'assistant.
- Le modèle accepte un élevage multi-races sans migration.
