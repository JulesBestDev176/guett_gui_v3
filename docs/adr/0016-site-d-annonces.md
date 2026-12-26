# ADR 0016 — Site d'annonces sans compte

**Statut :** accepté (26/12/2026). Remplace en partie l'[ADR 0015](0015-boutique-en-ligne.md).

## Contexte
Ouvrir une boutique, tenir un stock et suivre des commandes demandait trop aux vendeurs. Ils veulent publier une annonce avec leur numéro WhatsApp et être appelés. La plateforme gagne de l'argent sur la durée de publication.

## Décision
1. **Une annonce, un numéro, pas de compte.** Le numéro est prouvé par un code WhatsApp. Un jeton signé de 24 heures, avec une clé distincte de celle des sessions, donne accès aux seules annonces de ce numéro (R-PA-1).
2. **La durée se paie, la vente non.** Le prix d'un mois, les durées et les remises sont des réglages. L'acheteur et le vendeur s'arrangent hors du site.
3. **Paiement confirmé à la main.** Le vendeur paie sur le numéro de la plateforme avec sa référence, et l'administration confirme. Un paiement automatique pourra confirmer le même `AdPayment` sans changer le reste.
4. **L'état se calcule depuis les dates.** Aucune tâche n'éteint les annonces ; une annonce finit même si le serveur était arrêté (R-PA-4).
5. **Le numéro n'est jamais dans une page ni dans une liste.** Il se demande annonce par annonce, avec une limite de débit, contre la récolte de numéros (R-PA-6).
6. **Hors des élevages.** Ces tables n'ont pas de `farmId` : une annonce appartient à un numéro. L'auteur affiché est « Annonceur », ou un membre de la plateforme.
7. **Chemins sans « ads ».** L'API dit `listings`, car les bloqueurs de publicité coupent les adresses qui contiennent « ads ».
8. **Les tables de la boutique restent en base, sans être lues.** Rien n'est effacé ; une migration pourra les retirer quand l'historique n'aura plus d'intérêt.

9. **Le site a son nom et son logo : « Daaral Bi »**, « le lieu où l'on vend les bêtes » en wolof. L'application de gestion reste « Ngunu gui ». Le nom est dans `MARKET_NAME` (messages) et `site.name` (textes du site) ; le logo, fourni par le propriétaire, dans `apps/market/public/logo.png`, et son emblème seul dans `icon.png` pour l'onglet.

## Conséquences
- Quelqu'un doit regarder les paiements chaque jour : une annonce attend tant que personne ne confirme.
- Si WhatsApp est en panne, on publie encore, mais « Mes annonces » est fermé et le numéro se vérifie par téléphone.
- L'application de gestion et le site n'échangent plus de données ; ils partagent le serveur, le pays et les comptes de la plateforme.
- Les conditions et la page de vie privée doivent être relues par un juriste.
