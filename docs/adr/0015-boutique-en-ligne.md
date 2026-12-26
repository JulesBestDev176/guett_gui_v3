# ADR 0015 — Boutique en ligne

**Statut :** remplacé en partie par l'[ADR 0016](0016-site-d-annonces.md) (26/12/2026). Restent valables les points 1, 4, 7 et 8 ; il n'y a plus de comptes, de paniers ni de commandes.

## Contexte
Les éleveurs veulent vendre en ligne, avec ou sans l'application de gestion. Les clients cherchent parmi toutes les fermes et commandent chez plusieurs d'entre elles. Le site est public, pour ordinateur et téléphone, et partage le serveur de l'application.

## Décision
1. **Même API, même base, même image web.** Le module `market` s'ajoute au monolithe. Le site (`apps/market`, Angular) est servi par le conteneur de l'application : à la racine d'un domaine à lui quand `MARKET_HOST` est réglé, sous `/marche/` sinon. Ce n'est pas une PWA : ni manifeste, ni service worker, et celui de l'application ignore ce chemin.
2. **Lecture publique entre élevages.** Le catalogue est la seule exception à « une requête métier, un `farmId` ». Il ne lit que les tables de la boutique, et ses réponses n'ont pas de `meta`. Les écritures d'un éleveur gardent leur `farmId`.
3. **Un seul compte.** Un acheteur est un utilisateur sans élevage. Ouvrir une boutique crée au besoin un élevage `market_only`, sans consommer l'essai de l'application.
4. **Une boutique par pays.** `MARKET_COUNTRY` fixe la devise, les régions, les moyens de paiement et l'indicatif depuis le profil pays (ADR 0012).
5. **Paiement à la réception.** Pas de paiement en ligne. Le premier moyen du profil pays est accepté partout, pour qu'un panier de plusieurs fermes se règle toujours.
6. **Commandes en ligne et ventes de l'application séparées.** L'application propose ses lots prêts en annonces ; une vente en ligne ne modifie pas les effectifs de l'élevage.
7. **Photos dans PostgreSQL**, réduites par le navigateur (moins de 700 Ko) et servies avec un cache permanent. Elles suivent la sauvegarde de la base.
8. **Codes WhatsApp par Relayio**, derrière `WhatsAppService`. Sans clé, un compte s'ouvre sans code. Le code est haché et n'apparaît pas dans les journaux.
9. **L'administration de la boutique est en ligne**, à la différence du tableau de bord des abonnements (ADR 0014) : contrôler une boutique ne donne accès ni aux abonnements ni aux mots de passe. Les comptes restent ceux de `PLATFORM_ADMINS`.

## Conséquences
- Le stock d'une annonce et l'effectif d'un lot peuvent diverger : l'éleveur corrige l'un des deux à la main.
- La base grossit avec les photos. Au-delà de quelques gigaoctets, les déplacer vers un stockage d'objets ne change que `/market/photos/{id}`.
- Si Relayio est en panne, personne ne peut créer de compte par téléphone ; commander sans compte reste possible.
- Les textes légaux du site doivent être relus par un juriste.
