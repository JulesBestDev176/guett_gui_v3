# Cas d'utilisation

Format : **Acteur · Préconditions · Scénario · Variantes/erreurs · Règles · Résultat**. Acteurs : **Admin**, **Gest.** (gestionnaire), **Lect.** (lecteur), **Système**. « Membre » = Admin ou Gest.

| UC    | Titre                                             | F                  | Lot |
| ----- | ------------------------------------------------- | ------------------ | --- |
| UC-01 | Créer l'élevage et le premier compte              | F-01-1             | S0  |
| UC-02 | Inviter un associé                                | F-01-4, F-01-5     | S0  |
| UC-03 | Saisir la situation initiale                      | F-03-5, F-04-1     | S1  |
| UC-04 | Acheter et introduire un mâle                     | F-03-2, F-04-2/4   | S1  |
| UC-05 | Saisir la ponte du jour                           | F-05-1, F-05-2     | S1  |
| UC-06 | Gérer les œufs périmés                            | F-06-2, F-06-3     | S1  |
| UC-07 | Charger une couveuse                              | F-07-3, F-07-4     | S2  |
| UC-08 | Mirer à J7 et compléter                           | F-08-1, F-08-3     | S2  |
| UC-09 | Remplacer un œuf                                  | F-07-5             | S2  |
| UC-10 | Noter les éclosions                               | F-08-4             | S2  |
| UC-11 | Sortir les poussins, vacciner, installer          | F-09-2, F-09-3     | S2  |
| UC-12 | Clôturer un chargement à J24                      | F-08-5, F-08-6     | S2  |
| UC-13 | Déclarer des décès dans un lot                    | F-10-2             | S2  |
| UC-14 | Traiter les tâches du jour                        | F-17-1, F-19-2     | S2  |
| UC-15 | Répondre à un client : « tu en auras combien le… » | F-12-1, F-18-1    | S3  |
| UC-16 | Prendre une commande avec acompte                 | F-12-2, F-13-2     | S3  |
| UC-17 | Livrer (partiellement) et encaisser               | F-13-1, F-13-2     | S3  |
| UC-18 | Vente directe au comptoir                         | F-13-4             | S3  |
| UC-18b | Vendre des œufs (à couver ou de consommation)    | F-13-6             | S3  |
| UC-26 | Créer une race et ses paramètres                  | F-02-2             | S1  |
| UC-27 | Voir qui a fait quoi                              | F-01-8 → F-01-10   | S0→ |
| UC-19 | Garder des femelles pour la reproduction          | F-10-4, F-10-5     | S3  |
| UC-20 | Saisir une dépense / un achat de stock            | F-14-1, F-15-2     | S4  |
| UC-21 | Confirmer les dépenses du mois                    | F-14-2             | S4  |
| UC-22 | Enregistrer un épisode et un traitement           | F-16-1, F-16-2     | S4  |
| UC-23 | Consulter le plan de croissance (couveuse, cheptel) | F-18-2 → F-18-4  | S5  |
| UC-24 | Saisir hors ligne puis synchroniser               | F-20-2, F-20-3     | S5  |
| UC-25 | Exporter le bilan du mois                         | F-17-5             | S5  |

---

## UC-01 — Créer l'élevage et le premier compte
- **Acteur :** futur Admin. **Préconditions :** aucune (ou lien d'installation si l'inscription publique est fermée).
- **Scénario :** 1. Ouvre l'app › « Créer mon élevage ». 2. Nom, téléphone/e-mail, mot de passe. 3. Nom de l'élevage, fuseau (Dakar), devise (FCFA), logo facultatif. 4. Le système crée l'élevage, l'adhésion Admin et les référentiels par défaut (motifs, catégories, canaux…), **sans aucune race**, puis ouvre « Situation initiale » (UC-03) dont la première étape est la création des races (UC-26).
- **Variantes :** e-mail/téléphone déjà utilisé → proposer la connexion.
- **Règles :** R-M-1, R-T-1. **Résultat :** élevage prêt à l'emploi.

## UC-02 — Inviter un associé
- **Acteur :** Admin.
- **Scénario :** 1. Paramètres › Membres › Inviter. 2. Nom, rôle (Gestionnaire par défaut) et, facultativement, adresse e-mail. 3. Le système crée un lien à usage unique (72 h), l'envoie par e-mail si une adresse est fournie et conserve le partage manuel ou WhatsApp. 4. L'associé ouvre le lien, confirme son mot de passe et rejoint l'élevage.
- **Variantes :** échec d'envoi → l'administrateur peut partager le lien manuellement ; lien expiré/déjà utilisé → message et demande d'un nouveau lien. Gestionnaire qui tente d'inviter → bouton absent, API 403.
- **Règles :** R-M-2, R-M-3. **Résultat :** membre actif, au journal.

## Récupération du mot de passe
- **Acteur :** utilisateur ayant associé une adresse e-mail à son compte.
- **Scénario :** demande un lien par e-mail ; le message de confirmation est identique que le compte existe ou non. Le lien expire après 30 minutes et ne peut être consommé qu'une fois ; le formulaire exige la confirmation du nouveau mot de passe.
- **Résultat :** nouveau mot de passe enregistré et sessions de rafraîchissement actives révoquées. La récupération automatique n'est pas disponible pour les comptes associés uniquement à un téléphone.

## UC-03 — Saisir la situation initiale
- **Acteur :** Admin/Gest.
- **Scénario :** assistant en 5 étapes : 0. races élevées (UC-26) ; 1. reproducteurs (saisie rapide en tableau : bague, sexe, âge estimé, origine) ; 2. groupe(s) de reproduction et affectations ; 3. couveuse(s) et œufs déjà en couveuse (date de chargement, quantité) ; 4. lots de poussins existants (date d'éclosion, effectif, poussinière).
- **Règles :** les données initiales sont marquées « reprise » (sans historique amont). **Résultat :** l'app reflète l'élevage réel dès le premier jour.

## UC-04 — Acheter et introduire un reproducteur (ex. un mâle)
- **Acteur :** Gest.
- **Scénario :** 1. Cheptel › Nouveau › Acheté (mâle ou femelle). 2. Fournisseur (existant ou nouveau), lignée déclarée, date, prix, bague, âge estimé. 3. Option « créer la dépense ». 4. Affecter au groupe : le système affiche le ratio et le **contrôle de consanguinité** (S5). 5. Confirmer.
- **Variantes :** lignée inconnue → avertissement persistant « origine inconnue ». Risque détecté → confirmation avec motif.
- **Règles :** R-C-1, R-C-4, R-C-7, R-C-8. **Résultat :** mâle G0 actif dans le groupe, dépense liée.

## UC-05 — Saisir la ponte du jour
- **Acteur :** Membre. **Préconditions :** au moins un groupe actif.
- **Scénario :** 1. Bouton « + Ponte » (accueil). 2. Date = aujourd'hui par défaut, modifiable jusqu'à aujourd'hui incluse ; groupe pré-sélectionné. 3. Collectés (pavé numérique), défauts repliés sous « Des œufs abîmés ? ». 4. Enregistrer. 5. Le système rattache la collecte au lot ouvert de la race (créé si besoin, période de N jours) et affiche « 5 œufs aptes (fécondables) → L-GOL-2026-012 (23 en stock) · saisi par Awa ».
- **Variante :** sans groupe, expliquer le blocage et proposer d'en créer un ; erreur de chargement des groupes avec action « Réessayer ».
- **Variantes :** deuxième collecte du même jour → ajoutée (pas d'écrasement) ; hors ligne → en attente (UC-24).
- **Règles :** R-P-1 → R-P-3. **Résultat :** stock d'œufs à jour.

## UC-06 — Gérer les œufs périmés
- **Acteur :** Membre. **Déclencheur :** alerte « 4 œufs périmés (collecte du 02/12) ».
- **Scénario :** 1. Ouvre l'alerte. 2. Choisit la destination : vente d'œufs de consommation (→ UC-18b), maison, perte. 3. Valide.
- **Règles :** R-P-6, R-P-7. **Résultat :** stock propre, sortie motivée.

## UC-07 — Charger une couveuse
- **Acteur :** Membre (en ligne).
- **Scénario :** 1. Couveuses › Couveuse 1 › « Charger » (ou depuis la tâche « places libres »). 2. Choisit la race (pré-sélectionnée s'il n'y en a qu'une) ; le système affiche places libres et propose les collectes fécondables valides de cette race en FIFO, avec leur âge. 3. L'utilisateur ajuste les quantités. 4. Date/heure (maintenant par défaut). 5. Confirme. 6. Le système crée le chargement (`C1-012`), ses origines, les sorties de stock, copie les paramètres de race et crée les échéances J7/J21/J22/J24.
- **Variantes :** quantité > places libres → refus (Admin : forcer avec motif). Collecte > 7 jours → non proposée, refus si forcée par l'API. Collecte devenue indisponible entre-temps → 409, liste rafraîchie.
- **Règles :** R-I-1 → R-I-6, R-P-6, R-P-8, R-P-9. **Résultat :** jauge mise à jour, calendrier du chargement visible.

## UC-08 — Mirer à J7 et compléter
- **Acteur :** Membre.
- **Scénario :** 1. Tâche « Mirer C1-012 ». 2. Saisit examinés (pré-rempli = présents), clairs, morts, douteux. 3. Le système crée les retraits (clairs → « non fécondé », morts → « mort embryonnaire précoce ») au jour 7. 4. Affiche « 4 places libérées · 9 œufs valides en stock » › « Compléter » → UC-07.
- **Variantes :** douteux → tâche de re-mirage à J+3.
- **Règles :** R-E-1, R-E-2, R-I-8. **Résultat :** fécondité du chargement calculée.

## UC-09 — Remplacer un œuf
- **Acteur :** Membre.
- **Scénario :** depuis le chargement A › « Remplacer » : retrait (quantité, motif) + choix de la collecte de remplacement → le système crée le retrait sur A et un **nouveau** chargement B daté du jour.
- **Règles :** R-I-7. **Résultat :** A conserve sa date et son historique ; B a son propre calendrier.

## UC-10 — Noter les éclosions
- **Acteur :** Membre. **Préconditions :** chargement ≥ J19 (avertissement avant).
- **Scénario :** 1. Tâche « Éclosion attendue C1-012 ». 2. Saisit vivants, faibles, morts à l'éclosion (plusieurs saisies possibles J21–J23). 3. Le système met à jour le compteur et planifie la sortie (+24 h).
- **Règles :** R-E-3, R-E-5.

## UC-11 — Sortir les poussins, vacciner, installer
- **Acteur :** Membre.
- **Scénario :** 1. Tâche « Sortir les poussins ». 2. Le système liste les chargements avec des poussins prêts (peut en regrouper plusieurs du même jour). 3. Choix : nouveau lot (code proposé `P-GOL-2026-031`) ou lot existant du jour ; poussinière ; objectif. 4. Vaccination J1 pré-remplie selon le protocole (produit, n° de lot du vaccin, quantité) — valider ou reporter. 5. Confirmer.
- **Variantes :** poussinière pleine → avertissement ; origines multiples → « origines mélangées » affiché.
- **Règles :** R-L-1, R-L-2, R-L-3, R-L-8. **Résultat :** lot d'élevage relié à ses chargements et lots d'œufs, vaccination tracée, stock de vaccin décrémenté (si géré).

## UC-12 — Clôturer un chargement à J24
- **Acteur :** Membre.
- **Scénario :** 1. Tâche « Clôturer C1-012 ». 2. Le système affiche les œufs restants (chargés − retirés − éclos). 3. L'utilisateur répartit par cause (mort en coquille à terme, mort tardive, non fécondé non détecté, contaminé, autre). 4. Confirmer → bilan du chargement.
- **Variantes :** clôture avant J24 → motif requis.
- **Règles :** R-E-6, R-E-7, R-I-1. **Résultat :** places libérées, bilan équilibré, taux calculés.

## UC-13 — Déclarer des décès dans un lot
- **Acteur :** Membre.
- **Scénario :** Lot › « Décès » : quantité, cause suspectée (liste + autre), symptômes (facultatif), photo. Le système met l'effectif à jour, recalcule la mortalité, et lève le bandeau vétérinaire si le seuil est dépassé.
- **Règles :** R-S-1, R-S-5, R-L-4.

## UC-14 — Traiter les tâches du jour
- **Acteur :** Membre.
- **Scénario :** Aujourd'hui : tâches groupées (Couveuses, Œufs, Lots, Santé, Ventes, Argent) triées par urgence. Toucher une tâche ouvre directement l'action ; « Fait » / « Reporter (date) ».
- **Règles :** R-T-2. **Résultat :** tâche historisée avec auteur.

## UC-15 — Répondre à un client : « tu en auras combien le… ? »
- **Acteur :** Membre.
- **Scénario :** Ventes › Disponibilités : choisit une date (ou une période), une race et une tranche d'âge (ou « œufs à couver » / « œufs de consommation »). Le système affiche par source : lots existants (certain), chargements en cours (prévu, avec hypothèse de taux), réservés, disponible ; et le prix de la grille.
- **Règles :** R-V-2 → R-V-4, P4. **Résultat :** réponse immédiate ; bouton « Créer une commande ».

## UC-16 — Prendre une commande avec acompte
- **Acteur :** Membre.
- **Scénario :** 1. Client (recherche par numéro ou création rapide : nom + téléphone + canal). 2. Lignes : race, produit (sujets, œufs à couver, œufs de consommation…), tranche d'âge, sexe, quantité, date souhaitée ; prix de la grille. 3. Le système propose la source de réservation (lot ou chargement). 4. Acompte (montant, moyen, référence). 5. Enregistrer → statut « réservée » ; bouton « Envoyer le récapitulatif WhatsApp ».
- **Variantes :** disponibilité insuffisante → liste d'attente ou réservation partielle ; prix modifié → motif.
- **Règles :** R-V-1, R-V-3 → R-V-5. **Résultat :** disponibilités réduites, solde client affiché.

## UC-17 — Livrer et encaisser
- **Acteur :** Membre.
- **Scénario :** Commande › « Livrer » : quantité par ligne, lot source (pré-rempli par la réservation), prix final ; puis « Encaisser » (montant, moyen). Statut et solde mis à jour.
- **Règles :** R-V-5, R-V-6, R-V-9. **Résultat :** effectif du lot diminué, CA et encaissements justes.

## UC-18 — Vente directe au comptoir
- **Acteur :** Membre. **Scénario :** Ventes › « Vente rapide » : client (facultatif : « client de passage »), lot, quantité, prix (grille selon la race et l'âge du lot), paiement → commande livrée et payée en une étape, « vendu et encaissé par » le membre connecté.

## UC-18b — Vendre des œufs
- **Acteur :** Membre.
- **Scénario :** 1. Vente rapide ou commande › produit « œufs à couver » ou « œufs de consommation », race, quantité (unité ou plateau). 2. Le système propose les collectes en FIFO compatibles (à couver : fécondables ≤ 7 j ; consommation : aptes ≤ 21 j). 3. Prix de la grille. 4. Livraison et paiement.
- **Variantes :** stock insuffisant → réservation sur la ponte prévue (commande) ; tentative de vendre des non fécondés comme œufs à couver → refus.
- **Règles :** R-P-10, R-P-11, R-V-11, R-V-12.

## UC-19 — Garder des femelles pour la reproduction
- **Acteur :** Gest.
- **Scénario :** 1. Lot › « Trier par sexe » : N femelles, M mâles → sous-lots. 2. Sous-lot femelles › « Garder comme reproductrices » : nombre, bagues. 3. Le système crée les fiches (statut « en croissance », génération, pères probables), et les ajoute au plan de renouvellement.
- **Règles :** R-L-5, R-L-6, R-C-2, R-C-3.

## UC-20 — Saisir une dépense / un achat de stock
- **Acteur :** Membre.
- **Scénario :** « + Dépense » : montant, catégorie, date, fournisseur, photo du reçu, payé par. Si catégorie stockable (aliment, médicament…) : « Ajouter au stock » (article, quantité, unité) → dépense + entrée de stock.
- **Règles :** R-D-1, R-D-4.

## UC-21 — Confirmer les dépenses du mois
- **Acteur :** Membre. **Déclencheur :** 1er du mois, tâche « 3 dépenses mensuelles à confirmer ».
- **Scénario :** pour chacune : montant réel (pré-rempli avec l'estimation), date, payé → confirmer ou « pas ce mois-ci ».
- **Règles :** R-D-2.

## UC-22 — Enregistrer un épisode et un traitement
- **Acteur :** Membre.
- **Scénario :** 1. Lot de poussins ou groupe de reproducteurs › « Problème de santé ». 2. Symptômes, nombre de malades, gravité, photos. 3. « Ajouter un traitement » : produit/remède, dose + unité, voie, durée, **origine du conseil**, quantité utilisée (sortie de stock). 4. Date de suivi → tâche. 5. À la fin : résultat, effets indésirables, clôture.
- **Variantes :** signes graves → bandeau vétérinaire.
- **Règles :** R-S-2 → R-S-5.

## UC-23 — Consulter le plan de croissance
- **Acteur :** Gest./Admin.
- **Scénario :** Planification : capacité actuelle (ponte valide/j vs débit des couveuses), œufs perdus faute de place sur 8 semaines, recommandations (« ajouter une couveuse de 56 places » / « garder 6 femelles de P-GOL-2026-031 »), scénario modifiable (+N femelles, +1 couveuse, horizon).
- **Règles :** [06-previsions-et-planification.md](06-previsions-et-planification.md), P4, P8.

## UC-24 — Saisir hors ligne puis synchroniser
- **Acteur :** Membre.
- **Scénario :** sans réseau, saisit une ponte et 2 décès : chaque saisie affiche « En attente ». Au retour du réseau, la file est rejouée dans l'ordre avec `Idempotency-Key` ; les états passent à « Synchronisé ».
- **Variantes :** refus métier → « Échec » + raison + bouton corriger ; version périmée → « Conflit » ; double rejeu → aucun doublon.
- **Règles :** R-T-4, R-T-5.

## UC-25 — Exporter le bilan du mois
- **Acteur :** Membre/Lecteur. **Scénario :** Rapports › Bilan mensuel › période › PDF ou CSV ; le document porte le logo, la période et la date de génération.

## UC-26 — Créer une race et ses paramètres
- **Acteur :** Admin, Gest.
- **Scénario :** Paramètres › Races › Nouvelle : nom (ex. Goliath, Rainbow), code court généré depuis les trois premiers caractères alphanumériques normalisés (`GOL`, `RBW`, puis suffixe numérique en cas de doublon), paramètres d'incubation (valeurs de départ proposées J7 / J21 / 24 h / J24, modifiables), arrêt du retournement, maturité, notes et source. Une modification conserve le code existant. Les prix et protocoles de vaccination peuvent ensuite être définis par race.
- **Variante :** Reproducteurs › Nouveau groupe : code généré (`G1`, `G2`…), sans saisie manuelle. S'il n'existe aucune race, proposer de la créer dans Paramètres › Races avant de continuer.
- **Règles :** R-T-9 (les chargements existants gardent leurs paramètres), R-T-11.

## UC-27 — Voir qui a fait quoi
- **Acteur :** tout membre.
- **Scénario :** 1. Sur n'importe quelle liste, chaque ligne affiche l'auteur (avatar + prénom) et la date ; filtre « par membre ». 2. Sur une fiche (collecte, chargement, lot, commande, paiement, dépense…), l'en-tête affiche « Ajouté par … le … · Modifié par … le … » et les acteurs clés (vendu, livré, encaissé par). 3. Onglet **Historique** : toutes les opérations avec auteur, avant/après, motif. 4. Accueil › Activité : ce que les associés ont fait récemment. 5. Rapports › Par membre : ventes, encaissements (argent détenu), dépenses payées.
- **Règles :** R-T-2, R-T-10.

## UC-28 — Renouveler l'abonnement d'un élevage
- **Acteurs :** responsable de l'élevage, administrateur de la plateforme.
- **Scénario :** 1. Un rappel s'affiche avant la fin ; la page Abonnement montre le prix selon le nombre de collaborateurs et comment payer. 2. Le responsable paie, puis écrit sur WhatsApp. 3. L'administrateur ouvre l'élevage dans le tableau de bord, choisit la durée et les places, vérifie le montant proposé et valide. 4. L'élevage voit sa nouvelle date de fin.
- **Variantes :** délai dépassé → consultation seulement jusqu'au renouvellement ; erreur → annulation motivée ; élevage partenaire → abonnement offert.
- **Règles :** R-AB-1 à R-AB-8.

## UC-29 — Publier une annonce
- **Acteur :** vendeur, sans compte.
- **Scénario :** 1. Il ajoute ses photos, une catégorie, un titre, un prix, un lieu, son prénom, son nom et son numéro WhatsApp, et choisit une durée. 2. Il recopie le code reçu sur WhatsApp. 3. Il voit la somme, le numéro où payer et sa référence, puis paie hors du site. 4. La plateforme confirme le paiement : l'annonce est en ligne et le vendeur reçoit le lien. 5. Dans « Mes annonces », il modifie, marque vendue, retire ou prolonge.
- **Variantes :** WhatsApp en panne → l'annonce attend que la plateforme appelle le numéro ; prix changé pendant la saisie → le nouveau prix s'affiche avant l'envoi ; paiement refusé avec un motif ; publication gratuite → en ligne tout de suite ; envoi refusé ou coupé → la raison vient à l'écran, la saisie reste ; photo refusée par l'antivirus → elle n'est pas gardée.
- **Règles :** R-PA-1 à R-PA-5, R-PA-7 à R-PA-9, R-PA-12, R-PA-15, R-PA-16.

## UC-30 — Trouver une annonce et joindre le vendeur
- **Acteur :** visiteur.
- **Scénario :** 1. Il cherche par mot, catégorie, région ou prix. 2. Il ouvre une annonce. 3. Il touche « WhatsApp », qui prépare le message avec le lien, ou « Appeler ». Le bouton WhatsApp est aussi sur chaque carte de la liste.
- **Variantes :** annonce vendue → elle est marquée et le numéro n'est plus donné ; annonce suspecte → il la signale.
- **Règles :** R-PA-4, R-PA-6, R-PA-7, R-PA-10.
