# ADR 0014 — Abonnement par élevage, renouvelé à la main

**Statut :** accepté (26/12/2026).

## Contexte
L'application s'ouvre à d'autres élevages. L'administrateur de la plateforme encaisse lui-même (espèces, Wave…), fixe les tarifs et renouvelle à la main. Il n'y a pas de paiement en ligne.

## Décision
1. **Un abonnement par élevage, un seul total.** Prix d'un mois = base + prix par collaborateur × places. Tous les comptes actifs comptent, propriétaire et lecteurs compris. Une remise peut suivre la durée.
2. **L'état se déduit des dates** (`subscriptionStatus`, `libs/domain`) : aucune tâche planifiée. Essai, actif, à renouveler (délai), terminé, offert, suspendu.
3. **Terminé ou suspendu = consultation seulement.** Un garde unique refuse les écritures (402 `SUBSCRIPTION_INACTIVE`). Rien n'est effacé et la file hors ligne attend le renouvellement.
4. **Tarifs, durées, essai et délais sont des réglages en base**, par devise. Un renouvellement fige son montant.
5. **Les opérations ne s'effacent pas** : la dernière s'annule avec un motif et rend l'état d'avant.
6. **L'administrateur de la plateforme n'est pas un rôle d'élevage.** Il est désigné par `PLATFORM_ADMINS` (comptes déjà inscrits) sur le serveur. Ses routes (`/platform`) ne renvoient ni ventes, ni argent, ni clients d'un élevage.
7. **Le tableau de bord (`apps/admin`) est une application Angular séparée et non déployée.** Elle tourne sur l'ordinateur de l'administrateur ; un relais local l'unit à l'API en ligne, sans ouvrir le CORS.
8. **Les élevages déjà inscrits sont offerts**, sans date de fin.

## Conséquences
- Un compte de plateforme volé donne accès à tous les abonnements et aux liens de mot de passe : mot de passe fort, liste courte.
- Le lien de mot de passe créé à la main ouvre un compte : il est noté dans le journal de l'élevage.
- Un paiement en ligne pourra s'ajouter en appelant le même renouvellement.
