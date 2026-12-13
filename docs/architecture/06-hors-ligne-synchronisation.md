# Hors connexion et synchronisation

Décision : [ADR 0007](../adr/0007-hors-ligne-outbox.md). Livraison : lecture hors ligne dès S0 (service worker), **file de saisies en S5**, mais **toutes les écritures passent par l'`OutboxService` dès S1** pour ne rien réécrire plus tard.

## 1. Opérations autorisées hors ligne (V1)

| Opération                                   | Hors ligne | Pourquoi                                                    |
| ------------------------------------------- | ---------- | ----------------------------------------------------------- |
| Ponte du jour                               | ✔          | création simple, pas de ressource partagée                 |
| Mirage + retraits d'un chargement           | ✔          | ressource connue ; conflit improbable, contrôlé au rejeu    |
| Éclosions                                   | ✔          | idem                                                        |
| Décès dans un lot                           | ✔          | décrément contrôlé au rejeu (refus si effectif insuffisant) |
| Pesée, consommation d'aliment               | ✔          | création simple                                             |
| Dépense simple (sans stock)                 | ✔          | création simple                                             |
| Notes, symptômes d'un épisode existant      | ✔          | création simple                                             |
| Chargement de couveuse, sortie de poussins  | ✘          | capacité et stock d'œufs partagés                            |
| Commande, réservation, livraison, paiement  | ✘          | disponibilités et argent                                    |
| Paramètres, membres                         | ✘          | sensibles                                                   |

## 2. Fonctionnement

```mermaid
sequenceDiagram
  participant UI as Écran
  participant O as OutboxService (Dexie)
  participant S as SyncService
  participant API as /api/v1/sync/batch
  UI->>O: enqueue(op{id: uuidv7, type, payload, baseVersion?})
  O-->>UI: affichage optimiste + badge « En attente »
  Note over S: online + jeton valide
  S->>API: [op1, op2, …] (ordre FIFO, ≤ 50)
  API-->>S: [{id, status: ok|rejected|conflict, result|problem}]
  S->>O: ok → SYNCED (puis purge 7 j) ; rejected → FAILED ; conflict → CONFLICT
  S->>UI: invalider les requêtes concernées
```

- **Identifiants** : la PWA génère l'`id` (UUID v7) de la ressource créée et l'`Idempotency-Key` de l'opération ; le serveur accepte l'`id` client s'il est un UUID v7 valide et non utilisé (sinon refus).
- **Ordre** : FIFO par élevage ; une opération qui dépend d'une précédente (ex. mirage puis retrait) est envoyée après.
- **Rejeu** : le serveur exécute chaque opération dans **sa propre transaction** via le même cas d'usage que l'API normale (aucune logique dupliquée) et enregistre la réponse sous la clé d'idempotence.
- **Échec métier** (ex. décès > effectif) : statut `FAILED`, message en français, bouton « Corriger » qui rouvre le formulaire prérempli ; l'opération n'est jamais supprimée sans action de l'utilisateur.
- **Conflit** (version périmée sur une mise à jour) : écran de comparaison « votre saisie / donnée actuelle » ; choix explicite.
- **Dates** : la date métier saisie hors ligne est conservée (pas la date de synchronisation) ; `clientCreatedAt` est stocké pour l'audit.
- **Sécurité** : la file est liée à l'utilisateur et à l'élevage ; déconnexion avec opérations en attente → avertissement bloquant.

## 3. Indicateurs visibles

- Pastille globale dans la barre du haut : `Hors ligne · 3 en attente` / `Synchronisation…` / `1 échec`.
- `sync-badge` sur chaque élément créé hors ligne.
- Écran « Synchronisation » : liste des opérations, statut, réessayer, corriger.

## 4. Tests

- Unitaires : `OutboxService` (ordre, rejeu, purge), mapping des réponses.
- Intégration API : rejeu double d'une même clé → une seule écriture ; ordre préservé ; rejet métier isolé (les autres opérations passent).
- E2E Playwright : `context.setOffline(true)` → ponte + décès → `setOffline(false)` → états « Synchronisé », aucun doublon (CA hors ligne).
