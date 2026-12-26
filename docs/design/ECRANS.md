# Inventaire des écrans (mobile d'abord)

Chaque écran prévoit ses états : **chargement**, **vide** (avec l'action pour commencer), **erreur**, **accès refusé**, **hors ligne**.

**Qui a fait quoi (R-T-10)** : chaque ligne de liste porte l'auteur (avatar + prénom) et la date ; chaque fiche a en tête « Ajouté par … · Modifié par … », les acteurs clés (vendu, livré, encaissé, payé, retourné par) et un onglet **Historique**. Toutes les listes ont un filtre « Membre ».

**Race** : partout où il y a de la production (œufs, couveuses, lots, ventes, indicateurs), un sélecteur de race en tête (« Toutes » par défaut, masqué s'il n'y a qu'une race) et une pastille de race sur chaque élément. Les routes sont celles d'Angular (`apps/web`).

## Navigation

```
┌──────────────────────────────────────────┐
│ Ventes                          🔔 (M)   │  titre, alertes, menu (envoi des saisies s'il en reste)
│        décor animé, l'éleveur marche     │
│   (2)┈┈┈┈(87)┈┈┈┈(13)┈┈┈┈(15)            │  quatre étapes en œuf : le panneau change
├──────────────────────────────────────────┤
│                 contenu                  │
├──────────────────────────────────────────┤
│ Accueil  Élevage  (Assistant) Ventes Argent │  barre basse ; l'œuf central ouvre l'assistant
└──────────────────────────────────────────┘
```

- **Accueil** : la tâche la plus urgente dans une carte à encoche qui défile (30 s, pause possible), « Noter » (ponte, commande, dépense, décès, problème), la suite, l'état de l'élevage, l'équipe.
- **Élevage** : cheptel, œufs, couveuses, poussins, puis lots, santé et stocks. **Ventes** : commandes, œufs, poussins, poulets. **Argent** : le mois, les dépenses, qui doit, la caisse.
- **Assistant** (`/assistant`) : écoute ou lit une phrase en français ou en wolof, pose les questions qui manquent (réponses à toucher ou à dire), relit, et n'enregistre qu'après confirmation. Actions et réponses : ADR 0013.
- **Menu** (avatar) : associés, qui a fait quoi, races, réglages, envoi des saisies, déconnexion.

## Écrans

| Route | Écran | Contenu principal | UC | Lot |
| ----- | ----- | ----------------- | -- | --- |
| `/connexion`, `/inscription`, `/invitation/:token`, `/mot-de-passe` | Accès | formulaires courts, logo | UC-01, UC-02 | S0 |
| `/bienvenue` | Bienvenue | quatre étapes, l'éleveur marche de l'une à l'autre ; seulement à la première visite | UC-01 | S0 |
| `/assistant` | Assistant | globe de points, choix français ou wolof, voix ou texte, questions courtes, confirmation avant d'enregistrer | F-21-6 | S6 |
| `/demarrage` | Situation initiale | assistant 5 étapes (races, reproducteurs, groupes, couveuses, lots) | UC-03, UC-26 | S1 |
| `/` | **Aujourd'hui** | nombre de choses à faire et progression ; la tâche la plus urgente en jaune avec son action ; les suivantes ; chiffres clés (œufs en stock, places libres, poussins, à encaisser) ; saisies de l'équipe | UC-14, UC-27 | S2 |
| `/elevage` | **Élevage** | le parcours du vivant : reproducteurs, œufs, couveuses, lots, puis santé et stocks | — | S2 |
| `/oeufs` | Œufs | ponte des derniers jours par race, stock par collecte avec `egg-age-badge` et nature (fécondable / non fécondé), lots en cours | UC-05, UC-06 | S1 |
| `/oeufs/ponte` (sheet) | Saisie ponte | date, groupe, `numeric-stepper` collectés, « Des œufs abîmés ? » replié | UC-05 | S1 |
| `/oeufs/lots/:id` | Lot d'œufs | collectes, sorties, chargements alimentés | — | S1 |
| `/couveuses` | Couveuses | carte par couveuse : type (auto/manuelle), `fill-gauge` segmentée (couleur par race/chargement), places libres, prochaine échéance, prochain retournement si manuelle | — | S2 |
| `/couveuses/:id` | Couveuse | chargements actifs avec `day-timeline`, bouton **Charger**, historique | UC-07 | S2 |
| `/couveuses/:id/charger` | Charger | places libres, proposition FIFO (âge de chaque collecte), quantités, date/heure, résumé « J7 le…, éclosion le… » | UC-07 | S2 |
| `/chargements/:id` | Chargement | calendrier, présents, bilan (taux + dénominateurs), actions : Mirer, Retirer, Remplacer, Éclosions, Sortir, Clôturer | UC-08 → UC-12 | S2 |
| `/chargements/:id/mirage` | Mirage | examinés, fécondés, clairs, morts, douteux (contrôle de somme en direct) → « 4 places libérées · Compléter » | UC-08 | S2 |
| `/sorties/nouvelle` | Sortie de poussins | chargements prêts, quantités, lot cible (nouveau/existant), poussinière, vaccination J1 | UC-11 | S2 |
| `/chargements/:id/cloture` | Clôture | œufs restants à répartir par cause, équilibre affiché | UC-12 | S2 |
| `/lots` | Lots d'élevage | cartes : code, âge, tranche de prix, effectif, poussinière, alerte santé | — | S2 |
| `/lots/:id` | Fiche de lot | effectifs (initial/actuel), origines, événements, courbe de poids, santé, ventes ; actions : Décès, Déplacer, Trier, Garder des reproductrices, Peser | UC-13, UC-19 | S2–S3 |
| `/poussinieres` | Bâtiments | occupation vs capacité | — | S2 |
| `/reproducteurs` | Cheptel | filtres sexe/statut/groupe/génération ; fiche animal (pères probables, généalogie) | UC-04 | S1 |
| `/groupes/:id` | Groupe | composition, ratio, historique d'affectations, ponte du groupe, fécondité ; Affecter (avec contrôle consanguinité) | UC-04 | S1/S5 |
| `/ventes` | Ventes | onglets : Commandes (par statut), Disponibilités, Clients, Prix | — | S3 |
| `/ventes/disponibilites` | Disponibilités | une date → tous les articles de toutes les races ; toucher un article montre certain, prévu, réservé (et par qui), disponible | UC-15 | S3 |
| `/ventes/commandes/nouvelle` | Nouvelle commande | client (recherche par numéro), lignes, source de réservation, acompte | UC-16 | S3 |
| `/ventes/commandes/:id` | Commande | lignes, réservations, livraisons, paiements, solde ; Livrer, Encaisser, Partager WhatsApp | UC-17 | S3 |
| `/ventes/rapide` | Vente rapide | sujets (lot) **ou œufs** (à couver / consommation, race), quantité, prix auto, paiement ; « vendu et encaissé par » | UC-18, UC-18b | S3 |
| `/clients/:id` | Client | coordonnées, canal d'arrivée (réseau, quartier, appel direct…), boutons Appeler/WhatsApp, historique, solde, enregistré par | — | S3 |
| `/argent` | Argent | mois en cours : encaissements, dépenses, solde ; dépenses à confirmer ; qui me doit | UC-20, UC-21 | S4 |
| `/argent/depenses/nouvelle` | Dépense | montant, catégorie, photo du reçu, « ajouter au stock » | UC-20 | S4 |
| `/stocks` | Stocks | articles, niveau, jours restants, alertes | — | S4 |
| `/sante` | Santé | épisodes en cours, vaccins à faire, bibliothèque | UC-22 | S4 |
| `/sante/episodes/:id` | Épisode | symptômes, traitements, décès liés, suivi, bandeau vétérinaire | UC-22 | S4 |
| `/planification` | Planification | capacité couveuses vs ponte, renouvellement, projections et scénarios | UC-23 | S5 |
| `/indicateurs` | Indicateurs | production et finances, filtres période/couveuse/groupe | — | S5 |
| `/rapports` | Rapports | type, période, race, CSV/PDF ; rapport **par membre** | UC-25, UC-27 | S4–S5 |
| `/activite` | Activité | fil complet des actions des associés, filtre membre/objet/période | UC-27 | S2 |
| `/alertes` | Alertes | ouvertes / reportées / traitées | UC-14 | S2 |
| `/synchronisation` | Synchronisation | opérations en attente, échecs, conflits | UC-24 | S5 |
| `/parametres/*` | Paramètres | élevage (durée de lot, conservation, préférences d'origine, canaux clients…), **races**, membres, référentiels, prix par race, protocoles, dépenses mensuelles, notifications, profil, données d'exemple | UC-02, UC-26 | S0→ |

## Maquettes prioritaires à produire avant le code

1. Aujourd'hui · 2. Saisie ponte · 3. Couveuse + Charger · 4. Chargement (calendrier + mirage) · 5. Sortie de poussins · 6. Disponibilités · 7. Nouvelle commande.

Ces 7 écrans couvrent le cœur du MVP ; les autres suivent les mêmes composants.
