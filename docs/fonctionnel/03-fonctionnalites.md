# Catalogue des fonctionnalités

Identifiants `F-<module>-<n>` repris dans [04-use-cases.md](04-use-cases.md) et [TASKS.md](../plan/TASKS.md). **Lot** = lot de livraison de la [ROADMAP](../plan/ROADMAP.md) (S0…S6). Règles : [02-regles-metier.md](02-regles-metier.md).

## M01 — Élevage, membres, journal

| ID     | Fonctionnalité                                                                                 | Règles          | Lot |
| ------ | ---------------------------------------------------------------------------------------------- | --------------- | --- |
| F-01-1 | Inscription du premier administrateur + assistant de création d'élevage                       | R-M-1           | S0  |
| F-01-2 | Connexion e-mail/téléphone + mot de passe, refresh, déconnexion, déconnexion de tous les appareils | R-M-4       | S0  |
| F-01-3 | Mot de passe oublié par e-mail uniquement (réponse générique, lien 30 min à usage unique, confirmation du nouveau mot de passe) | SEC-4 | S0 |
| F-01-4 | Inviter un associé par lien partageable (WhatsApp) ou e-mail facultatif ; accepter l'invitation | R-M-2, R-M-3 | S0 |
| F-01-5 | Liste des membres, changer de rôle, désactiver                                                 | R-M-1, R-M-2    | S0  |
| F-01-6 | Journal d'activité filtrable (objet, auteur, période)                                         | R-T-2           | S0  |
| F-01-7 | Profil : nom, téléphone, mot de passe, préférences de notification                             | —               | S0  |
| F-01-8 | **Qui a fait quoi visible partout** : auteur/date de création et de modification sur listes et fiches, acteur des actions clés, onglet Historique par fiche | R-T-10 | S0→ |
| F-01-9 | Fil d'**activité récente** des associés (accueil) et filtre « par membre » sur les listes        | R-T-10          | S2  |
| F-01-10 | Rapport **par membre** : ventes prises, livraisons, encaissements (argent détenu), dépenses payées | R-T-10       | S4  |

## M02 — Paramètres et référentiels

| ID     | Fonctionnalité                                                                                     | Lot |
| ------ | -------------------------------------------------------------------------------------------------- | --- |
| F-02-1 | Paramètres de l'élevage (durée de lot 7 j, conservation 7 j, seuil 5 j, consommation 21 j, ratio, préférences d'origine, canaux clients, fuseau, devise, logo) | S0  |
| F-02-2 | **Races créées par l'éleveur** (aucune imposée) avec code court généré depuis le nom et paramètres d'incubation/croissance ; valeurs de départ proposées (J7, J21, 24 h, J24) | S1  |
| F-02-3 | Motifs de retrait d'œufs, défauts d'œufs, causes de mortalité                                      | S1  |
| F-02-4 | Catégories de dépenses, catégories et unités de stock, moyens de paiement, canaux clients          | S3  |
| F-02-5 | Symptômes, protocoles de vaccination                                                               | S2/S4 |
| F-02-6 | Données d'exemple marquées, suppression en un clic                                                 | S1  |

## M03 — Cheptel et générations

| ID     | Fonctionnalité                                                                                         | Règles       | Lot |
| ------ | ------------------------------------------------------------------------------------------------------ | ------------ | --- |
| F-03-1 | Fiche animal (bague, sexe, race, lignée, génération, origine, fournisseur, prix, parents, statut, photo) | R-C-1, R-C-2 | S1  |
| F-03-2 | Achat d'un reproducteur (mâle ou femelle) : fournisseur + lignée déclarée + dépense liée (option)       | R-C-1        | S1  |
| F-03-3 | Liste du cheptel filtrable (sexe, statut, groupe, génération)                                           | —            | S1  |
| F-03-4 | Événements : entrée en reproduction, isolement, maladie, vente, décès, réforme                         | R-C-9        | S1  |
| F-03-5 | Saisie de la **situation initiale** (reproducteurs et lots existants) sans historique                  | —            | S1  |
| F-03-6 | Pères probables et arbre simple ascendants/descendants                                                  | R-C-3        | S5  |

## M04 — Groupes de reproduction

| ID     | Fonctionnalité                                                         | Règles       | Lot |
| ------ | ---------------------------------------------------------------------- | ------------ | --- |
| F-04-1 | Groupe : code généré, emplacement, race, statut                         | —            | S1  |
| F-04-2 | Affecter / retirer un reproducteur avec dates ; composition à une date | R-C-4, R-C-5 | S1  |
| F-04-3 | Ratio vs paramètre, alerte sans mâle                                   | R-C-6        | S1  |
| F-04-4 | Contrôle de consanguinité à l'affectation, décision tracée             | R-C-7, R-C-8 | S5  |

## M05/M06 — Ponte, lots, stock d'œufs

| ID     | Fonctionnalité                                                                      | Règles             | Lot |
| ------ | ----------------------------------------------------------------------------------- | ------------------ | --- |
| F-05-1 | Saisie de la ponte du jour (collectés + défauts détaillés), < 30 s ; nature fécondable / non fécondée déduite du groupe | R-P-1, R-P-10 | S1  |
| F-05-2 | Lot d'œufs automatique par race, **durée paramétrable** (7 j, 2 j…), code lisible   | R-P-2, R-P-3       | S1  |
| F-05-3 | Historique de ponte (jour/semaine/mois, par groupe), taux de ponte                  | —                  | S1  |
| F-06-1 | Stock d'œufs par lot et collecte : âge, disponible, badge frais/bientôt/périmé      | R-P-4, R-P-5, R-P-7 | S1 |
| F-06-2 | Sorties : maison, perte, périmé, ajustement (motif) ; les ventes d'œufs passent par M13 | R-P-9          | S1  |
| F-06-3 | Sortie groupée des périmés (« tout passer en consommation »)                        | R-P-6              | S1  |

## M07/M08 — Couveuses, chargements, mirage, clôture

| ID     | Fonctionnalité                                                                                        | Règles             | Lot |
| ------ | ----------------------------------------------------------------------------------------------------- | ------------------ | --- |
| F-07-1 | Couveuses : création, **type automatique / manuelle**, nombre de places propre, état, « fait éclosoir » | R-I-3, R-I-9     | S2  |
| F-07-7 | Couveuse manuelle : tâches de retournement (N/jour) cochées avec auteur et heure                       | R-I-11             | S2  |
| F-07-2 | Vue couveuse : jauge segmentée par chargement, places libres, prochaines échéances                    | R-I-1              | S2  |
| F-07-3 | **Charger** : choix de la race, proposition FIFO des collectes valides fécondables, quantité, contrôle capacité et péremption | R-I-2, R-I-10, R-P-6, R-P-8 | S2 |
| F-07-4 | Calendrier par chargement (J7, J21, J22, J24) et tâches générées                                      | R-I-4, R-I-5       | S2  |
| F-07-5 | Remplacer un œuf (retrait A + chargement B)                                                           | R-I-7              | S2  |
| F-07-6 | Forçage administrateur de la capacité (motif)                                                         | R-I-2              | S2  |
| F-08-1 | Mirage J7 : examinés, fécondés, clairs, morts, douteux → retraits pré-remplis                         | R-E-1, R-E-2       | S2  |
| F-08-2 | Retraits à tout moment (casse, contamination…) ; saisie rapide multi-chargements                      | R-E-2, R-E-3       | S2  |
| F-08-3 | Proposition « compléter la couveuse » après retrait                                                   | R-I-8              | S2  |
| F-08-4 | Éclosions J21–J23 (vivants, faibles, morts)                                                           | R-E-5              | S2  |
| F-08-5 | Clôture J24 : motif obligatoire pour chaque œuf restant, bilan équilibré                              | R-E-6, R-E-7       | S2  |
| F-08-6 | Bilan d'un chargement, d'une couveuse, d'une période (taux + dénominateurs)                           | R-T-8              | S2  |
| F-08-7 | Relevés de température/humidité et incidents (coupure de courant)                                     | —                  | S6  |

## M09/M10 — Sortie, poussinières, lots d'élevage

| ID     | Fonctionnalité                                                                                  | Règles       | Lot |
| ------ | ----------------------------------------------------------------------------------------------- | ------------ | --- |
| F-09-1 | Bâtiments/poussinières : type, capacité, occupation                                             | R-L-7        | S2  |
| F-09-2 | **Sortie de couveuse** : chargements → lot d'élevage (nouveau/existant du jour), origines       | R-L-1, R-L-2 | S2  |
| F-09-3 | Vaccination J1 proposée à la sortie                                                             | R-L-8        | S2  |
| F-10-1 | Fiche de lot : âge, tranche de prix actuelle, effectifs, origines, événements, courbe           | R-L-3, R-L-4 | S2  |
| F-10-2 | Décès sur un lot (quantité, cause suspectée/confirmée) — saisie rapide                          | R-S-1        | S2  |
| F-10-3 | Déplacement de bâtiment, ajustement d'effectif motivé                                           | R-L-4        | S2  |
| F-10-4 | Tri par sexe (sous-lots)                                                                        | R-L-5        | S3  |
| F-10-5 | Promotion d'un sujet en reproducteur (fiche individuelle, génération, pères probables)          | R-L-6, R-C-2 | S3  |
| F-10-6 | Pesées par lot et courbe comparée                                                               | —            | S5  |

## M11–M13 — Clients, prix, commandes, livraisons, paiements

| ID     | Fonctionnalité                                                                                         | Règles             | Lot |
| ------ | ------------------------------------------------------------------------------------------------------ | ------------------ | --- |
| F-11-1 | Clients : fiche, canal d'arrivée (réseaux, quartier, appel direct…), quartier, recherche par numéro, création express, boutons Appeler/WhatsApp, enregistré par | — | S3 |
| F-11-2 | Grille de prix par **race** × produit × tranche d'âge × sexe, datée ; œufs à couver et de consommation (unité / plateau) | R-V-1, R-V-2 | S3 |
| F-12-1 | **Disponibilités** : par date, race et tranche d'âge (sujets) ou type d'œuf ; certain vs prévu, réservé, disponible | R-V-3, R-V-4, R-V-11 | S3 |
| F-12-2 | Commande multi-lignes, prix de la grille, date souhaitée, réservation (lot ou chargement)               | R-V-1, R-V-5       | S3  |
| F-12-3 | Liste d'attente et réaffectation à l'éclosion réelle                                                   | R-V-8              | S3  |
| F-12-4 | Annulation (libération, sort de l'acompte)                                                             | R-V-7              | S3  |
| F-13-1 | Livraisons partielles, choix du lot, mise à jour des effectifs                                         | R-V-5, R-V-6       | S3  |
| F-13-2 | Paiements (Wave, OM, espèces…), acomptes, référence de transaction                                     | R-V-9              | S3  |
| F-13-3 | Soldes clients, « qui me doit », historique client                                                     | R-V-9, R-V-10      | S3  |
| F-13-4 | Vente directe (comptoir) : client + lot + quantité + paiement en un écran                              | —                  | S3  |
| F-13-5 | Message récapitulatif de commande à partager sur WhatsApp (texte prérempli, sans API payante)          | —                  | S3  |
| F-13-6 | **Vente d'œufs** fécondés (à couver) et non fécondés (consommation) : commande, réservation sur stock/ponte, livraison FIFO depuis les collectes, vente rapide | R-P-10, R-P-11, R-V-11, R-V-12 | S3 |

## M14/M15 — Dépenses, fournisseurs, stocks

| ID     | Fonctionnalité                                                                                 | Règles       | Lot |
| ------ | ---------------------------------------------------------------------------------------------- | ------------ | --- |
| F-14-1 | Dépenses : saisie rapide, catégorie, affectation, payé par, justificatif photo                 | R-D-1        | S4  |
| F-14-2 | Dépenses mensuelles récurrentes « à confirmer »                                                | R-D-2        | S4  |
| F-14-3 | Fournisseurs (éleveurs de mâles, aliment, pharmacie, matériel)                                 | —            | S1/S4 |
| F-14-4 | Totaux par mois/catégorie, comparaison au mois précédent                                       | —            | S4  |
| F-15-1 | Articles de stock, seuils, expiration                                                          | —            | S4  |
| F-15-2 | Achat = dépense + entrée de stock                                                              | R-D-4        | S4  |
| F-15-3 | Consommation affectée (mesurée/estimée), jours d'aliment restants                              | R-D-3, R-D-5 | S4  |

## M16 — Santé

| ID     | Fonctionnalité                                                                                  | Règles       | Lot |
| ------ | ----------------------------------------------------------------------------------------------- | ------------ | --- |
| F-16-1 | Épisode sanitaire (cible, symptômes horodatés, suspicion/confirmation, vétérinaire, photos)    | —            | S4  |
| F-16-2 | Traitement individuel/collectif (dose saisie + origine du conseil, sortie de stock)            | R-S-2, R-S-3 | S4  |
| F-16-3 | Protocole de vaccination par âge → vaccinations planifiées par lot, rappels                    | —            | S4  |
| F-16-4 | Bibliothèque produits / remèdes traditionnels + historique d'utilisation                       | R-S-4        | S4  |
| F-16-5 | Bandeau signes graves, biosécurité                                                              | R-S-5        | S4  |
| F-16-6 | Historique sanitaire d'un lot / animal ; décès par cause et par âge                             | —            | S4  |
| F-16-7 | Délai d'attente : avertissement à la vente                                                      | R-S-6        | S4  |

## M17 — Tableau de bord, rapports

| ID     | Fonctionnalité                                                                                       | Lot |
| ------ | ---------------------------------------------------------------------------------------------------- | --- |
| F-17-1 | **Aujourd'hui** : tâches du jour priorisées, chiffres clés                                          | S2→ |
| F-17-2 | Indicateurs de production (ponte, fécondité, éclosion, viabilité, mortalité) avec filtres           | S5  |
| F-17-3 | Indicateurs financiers (CA, encaissements, créances, dépenses, marge, coût par poussin)             | S5  |
| F-17-4 | Recherche globale (lot, animal, client, commande, chargement)                                        | S5  |
| F-17-5 | Exports CSV/PDF (bilan d'incubation, fiche de lot, ventes, dépenses, bilan mensuel)                 | S5  |

## M18 — Planification (règles, sans IA)

| ID     | Fonctionnalité                                                                                       | Lot |
| ------ | ---------------------------------------------------------------------------------------------------- | --- |
| F-18-1 | Calendrier des éclosions prévues et poussins attendus                                               | S3  |
| F-18-2 | Capacité couveuses vs ponte : œufs perdus faute de place, recommandation d'achat de couveuse        | S5  |
| F-18-3 | Plan de renouvellement par race : objectifs mâles/femelles, candidates dans les lots, achats à prévoir, selon les **préférences d'origine** de l'éleveur | S5  |
| F-18-4 | Projection de cheptel et de production sur 3–12 mois (scénarios : +N femelles, +1 couveuse)          | S5  |
| F-18-5 | Budget mensuel prévisionnel (aliment selon effectifs, dépenses récurrentes)                         | S5  |

## M19 — Alertes et notifications

| ID     | Fonctionnalité                                                                    | Lot |
| ------ | --------------------------------------------------------------------------------- | --- |
| F-19-1 | Génération quotidienne des alertes/tâches (idempotente)                           | S2  |
| F-19-2 | Centre d'alertes : traiter, reporter, historique                                  | S2  |
| F-19-3 | Notifications push web (heure de résumé choisie par membre)                       | S5  |

## M20 — Hors connexion

| ID     | Fonctionnalité                                                                                      | Lot |
| ------ | --------------------------------------------------------------------------------------------------- | --- |
| F-20-1 | PWA installable, shell hors ligne, cache de lecture                                                 | S0  |
| F-20-2 | File de saisies hors ligne (ponte, mirage/retraits, éclosion, décès, consommation, dépense simple)  | S5  |
| F-20-3 | États de synchronisation, résolution des conflits                                                   | S5  |

## M21 — Plus tard

| ID     | Fonctionnalité                                                                           | Lot |
| ------ | ---------------------------------------------------------------------------------------- | --- |
| F-21-1 | Détection d'anomalies (baisse de ponte, fécondité, hausse de mortalité)                 | S6  |
| F-21-2 | Assistant symptômes (hypothèses, épisodes similaires, alerte vétérinaire)               | S6  |
| F-21-3 | Météo locale et conseils de vigilance                                                    | S6  |
| F-21-4 | Prévisions statistiques (ventes saisonnières, éclosions) avec confiance                  | S6  |
| F-21-6 | Assistant vocal et écrit, en français, en wolof et en arabe : actions de l'application avec confirmation, réponses sur l'élevage | S6 |
| F-21-7 | Application en français et en arabe, avec un bouton de langue dès la connexion, dans « Mon compte » et dans le menu | S6 |
| F-21-5 | Sauvegarde/export complet de l'élevage, restauration                                     | S5  |

## M22 — Abonnements et plateforme

| ID     | Fonctionnalité | Lot |
| ------ | -------------- | --- |
| F-22-1 | Page « Abonnement » de l'élevage : fin, places, prix selon les collaborateurs, comment payer, demande par WhatsApp | A |
| F-22-2 | Rappel avant la fin, délai, puis consultation seulement | A |
| F-22-3 | Tableau de bord de la plateforme : élevages, renouvellements, places, offert, suspension, annulation, historique | A |
| F-22-4 | Tarifs par devise, durées et remises, essai, délais, informations de paiement | A |
| F-22-5 | Relance par WhatsApp et lien de nouveau mot de passe | A |

## M23 — Site d'annonces

| ID     | Fonctionnalité | Lot |
| ------ | -------------- | --- |
| F-23-1 | Site public : accueil, annonces par catégorie avec recherche et filtres, fiche avec WhatsApp et appel, signalement | B |
| F-23-2 | Publier une annonce sans compte : photos, prix, lieu, prénom et nom, numéro WhatsApp prouvé par un code, durée au choix | B |
| F-23-3 | Mes annonces : modifier, marquer vendue, retirer, remettre, prolonger, voir combien de fois le numéro a été demandé | B |
| F-23-4 | Paiement hors du site (numéro, lien Wave avec le montant, code QR), confirmé ou refusé à la main par la plateforme | B |
| F-23-5 | Administration : annonces, historique, numéros bloqués, signalements, messages, prix, durées, remises, catégories | B |
| F-23-6 | Messages WhatsApp au vendeur : en ligne, refus, rappel avant la fin | B |
| F-23-7 | Tableau de bord de la plateforme : évolution par période, classement par catégorie et région, vendeurs, historique des paiements, ordre et dessin des catégories | B |
| F-23-8 | Site et administration en français et en arabe, avec un bouton de langue ; nom arabe de chaque catégorie | B |
