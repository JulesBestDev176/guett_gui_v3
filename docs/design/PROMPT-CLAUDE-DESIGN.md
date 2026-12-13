# Prompt pour Claude Design — Guett Gui V3

> À copier tel quel dans Claude Design. Le prompt décrit **le besoin, les utilisateurs et les écrans** ; le design (style, palette précise, typographie, composants) est à proposer par Claude Design.

---

Conçois l'interface d'une **application mobile (PWA)** de gestion d'un **élevage de volailles** au Sénégal, nommée **Guett Gui**.

## Ce qu'on attend du design

- **Simple et facile à utiliser** : un éleveur doit comprendre chaque écran sans formation.
- **UI/UX moderne**, épurée, agréable.
- **Couleur principale : orange** (pour le moment). Le reste du style est libre : propose ce qui sert le mieux l'usage.
- **Mobile d'abord** ; une version bureau pour quelques écrans.

## Qui l'utilise et dans quelles conditions

- Plusieurs **associés** gèrent ensemble le même élevage. Un **administrateur** gère les membres ; les **gestionnaires** font tout le reste ; un **lecteur** peut seulement consulter.
- Ce sont des éleveurs, pas des informaticiens. L'interface est en **français simple**.
- Ils utilisent l'application **sur leur téléphone**, souvent **dehors, au soleil, d'une main**, parfois **sans réseau**.
- Les saisies du quotidien (ponte, mirage, décès, vente) doivent se faire **en quelques secondes**.

## Ce que fait l'application (le métier)

- **Races** : l'éleveur crée ses propres races (ex. Goliath, Rainbow). Les œufs, les couveuses, les lots et les ventes sont suivis **par race**.
- **Reproducteurs** : coqs et poules regroupés en groupes (environ 1 coq pour 4 poules). Ils peuvent être achetés ou nés à l'élevage.
- **Ponte** :
  - environ 5 œufs ramassés par jour ;
  - les œufs sont regroupés en **lots de quelques jours** (7 jours aujourd'hui, durée modifiable) ;
  - un œuf n'est **plus bon à couver après 7 jours** ;
  - un œuf pondu dans un groupe sans coq est **non fécondé** : il ne sert qu'à la consommation.
- **Couveuses** :
  - chacune a son **nombre de places** et est **automatique ou manuelle** ;
  - dans une couveuse manuelle, il faut **retourner les œufs** plusieurs fois par jour et cocher chaque retournement ;
  - les couveuses sont remplies **en continu** : plusieurs chargements y cohabitent, chacun à sa date.
- **Cycle d'un chargement** :
  - **mirage à J7** pour retirer les œufs non fécondés, puis on remplit les places libérées ;
  - **éclosion à partir de J21** ;
  - les poussins restent 24 h, sont **vaccinés**, puis vont en **poussinière** dans un **lot** ;
  - à **J24**, on retire les œufs non éclos et on note la cause.
- **Taux suivis** : ponte, fécondité, éclosion, mortalité. Les taux sont toujours montrés avec leur base de calcul, et on affiche « pas assez de données » plutôt qu'un faux 0 %.
- **Ventes** :
  - de **poussins et sujets selon l'âge** (1 jour, 1 semaine, 1 mois… adulte), chaque âge ayant son prix ;
  - **d'œufs**, à couver ou de consommation.
- **Clients** : ils viennent des **réseaux sociaux**, du **quartier**, ou **appellent directement**. Ils passent des **commandes**, souvent pour des poussins qui ne sont **pas encore éclos**. L'application doit donc **prévoir les éclosions par date** pour savoir ce qu'on peut promettre.
- **Paiements** : acomptes, livraisons partielles, soldes ; paiement par **Wave, Orange Money, espèces**. Montants en **FCFA**.
- **Gestion** :
  - **dépenses**, dont les dépenses mensuelles (aliment, électricité, santé) ;
  - **stocks** d'aliment et de produits ;
  - **santé** : maladies, traitements, vaccins.
- **Prévisions** : par exemple « vous aurez besoin d'une deuxième couveuse » ou « gardez 6 femelles de ce lot pour renouveler ».
- **Hors ligne** : on peut saisir sans réseau ; l'envoi se fait au retour du réseau, et l'utilisateur doit voir ce qui est **en attente**.

## Deux exigences visibles partout

1. **Qui a fait quoi** : sur chaque liste et chaque fiche, on voit qui a ajouté, modifié, vendu, livré ou encaissé, et quand. Chaque fiche a un **historique**. L'accueil montre l'**activité récente des associés**.
2. **Le prévu ne se confond jamais avec le réel** : une quantité prévue (poussins attendus, disponibilités futures) est clairement marquée comme une prévision.

Également : les états importants (œuf frais / bientôt périmé / périmé, retard, décès) ne doivent pas reposer **uniquement sur la couleur**.

## Navigation souhaitée (à améliorer si tu as mieux)

- **Accès rapide** aux 5 espaces principaux : **Aujourd'hui, Œufs, Couveuses, Lots, Plus** (Ventes, Argent, Santé, Stocks, Rapports, Paramètres…).
- Une **action rapide** toujours accessible pour : Ponte, Décès, Vente rapide, Dépense, Commande.
- Visibles en permanence : l'**état de synchronisation** et les **alertes**.

## Écrans à concevoir

### Prioritaires (dans cet ordre)

1. **Aujourd'hui** — tout ce qu'il faut savoir et faire aujourd'hui, avec une action en un toucher pour chaque tâche :
   - **chiffres clés** : œufs en stock, places libres en couveuse, poussins, argent à encaisser ;
   - **alertes urgentes** (ex. « 6 œufs périment demain ») ;
   - **tâches du jour** : saisir la ponte, mirage d'un chargement, retournement à cocher, poussins à sortir, commande à livrer ;
   - **activité récente** des associés.
2. **Saisie de la ponte** — date, groupe, nombre d'œufs ramassés, œufs abîmés éventuels. Le lot d'œufs est attribué automatiquement. Le plus rapide possible.
3. **Couveuses et chargement d'une couveuse** :
   - pour chaque couveuse : remplissage, places libres, prochaine échéance, prochain retournement si elle est manuelle ;
   - pour charger, l'application **propose les œufs les plus anciens encore valables** et annonce les dates de mirage et d'éclosion ;
   - elle **refuse** clairement les œufs trop vieux ou un chargement qui dépasse les places.
4. **Suivi d'un chargement** — calendrier J0 → J24, œufs présents, actions (mirer, retirer, remplacer, éclosions, sortir, clôturer).
   - **Mirage** : examinés, fécondés, clairs, morts, douteux, avec contrôle que le total est juste ; ensuite « X places libérées, compléter ».
   - **Bilan** avec ses taux.
5. **Sortie des poussins** — combien, vers quel lot (nouveau ou existant), quelle poussinière, vaccination du premier jour.
6. **Disponibilités** — pour une date, une race et un âge : ce qui est certain, ce qui est prévu, ce qui est déjà réservé, ce qui reste disponible, et le prix. Les œufs y figurent aussi. On peut **partager l'offre sur WhatsApp**.
7. **Nouvelle commande et vente rapide** :
   - choix ou création express du client (nom + téléphone + d'où il vient) ;
   - articles : poussins/sujets ou œufs, race, âge, quantité, prix proposé automatiquement ;
   - acompte et moyen de paiement, reste à payer ;
   - la vente rapide tient sur un seul écran.

### Ensuite

- Fiche d'un **lot de poussins** : effectif, origines, décès, santé, ventes, historique.
- **Reproducteurs et groupes**.
- **Fiche commande** : livraisons, paiements, solde.
- **Fiche client**.
- **Argent** : encaissements, dépenses du mois, dépenses mensuelles à confirmer, qui doit quoi.
- **Santé** et **stocks**.
- **Planification** : capacité des couveuses comparée à la ponte, renouvellement des reproducteurs, prévisions.
- **Indicateurs** et **rapports**, dont un rapport par associé.
- **Fil d'activité** complet.
- **Alertes**.
- Opérations **en attente d'envoi**.
- **Paramètres** : élevage, races, membres et invitations, prix, durées.
- **Connexion, inscription, invitation** d'un associé, et **première configuration** (races, reproducteurs, groupes, couveuses).

### États à prévoir pour les écrans prioritaires

Chargement, **vide** (avec l'action pour commencer), **erreur**, **accès refusé** (lecteur), **hors ligne**.

## Données d'exemple à utiliser

- **Associés** : Moussa (admin), Awa, Ibrahima.
- **Races** : Goliath et Rainbow.
- **Couveuses** : « Couveuse 1 » (56 places, automatique) et « Couveuse 2 » (30 places, manuelle).
- **Clients** : Fatou Ndiaye (quartier), Cheikh Sarr (Facebook), Mame Diarra (appel).
- **Montants** en FCFA, par exemple `12 500 FCFA`.

## Livrables attendus

1. Ta **proposition de style** (couleurs autour de l'orange, typographie, composants de base), en expliquant tes choix.
2. Les **7 écrans prioritaires** en mobile, avec leurs états, et **Aujourd'hui** et **Couveuses** en version bureau.
3. Un **prototype cliquable** du parcours : Aujourd'hui → saisir la ponte → Couveuses → charger → suivi du chargement → mirage.
4. Tes **suggestions d'amélioration** de l'expérience (ce qui pourrait être encore plus simple).
