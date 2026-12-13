# ADR 0011 — Qui a fait quoi : traçabilité visible dans toutes les vues

**Statut :** accepté (12/12/2026).

## Contexte
Plusieurs associés saisissent, vendent et encaissent. L'éleveur veut **toujours voir dans la vue** qui a ajouté, modifié, vendu, livré ou encaissé quoi. Un journal consultable seulement par l'administrateur ne suffit pas.

## Décision
1. Colonnes `created_by/at`, `updated_by/at` sur toutes les tables métier, remplies automatiquement depuis le contexte de requête ; colonnes d'acteur explicites pour les actions clés (`loaded_by`, `taken_by`, `delivered_by`, `received_by`, `paid_by_user_id`, `done_by`…).
2. Toute réponse API porte un bloc `meta` avec les noms des auteurs ; les listes se filtrent par membre.
3. Composants Angular obligatoires : `audit-meta` sur chaque fiche et ligne, `actor-chip` pour les actions clés, onglet `history-tab`, fil `activity-feed` sur l'accueil.
4. Lecture de l'historique des objets métier ouverte à **tous** les membres (y compris Lecteur) ; seuls les changements de membres et de paramètres restent réservés à l'administrateur.
5. Rapport « par membre » : commandes prises, livraisons, encaissements, dépenses payées.

## Conséquences
- Transparence entre associés et suivi de l'argent détenu par chacun.
- Un test e2e vérifie la présence de l'auteur sur les écrans principaux ; un test API vérifie `meta` sur toutes les ressources.
