# Règles métier et invariants

Chaque règle a un identifiant `R-<domaine>-<n>` cité dans le code (commentaire du test qui la vérifie) et dans [TASKS](../plan/TASKS.md). **Toute règle a au moins un test unitaire** dans `libs/domain` ou un test d'intégration de l'API.

Les valeurs entre crochets `[7 j]` sont des paramètres de l'élevage.

## Transverse

| ID      | Règle                                                                                                                                       |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| R-T-1   | Toute donnée métier appartient à un élevage (`farmId`) ; une requête ne lit/écrit jamais hors de l'élevage de la session.                    |
| R-T-2   | Toute écriture enregistre auteur et horodatage ; toute modification/annulation écrit au journal avant/après + motif.                         |
| R-T-3   | Pas de suppression physique des données métier : annulation (statut) ou opération inverse motivée.                                         |
| R-T-4   | Une même `Idempotency-Key` rejouée renvoie la même réponse sans nouvelle écriture.                                                          |
| R-T-5   | Une modification concurrente (version périmée) est refusée (412 `VERSION_CONFLICT`, en-tête `If-Match`) et signalée comme conflit, jamais écrasée.                                 |
| R-T-6   | Les montants sont des entiers dans la **plus petite unité de la devise de l'élevage** (FCFA par défaut) ; arrondis uniquement par `roundMoney` ; aucune valeur négative sauf ajustements explicites ; une seule devise par élevage.                                            |
| R-T-7   | Les dates métier (collecte, chargement, livraison…) sont des dates locales du fuseau de l'élevage (`Africa/Dakar` par défaut), obtenues via une `Clock` injectée ; les âges sont en jours calendaires. |
| R-T-12  | Rien de propre à un pays n'est codé en dur (devise, fuseau, indicatif, moyens de paiement, langue, unités) : profil pays + paramètres de l'élevage (ADR 0012). |
| R-T-8   | Un indicateur dont le dénominateur est nul ou inconnu vaut `null` avec une raison, jamais 0.                                                 |
| R-T-9   | Les paramètres utilisés par un calcul daté (calendrier d'un chargement, prix d'une ligne) sont **copiés** au moment de l'opération.          |
| R-T-10  | Toute donnée métier expose **qui l'a créée et quand, qui l'a modifiée en dernier et quand** ; les actions clés enregistrent leur acteur (chargé par, miré par, sorti par, vendu/commande prise par, livré par, encaissé par, dépense saisie et payée par). Ces informations sont renvoyées par l'API et **affichées** sur les listes et fiches ; l'historique d'un objet est consultable par tous les membres. |
| R-T-11  | Aucune race, durée, ratio ou origine de reproducteur n'est codé en dur : ce sont des paramètres de l'élevage ou de la race (P10).          |
| R-T-13  | L'application se lit en français ou en arabe, écrit de droite à gauche : écrans, erreurs, journal, tâches, alertes et assistant. Le choix reste sur l'appareil ; sans choix, un téléphone en arabe ouvre l'application en arabe. Les données restent telles que saisies, et le serveur garde ses textes en français : deux associés d'un même élevage peuvent lire deux langues. |

## Membres et droits

| ID      | Règle                                                                                       |
| ------- | ------------------------------------------------------------------------------------------- |
| R-M-1   | Un élevage a toujours au moins un administrateur actif.                                     |
| R-M-2   | Seul un administrateur invite, désactive, change un rôle ou modifie les paramètres sensibles. |
| R-M-3   | Une invitation expire [72 h] et ne sert qu'une fois.                                        |
| R-M-4   | Un membre désactivé perd l'accès immédiatement (sessions révoquées).                         |

## Reproducteurs (groupe par race)

Les reproducteurs ne sont pas identifiés individuellement : chaque race a **un** groupe de reproducteurs, compté en mâles et femelles, dont l'historique est fait d'entrées (achat, nés ici) et de sorties (décès, vente, réforme).

| ID      | Règle                                                                                                                                                                     |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R-C-1   | Une entrée de reproducteurs (achat ou nés ici) a une date qui n'est pas dans le futur, au moins un mâle ou une femelle, et une date d'éclosion facultative jamais postérieure à l'entrée. |
| R-C-1b  | Les préférences d'origine (mâles achetés, femelles gardées…) n'interdisent aucune saisie : elles orientent seulement les recommandations du plan de renouvellement. |
| R-C-1c  | Un seul groupe de reproducteurs par race et par élevage : toute entrée d'une race va dans son groupe, créé au besoin.                                              |
| R-C-2   | Un reproducteur né ici vient d'une promotion d'un lot d'élevage (R-L-6) : l'entrée « né ici » est rattachée au lot et porte sa date d'éclosion. Génération = max(génération des parents connus ou probables) + 1 (calcul de `libs/domain`, non affiché tant que les reproducteurs ne sont pas identifiés). |
| R-C-5   | Effectif d'un groupe, par sexe = Σ entrées − Σ sorties ; jamais négatif, y compris en saisies simultanées ; une correction d'historique qui le rendrait négatif est refusée.  |
| R-C-6   | Ratio affiché = femelles actives / mâles actifs ; alerte si aucun mâle actif ou si le ratio sort de [3–5].                                                                |
| R-C-7   | *Suspendue tant que les reproducteurs ne sont pas identifiés.* Avertissement de consanguinité si le mâle est père certain/probable, grand-père certain/probable d'une femelle du groupe, ou de même lignée déclarée que le père d'une femelle. L'éleveur confirme avec motif ; la décision est tracée. |
| R-C-8   | *Suspendue tant que les reproducteurs ne sont pas identifiés.* « Aucun risque connu » n'est jamais affiché si la généalogie d'un des animaux est incomplète : on affiche « données insuffisantes » et ce qui manque. |
| R-C-9   | Une sortie (décès, vente, réforme) a une date, un sexe et une quantité > 0 ; elle ne dépasse jamais l'effectif du sexe visé ; elle reste dans l'historique du groupe.     |

Retirées avec le passage au groupe par race : R-C-3 (pères probables d'un sujet) et R-C-4 (affectations successives d'un animal à des groupes).

## Ponte, lots, stock d'œufs

| ID      | Règle                                                                                                                                       |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| R-P-1   | `aptes = collectés − (cassés + fêlés + sales + déformés + autres défauts)` ; `aptes ≥ 0`.                                                    |
| R-P-2   | Une collecte appartient au lot **ouvert** de sa race (et de son groupe s'il y en a plusieurs) dont la période `[début, début + N − 1]` contient la date de collecte, N = durée de lot [7 j]. Sans lot ouvert, un lot est créé avec `début` = date de collecte. |
| R-P-2b  | Changer N s'applique aux lots créés ensuite ; les lots ouverts se terminent à la veille du changement.                                     |
| R-P-3   | Code lot : `L-<code race>-<année>-<n° séquentiel>` (ex. `L-GOL-2026-012`) (+ `-<code groupe>` s'il y a plusieurs groupes actifs de la race). |
| R-P-4   | Âge d'une collecte à la date D = `D − date de collecte` (jours).                                                                           |
| R-P-5   | Disponible d'une collecte = aptes − Σ sorties (chargement, consommation, vente, perte, périmé, ajustement).                                |
| R-P-6   | Une collecte est **valide pour couver** si son âge à la date de chargement ≤ [7 j] ; sinon le chargement est **refusé sans exception**.     |
| R-P-7   | Alerte « bientôt périmé » quand l'âge atteint [5 j] avec du disponible ; « périmé » au-delà de [7 j] avec du disponible.                     |
| R-P-8   | La proposition de chargement prend les collectes valides de la plus ancienne à la plus récente (FIFO) ; l'utilisateur peut modifier.       |
| R-P-9   | Une sortie ne dépasse jamais le disponible (contrôle atomique en base).                                                                    |
| R-P-10  | Nature d'une collecte : **fécondable** si le groupe de reproducteurs de la race compte au moins un mâle au moment de la saisie (R-C-5), sinon **non fécondée**. Un œuf non fécondé n'est jamais chargé en couveuse ni vendu comme œuf à couver. |
| R-P-11  | Vente d'œufs à couver : seulement des collectes fécondables d'âge ≤ [7 j] ; vente d'œufs de consommation : toute collecte apte d'âge ≤ [21 j]. |

## Couveuses et chargements

| ID      | Règle                                                                                                                                                            |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R-I-1   | Occupation d'une couveuse = Σ sur ses chargements non clos de (`chargés − retirés − éclos sortis`).                                                              |
| R-I-2   | Un chargement est refusé si `occupation + quantité > capacité`, sauf forçage **administrateur** avec motif (journalisé).                                         |
| R-I-3   | Seule une couveuse `active` accepte un chargement.                                                                                                               |
| R-I-4   | Un chargement copie les paramètres de la race au moment du chargement : jours de mirage, début d'éclosion, repos [24 h], clôture.                                |
| R-I-5   | Échéances d'un chargement : mirage = J0+[7], éclosion = J0+[21], sortie = première éclosion + [24 h] (par défaut J22), clôture = J0+[24].                        |
| R-I-6   | Un chargement garde la liste de ses origines (collecte, lot, quantité, âge à l'entrée) ; Σ origines = quantité chargée.                                          |
| R-I-7   | **Remplacement** = retrait motivé sur le chargement A + nouveau chargement B daté du jour ; A n'est jamais modifié.                                               |
| R-I-8   | Après un retrait, si des places sont libres et des œufs valides en stock, une tâche « compléter la couveuse » est proposée.                                       |
| R-I-9   | Une couveuse ne passe en maintenance que vide, ou avec motif administrateur.                                                                                     |
| R-I-10  | Un chargement est d'**une seule race** : toutes ses origines viennent de collectes de cette race ; son calendrier vient des paramètres de cette race. Une couveuse peut contenir des chargements de races différentes. |
| R-I-11  | Couveuse **manuelle** : tant qu'elle contient des œufs, des tâches de retournement sont générées [N fois/jour] jusqu'au jour d'arrêt du retournement de la race [J18] ; chaque tâche faite enregistre qui et quand. Couveuse **automatique** : aucune tâche de retournement. |

## Mirage, retraits, éclosion, clôture

| ID      | Règle                                                                                                                                          |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| R-E-1   | Mirage : `fécondés + clairs + morts + douteux = examinés` ; `examinés ≤ présents`.                                                            |
| R-E-2   | Chaque retrait a une quantité > 0, un motif et un jour d'incubation (pré-rempli = date − J0, modifiable).                                     |
| R-E-3   | Σ retraits + Σ éclos ≤ chargés à tout moment.                                                                                                 |
| R-E-4   | Le motif « non fécondé » après [J10] est accepté mais signalé (probablement une mort embryonnaire précoce).                                   |
| R-E-5   | Éclosion : `vivants + faibles + morts à l'éclosion = éclos` ; les faibles sont comptés vivants pour la sortie sauf décision contraire.       |
| R-E-6   | **Clôture** possible à partir de [J24] (ou avant avec motif) : tout œuf restant doit recevoir un motif ; après clôture `chargés = retirés + éclos` (invariant). |
| R-E-7   | Un chargement clos est en lecture seule ; une erreur se corrige par une opération de correction motivée (journal).                             |

## Sortie, lots d'élevage, poussinières

| ID      | Règle                                                                                                                                     |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| R-L-1   | Une sortie de couveuse crée ou complète un lot d'élevage ; elle porte, par chargement, la quantité sortie. Σ sorties d'un chargement ≤ vivants éclos. |
| R-L-2   | Un lot reçoit des sorties d'un même jour et d'**une même race** seulement (sinon nouveau lot) ; si plusieurs chargements/lots d'œufs, `origines mélangées = vrai`. |
| R-L-3   | La date d'éclosion d'un lot = date de la première éclosion de ses chargements ; l'âge en découle.                                         |
| R-L-4   | Effectif courant = initial + entrées − décès − ventes livrées − réformes − sorties par tri − promotions ± ajustements ; jamais négatif.    |
| R-L-5   | Tri par sexe : le lot parent diminue, le(s) sous-lot(s) héritent date d'éclosion, origines et parent.                                    |
| R-L-6   | Promotion : N mâles et M femelles passent au groupe de reproducteurs de la race du lot ; le lot diminue de N + M ; l'entrée « né ici » hérite la date d'éclosion du lot (R-C-2). |
| R-L-7   | L'occupation d'une poussinière ne dépasse pas sa capacité sans confirmation.                                                              |
| R-L-8   | La sortie propose la vaccination J1 du protocole ; elle peut être reportée mais reste une tâche ouverte.                                  |

## Ventes

| ID      | Règle                                                                                                                                       |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| R-V-1   | Prix d'une ligne = prix de la grille valide à la date de commande pour (race, produit, tranche d'âge, sexe) — à défaut le prix « toutes races » ; modifiable avec motif ; copié. |
| R-V-2   | Tranche d'âge d'un sujet à une date D = tranche contenant `D − date d'éclosion du lot`.                                                     |
| R-V-3   | Disponible certain (lot, D) = effectif courant − réservations actives sur ce lot (− mortalité prévue si activée, affichée à part).          |
| R-V-4   | Disponible prévu (chargement, D) = poussins attendus du chargement − réservations sur ce chargement ; marqué « prévision ». Une réservation ne pèse que sur sa source : elle ne retire rien du stock présent tant que le chargement n'est pas éclos ; une ligne en liste d'attente ne réserve rien. |
| R-V-5   | Une réservation ne modifie pas l'effectif physique ; une **livraison** le diminue.                                                          |
| R-V-6   | Livré ≤ commandé par ligne ; statut = partiellement livrée tant que livré < commandé.                                                       |
| R-V-7   | Annulation : réservations libérées ; acompte conservé en avoir client ou remboursé (choix explicite).                                       |
| R-V-8   | Quand une éclosion réelle est inférieure au prévu, les réservations sont servies par ordre de commande et les manques génèrent une alerte. |
| R-V-9   | Chiffre d'affaires = Σ livraisons valorisées ; encaissements = Σ paiements ; solde client = Σ livraisons − Σ paiements (négatif = avance). |
| R-V-10  | Une commande non payée n'est jamais comptée comme encaissement.                                                                             |
| R-V-11  | Disponible en œufs (race, type, D) = stock valide à D selon R-P-11 + ponte prévue jusqu'à D − réservations − réserve couveuse [places libres prévues] ; la part « ponte prévue » est marquée prévision. Chaque œuf compte une seule fois : « à couver » s'il est encore bon à couver à D, sinon « à manger » ; une commande d'œufs à manger peut compléter sa part avec des œufs à couver, qui diminuent d'autant. |
| R-V-12  | Une livraison d'œufs sort des collectes précises (FIFO par défaut) et respecte R-P-10/R-P-11.                                              |

## Dépenses et stocks

| ID      | Règle                                                                                                                          |
| ------- | ------------------------------------------------------------------------------------------------------------------------------ |
| R-D-1   | Une dépense a date, catégorie, montant > 0 et auteur ; justificatif facultatif.                                                 |
| R-D-2   | Un modèle mensuel génère au plus une dépense « à confirmer » par mois ; elle ne compte dans les totaux qu'une fois confirmée.    |
| R-D-3   | Stock d'un article = Σ mouvements ; une sortie ne rend jamais le stock négatif (sauf ajustement d'inventaire motivé).            |
| R-D-4   | Un achat lié à un article crée la dépense **et** l'entrée en stock dans la même transaction.                                   |
| R-D-5   | Une consommation est marquée « mesurée » ou « estimée » ; les indicateurs les affichent séparément.                            |
| R-D-6   | Coût de revient d'un lot = coûts affectés au lot / sujets produits, seulement si des coûts sont affectés (sinon `null`).        |

## Santé

| ID      | Règle                                                                                                                         |
| ------- | ----------------------------------------------------------------------------------------------------------------------------- |
| R-S-1   | Un décès est rattaché à un lot ou à un groupe de reproducteurs, avec quantité, date, cause suspectée et/ou confirmée (champs distincts).        |
| R-S-2   | Un traitement a une cible (lot ou groupe de reproducteurs), un produit, une dose + unité **saisies** et l'**origine du conseil** obligatoire. |
| R-S-3   | L'application ne propose jamais de dose calculée.                                                                             |
| R-S-4   | Un remède traditionnel affiche toujours son niveau de validation ; il n'est jamais présenté comme efficace.                    |
| R-S-5   | Signes graves ou mortalité du jour > [3 %] d'un lot → bandeau « consulter rapidement un vétérinaire » + biosécurité.          |
| R-S-6   | Un produit avec délai d'attente bloque l'ajout d'une ligne de vente du lot traité pendant ce délai (avertissement + confirmation). |

## Abonnements

| ID      | Règle |
| ------- | ----- |
| R-AB-1  | L'état d'un abonnement se déduit de ses dates : essai, actif, à renouveler (délai après la fin), terminé, offert (sans fin), suspendu. Un nouvel élevage commence par un essai dont la durée est un réglage. |
| R-AB-2  | Après le délai, ou en cas de suspension, l'élevage consulte sans saisir ; rien n'est effacé et les saisies hors ligne attendent le renouvellement. Retirer l'accès d'un membre reste possible. |
| R-AB-3  | Un renouvellement suit la période en cours, délai compris, sans perdre de jour payé ; si les saisies étaient bloquées, il commence le jour même. La même demande ne compte jamais deux fois. |
| R-AB-4  | Prix = (base + prix par collaborateur × places) × mois − remise de durée ; le montant noté est figé, un nouveau tarif ne le change pas. |
| R-AB-5  | Comptes actifs ≤ places de l'abonnement ; sans limite pendant l'essai ou si l'abonnement est offert. |
| R-AB-6  | Seule la dernière opération en vigueur s'annule, avec un motif ; l'état d'avant revient et la ligne reste dans l'historique. |
| R-AB-7  | Les routes de la plateforme sont réservées aux comptes de `PLATFORM_ADMINS` ; un administrateur d'élevage n'y a pas accès. |
| R-AB-8  | Un lien de nouveau mot de passe créé par la plateforme sert une fois, expire en 24 h et apparaît dans le journal de l'élevage. |

## Site d'annonces

| ID      | Règle |
| ------- | ----- |
| R-PA-1  | Publier ne demande pas de compte : un code reçu sur WhatsApp prouve le numéro (10 minutes, 5 essais, nouvel envoi après 60 secondes, 5 envois par heure) et ouvre un accès de 24 heures. Si WhatsApp est en panne, la personne publie quand même mais ne gère pas ses annonces ; la plateforme vérifie le numéro avant de mettre en ligne. |
| R-PA-2  | Prix = prix d'un mois × nombre de mois − remise de la durée. Il est figé à la demande ; un prix qui a changé fait refuser l'envoi. Un prix à 0 avec un numéro prouvé met l'annonce en ligne tout de suite. |
| R-PA-3  | La durée commence le jour où la plateforme confirme le paiement. Un paiement se décide une seule fois. Une prolongation s'ajoute après le dernier jour payé. Un refus garde son motif. |
| R-PA-4  | L'état d'une annonce vient de ses dates : elle quitte le site le lendemain de son dernier jour, sans tâche de nuit. |
| R-PA-5  | Le même envoi répété ne crée pas de deuxième annonce. Dix annonces en attente de paiement au plus par numéro. |
| R-PA-6  | Le numéro du vendeur n'est pas dans la page : il se donne à la demande, annonce par annonce, et chaque demande est comptée. |
| R-PA-7  | Une annonce vendue reste visible quelques jours, sans le numéro ; une annonce retirée disparaît tout de suite. Le temps payé continue de courir et l'annonce peut être remise jusqu'à sa fin. |
| R-PA-8  | Le vendeur reçoit un message WhatsApp quand l'annonce est en ligne ou prolongée, quand le paiement est refusé, et une fois avant la fin. Jamais la nuit. |
| R-PA-9  | Seule la plateforme confirme un paiement, retire une annonce, bloque un numéro et change les réglages. Bloquer un numéro retire toutes ses annonces. |
| R-PA-10 | Un visiteur peut signaler une annonce ou écrire à la plateforme ; chaque signalement et chaque message se marque « traité ». |
| R-PA-11 | Le tableau de bord compte l'argent confirmé, les annonces déposées, les nouveaux numéros, les vues et les numéros demandés, au jour du pays du site. Une période (7 jours, 30 jours, 12 mois) se compare à la précédente de même longueur ; si celle-ci est vide, aucun pourcentage n'est écrit. |
| R-PA-12 | Le site naît gratuit : la plateforme allume « Annonces payantes » quand elle le décide. Gratuite, une annonce au numéro prouvé part tout de suite, pour la plus courte durée proposée, et se prolonge sans jamais dépasser une durée d'avance ; vingt annonces gratuites en ligne au plus par numéro. Allumer le paiement ne touche pas les annonces déjà en ligne. |
| R-PA-13 | Le site se lit en français ou en arabe, écrit de droite à gauche : pages, erreurs et administration. Le choix reste sur l'appareil ; sans choix, un navigateur en arabe ouvre le site en arabe. Le vendeur reçoit ses messages WhatsApp dans la langue de sa dernière connexion par code. Les textes des vendeurs ne sont pas traduits ; une catégorie sans nom arabe montre son nom français. |
| R-PA-14 | Les photos vont dans le stockage de fichiers réglé par la plateforme. S'il ne répond pas, la photo reste dans la base et part plus tard : une annonce ne perd jamais sa photo. |
| R-PA-15 | L'annonceur donne son prénom et son nom. Ils s'affichent sur la fiche de l'annonce et dans l'administration, qui peut chercher par nom. Une annonce déposée avant cette règle reste en ligne sans nom ; il se complète en la modifiant. |
| R-PA-16 | Chaque photo reçue est analysée par l'antivirus, puis réécrite à partir de ses seuls pixels : 1 280 pixels au plus, format WebP, sans lieu ni date de prise de vue. Un virus la fait refuser ; un antivirus en panne aussi, et la personne réessaie. Les listes montrent une version de 480 pixels. Sans antivirus réglé, la photo est seulement réécrite. |
