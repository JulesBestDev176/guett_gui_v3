# ADR 0007 — Hors ligne : outbox IndexedDB, UUID v7 client, idempotence

**Statut :** accepté (12/12/2026). Remplace V2-0003 (identifiants uniquement serveur).

## Contexte
Saisies au poulailler avec un réseau faible. V2 imposait des identifiants générés par le serveur, ce qui complique les créations hors ligne qui en enchaînent d'autres (ex. épisode puis symptômes).

## Décision
1. Lecture hors ligne : service worker Angular (`freshness`) + cache TanStack Query persisté en IndexedDB.
2. Écriture : **toutes** les mutations passent par un `OutboxService` (Dexie) dès le premier lot ; la file hors ligne est activée en S5 pour une liste fermée d'opérations « de terrain ».
3. Le client génère l'**UUID v7** des ressources créées et une `Idempotency-Key` par opération ; le serveur stocke la réponse et ne réécrit jamais deux fois.
4. Rejeu FIFO via `POST /sync/batch`, chaque opération dans sa propre transaction et par le **même cas d'usage** que l'API.
5. Conflits via `version`/`If-Match` → état « conflit » résolu par l'utilisateur ; échecs métier visibles et corrigeables ; jamais de perte silencieuse.
6. Chargement de couveuse, sortie de poussins, ventes et paiements exigent le réseau en V1.

## Conséquences
- Critère hors ligne testable en e2e (`setOffline`).
- Les codes lisibles (L-GOL-2026-012, C1-012) restent attribués par le serveur ; l'écran affiche « (provisoire) » tant que l'opération n'est pas synchronisée.
