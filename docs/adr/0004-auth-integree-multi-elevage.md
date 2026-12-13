# ADR 0004 — Authentification intégrée, multi-élevage par adhésion

**Statut :** accepté (12/12/2026). Remplace V2-0002 et l'usage de Keycloak.

## Contexte
Plusieurs associés partagent un élevage ; un administrateur gère les membres. V2 utilisait Keycloak + BFF à sessions et un élevage unique créé par script.

## Décision
1. Auth dans l'API : identifiant e-mail ou téléphone, mot de passe argon2id, **JWT d'accès 15 min en mémoire** + **refresh token rotatif** (cookie httpOnly, SameSite=Strict, détection de réutilisation).
2. Modèle **User ↔ Membership(rôle) ↔ Farm** : un utilisateur peut appartenir à plusieurs élevages ; l'UI n'affiche le sélecteur que s'il y en a plusieurs.
3. Création de l'élevage par l'inscription du premier administrateur (assistant), invitations par lien à usage unique partageable sur WhatsApp.
4. Toutes les tables métier portent `farm_id` (conservé de V2).

## Conséquences
- Démarrage rapide, aucun service d'identité à opérer.
- Le module `identity` est isolé : migration possible vers OIDC/Keycloak sans toucher au métier.
- Pas de SMS (coût) : réinitialisation par e-mail ou par l'administrateur.
