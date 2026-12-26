# Ngunu gui — Cahier des charges fonctionnel V3

**Version :** 3.0 · **Date :** 12/12/2026 · **Statut :** référence pour la génération de l'application
**Remplace :** cahier des charges v1.0 (copie dans [reference/v2](../reference/v2/cahier-des-charges-v1.md)), dont il garde les principes et qu'il recentre sur le fonctionnement réel de l'élevage.

> Ce document décrit le **besoin**. Les choix techniques sont dans [docs/architecture](../architecture/README.md) et [docs/adr](../adr/README.md). Les points encore ouverts sont dans [QUESTIONS.md](QUESTIONS.md) : aucun ne bloque la conception, chacun a une valeur par défaut.

---

## 1. Contexte

L'élevage produit et vend des volailles de **une ou plusieurs races, définies par l'éleveur** (ex. Goliath, Rainbow…) : sujets vivants de tout âge et **œufs** (fécondés à couver comme non fécondés). Plusieurs associés gèrent ensemble **un même élevage** et doivent voir les mêmes données.

L'application **ne suppose aucune race** : l'éleveur crée ses races et leurs paramètres. Chaque groupe de reproducteurs, lot d'œufs, chargement et lot de poussins appartient à **une race**, ce qui permet d'avoir en parallèle un lot Goliath, un lot Rainbow, etc.

Fonctionnement actuel déclaré (c'est **la méthode de cet éleveur**, pas une règle de l'application : tout ce qui suit est paramétrable) :

| Sujet                | Méthode actuelle                                                                                                                       | Dans l'application                                          |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Races                | Goliath aujourd'hui, d'autres possibles                                                                                                | Races libres, créées par l'éleveur                          |
| Reproducteurs        | **1 mâle pour 4 femelles** ; plusieurs générations de reproductrices peuvent coexister                                                 | Ratio indicatif paramétrable                                |
| Origine des mâles    | Achetés à d'autres éleveurs (lignées extérieures)                                                                                      | Préférence de renouvellement : mâle et femelle peuvent être **achetés ou nés ici** |
| Origine des femelles | Gardées parmi les poussins de l'élevage                                                                                                | idem                                                        |
| Ponte                | Collecte **chaque jour** ; environ **5 œufs/jour** aujourd'hui                                                                         | —                                                           |
| Lot d'œufs           | **7 jours de ponte = un lot** (pourra devenir 2 jours avec plus de reproducteurs)                                                      | **Durée de lot paramétrable** (en jours)                    |
| Conservation         | Un œuf gardé **plus de 7 jours** hors couveuse **n'est plus valable** pour l'incubation                                                | Durée max paramétrable                                      |
| Couveuses            | Une ou plusieurs, **automatiques ou manuelles**, chacune avec son **nombre de places** ; remplies **en continu**                        | Type et capacité par couveuse                               |
| Mirage               | À **J7** : on retire les œufs non fécondés, puis on **complète** la couveuse                                                           | Jour par race                                               |
| Éclosion             | À partir de **J21** ; poussins **24 h** dans la couveuse, puis **vaccinés** et déplacés en **poussinière**                             | Jours par race                                              |
| Clôture              | À **J24**, retrait des œufs non éclos avec leur **cause**                                                                              | Jour par race                                               |
| Clients              | Viennent des **réseaux sociaux** (WhatsApp, Facebook, TikTok…), du **quartier**, ou appellent directement (ont le **numéro**) ; commandent parfois à l'avance | Canaux d'arrivée paramétrables                    |
| Produits vendus      | Sujets selon l'**âge** (1 jour, 1 semaine, 1 mois… adulte), **œufs fécondés** (à couver) et **œufs non fécondés** (consommation)       | Grille de prix par race, produit et âge                     |
| Dépenses             | Aliment, vitamines, médicaments, soins, matériel, électricité… ; **chaque mois** : aliment, électricité, santé (si le stock est épuisé) | Dépenses mensuelles récurrentes                             |
| Traçabilité          | Entre associés, il faut **toujours voir qui a ajouté, modifié, vendu, encaissé quoi**                                                  | Auteur visible sur chaque écran (R-T-10)                    |

## 2. Objectifs

1. **Tout centraliser** pour les associés : cheptel, ponte, couveuses, poussins, lots, santé, clients, ventes, dépenses.
2. **Tracer** chaque œuf de sa collecte à son lot de poussins, et chaque poussin vendu jusqu'à son lot d'origine.
3. **Ne jamais incuber un œuf périmé** (> 7 jours) et **ne jamais laisser une place de couveuse vide** sans le savoir.
4. **Connaître les taux** : ponte, fécondité, éclosion, viabilité, mortalité, et leurs causes.
5. **Savoir à l'avance** combien de poussins de chaque race et de chaque âge, et combien d'œufs, seront disponibles à une date, pour répondre aux clients et prendre des commandes.
6. **Gérer l'argent** : ventes, acomptes, encaissements, dettes clients, dépenses (dont mensuelles), marge.
7. **Prévoir** : remplacement des mâles et des femelles, besoin d'augmenter le cheptel, besoin d'acheter une couveuse, besoin en aliment.
8. **Historique sanitaire** : maladies, décès, traitements, vaccins, par lot ou par animal.
9. Une **PWA mobile d'abord**, utilisable au poulailler, même avec un réseau faible.

## 3. Principes métier (non négociables)

| #   | Principe                                                                                                                                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| P1  | **Traçabilité** : toute donnée est rattachée à une date, un auteur et un objet (lot, animal, chargement, commande…).                             |
| P2  | **Rien ne disparaît** : une saisie validée se corrige par une opération inverse motivée, jamais par un effacement. Tout est au journal.          |
| P3  | **Pas de mélange invisible** : un chargement de couveuse peut contenir des œufs de plusieurs jours de collecte, mais chaque origine reste connue. |
| P4  | **Réel ≠ prévu** : toute prévision est marquée comme telle (couleur, libellé, hypothèses affichées).                                             |
| P5  | **Pas de taux inventé** : un taux sans dénominateur suffisant n'est pas calculé (« données insuffisantes »), jamais affiché à 0 %.               |
| P6  | **Aide, pas prescription** : l'application ne calcule aucune dose de médicament et ne pose aucun diagnostic.                                     |
| P7  | **Paramétrable** : 7 jours, J7, J21, J24, ratio 1:4, tranches de prix… sont des paramètres de l'élevage, pas du code.                             |
| P8  | **L'éleveur décide** : alertes et recommandations ne déclenchent jamais d'action automatique sur les animaux ou l'argent.                         |
| P9  | **Qui a fait quoi, toujours visible** : chaque élément affiche qui l'a ajouté, modifié, vendu, livré ou encaissé, et quand ; chaque fiche a son historique. |
| P10 | **Aucune méthode imposée** : races, durées, ratios, origine des reproducteurs, canaux clients sont des choix de l'éleveur ; la méthode actuelle sert seulement de valeurs par défaut. |

## 4. Utilisateurs et droits

Un **élevage** regroupe des **membres** (les associés). Un compte peut appartenir à plusieurs élevages (préparé, pas exposé au départ).

| Rôle             | Peut                                                                                                                         | Ne peut pas                                           |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| **Administrateur** | Tout, y compris : inviter/retirer des membres, changer les rôles, modifier les paramètres de l'élevage, voir le journal complet | Retirer le dernier administrateur                     |
| **Gestionnaire**   | Toutes les opérations métier : cheptel, ponte, couveuses, poussins, santé, stocks, clients, ventes, dépenses, rapports       | Gérer les membres, les rôles, les paramètres sensibles |
| **Lecteur** (option) | Consulter tableaux de bord et rapports                                                                                   | Saisir ou modifier                                    |

Détail par ressource : [07-roles-et-permissions.md](07-roles-et-permissions.md).

## 5. Périmètre fonctionnel (modules)

| Module | Nom                                   | Priorité |
| ------ | ------------------------------------- | -------- |
| M01    | Élevage, membres, rôles, journal      | MVP      |
| M02    | Paramètres et référentiels            | MVP      |
| M03    | Cheptel reproducteur et générations   | MVP      |
| M04    | Groupes de reproduction               | MVP      |
| M05    | Ponte quotidienne et lots d'œufs (durée paramétrable) | MVP |
| M06    | Stock d'œufs et péremption (7 j)      | MVP      |
| M07    | Couveuses et chargements continus     | MVP      |
| M08    | Mirage J7, retraits, clôture J24      | MVP      |
| M09    | Éclosion, sortie à 24 h, vaccination, poussinières | MVP |
| M10    | Lots d'élevage (croissance, tri, mortalité) | MVP |
| M11    | Clients, grille de prix par âge       | MVP      |
| M12    | Commandes, réservations, disponibilités prévues | MVP |
| M13    | Livraisons, paiements, dettes clients | MVP      |
| M14    | Dépenses, dépenses mensuelles, fournisseurs | MVP |
| M15    | Stocks (aliment, vitamines, médicaments, vaccins, matériel) | V1 |
| M16    | Santé : épisodes, décès, traitements, vaccins | V1 |
| M17    | Tableau de bord, indicateurs, rapports, exports | V1 |
| M18    | Planification : renouvellement, capacité, besoins | V1 |
| M19    | Alertes, tâches du jour, notifications push | MVP (alertes) / V1 (push) |
| M20    | Hors connexion et synchronisation     | V1       |
| M21    | Assistant IA, météo, alertes sanitaires externes | V2 (plus tard) |

**MVP** = ce qu'il faut pour remplacer le cahier papier au plus vite (voir [ROADMAP](../plan/ROADMAP.md)).

## 6. Exigences par module

Les règles détaillées et numérotées sont dans [02-regles-metier.md](02-regles-metier.md) ; le déroulé jour par jour est dans [01-processus-metier.md](01-processus-metier.md).

### M01 — Élevage, membres, journal

- Création de l'élevage par le premier administrateur (assistant de démarrage : nom, **pays** — Sénégal par défaut — qui pré-remplit devise XOF/FCFA, fuseau `Africa/Dakar`, langue, indicatif +221 et moyens de paiement, tous modifiables ; logo).
- Invitation d'un associé par lien (téléphone ou e-mail) avec rôle ; activation/désactivation ; changement de rôle.
- Connexion individuelle (e-mail ou téléphone + mot de passe), sessions par appareil, déconnexion de tous les appareils.
- Journal : qui, quoi, quand, objet, avant/après, motif. Filtrable par membre, objet, période. Tous les membres voient le journal des objets métier ; l'administrateur voit aussi les changements de membres et de paramètres.
- **Traçabilité visible partout (P9)** : chaque liste et chaque fiche affiche l'auteur et la date de création, de dernière modification et des actions clés (« Ajouté par Awa le 12/12 », « Vendu par Moussa », « Livré par Ibou », « Encaissé par Awa ») ; chaque fiche a un onglet **Historique** (toutes les modifications, avant/après) ; l'accueil montre l'**activité récente des associés** ; un rapport donne ventes, encaissements et dépenses **par membre**.

### M02 — Paramètres et référentiels

Paramètres de l'**élevage** (valeurs par défaut = méthode actuelle) :

| Paramètre                                   | Défaut                         |
| ------------------------------------------- | ------------------------------ |
| **Durée d'un lot d'œufs**                   | 7 jours (ex. 2 jours plus tard) |
| Durée max de conservation avant couvaison   | 7 jours                        |
| Seuil d'alerte « œufs bientôt périmés »     | 5 jours                        |
| Durée max de vente des œufs de consommation | 21 jours (à confirmer)         |
| Ratio indicatif mâle/femelles               | 1:4                            |
| Préférence d'origine des mâles              | achat externe                  |
| Préférence d'origine des femelles           | gardées dans l'élevage         |
| Tranches d'âge de vente                     | 1 j, 1 sem, 2 sem, 1 mois, 2 mois, 3 mois, 4 mois, 5 mois, adulte |
| Moyens de paiement                          | selon le pays (Sénégal : Espèces, Wave, Orange Money, Free Money, virement, autre) |
| Canaux d'arrivée des clients                | WhatsApp, Facebook, Instagram, TikTok, quartier/voisinage, appel direct (a mon numéro), bouche-à-oreille, client déjà connu, autre |

Paramètres **par race** (créés par l'éleveur ; l'assistant propose des valeurs de départ modifiables, jamais une race imposée) :

| Paramètre                                   | Valeur de départ proposée      |
| ------------------------------------------- | ------------------------------ |
| Jour du mirage de fécondité                 | J7                             |
| Second mirage (facultatif)                  | désactivé (J14 si activé)      |
| Début d'éclosion                            | J21                            |
| Temps de repos des poussins en couveuse     | 24 h                           |
| Clôture du chargement (retrait non éclos)   | J24                            |
| Durée max de conservation (si différente de l'élevage) | — (hérite)          |
| Âge de maturité des femelles (indicatif)    | à saisir                       |
| Durée d'utilisation d'un mâle avant alerte  | à saisir                       |
| Consommation d'aliment par tranche d'âge    | à saisir (sinon mesurée)       |

Référentiels modifiables : **races** (aucune imposée), lignées, motifs de retrait d'œufs, défauts d'œufs, causes de mortalité, symptômes, catégories de dépenses, catégories de stock, unités, protocoles de vaccination, canaux d'arrivée des clients.

### M03 — Cheptel reproducteur et générations

- Fiche animal : bague/numéro, nom, sexe, race, lignée, **génération** (G0 = acheté, G1, G2… calculée), date de naissance ou âge estimé, origine (acheté / né ici), fournisseur et prix si acheté, père et mère si connus, lot d'élevage d'origine si né ici, statut (en croissance, reproducteur actif, au repos, isolé, malade, vendu, mort, réformé), photo, notes.
- **Mâle ou femelle acheté** : lié à un fournisseur et à une lignée déclarée (inconnue possible, signalée) ; date d'introduction ; date de remplacement envisagée.
- **Mâle ou femelle né ici** : issu d'un lot d'élevage (« promotion » d'un sujet du lot en fiche individuelle), parenté **probable** déduite (voir §M04).
- Aujourd'hui l'éleveur achète ses mâles et garde ses femelles : c'est une **préférence** (paramètre) qui oriente les recommandations du plan de renouvellement, pas une contrainte de saisie.
- Historique des événements (achat, naissance, entrée en reproduction, changement de groupe, isolement, maladie, vente, décès, réforme).

### M04 — Groupes de reproduction

- Groupe : code, nom, emplacement, **race** (une par groupe ; un croisement se déclare comme une race, ex. « Goliath × Rainbow »), mâles et femelles **affectés avec dates de début/fin**, statut.
- Un groupe **sans mâle** (ou dont le mâle est retiré) produit des **œufs non fécondés** : ses collectes ne vont qu'à la consommation ou à la vente d'œufs de consommation.
- Composition retrouvable **à n'importe quelle date** (pour savoir quels mâles ont pu féconder les œufs d'une collecte).
- Ratio affiché vs paramètre (1:4) ; alertes : groupe sans mâle, ratio hors tolérance, mâle utilisé depuis trop longtemps, fécondité en baisse.
- **Contrôle de consanguinité** à chaque affectation : un mâle ne doit pas être mis avec ses filles ou petites-filles (certaines ou probables), ni avec des femelles dont le père probable vient de la même lignée. Le système avertit, explique, signale les données manquantes ; l'éleveur confirme et sa décision est tracée.

### M05 — Ponte quotidienne et lots d'œufs

- Saisie **du jour** en quelques secondes : groupe (pré-sélectionné s'il n'y en a qu'un ; la race en découle), œufs collectés, dont cassés / fêlés / sales / déformés / autres défauts, notes.
- Les œufs **aptes** = collectés − défauts. Ils entrent en stock à la date de collecte, avec leur **nature** : **fécondables** (groupe avec au moins un mâle actif ce jour-là) ou **non fécondés** (groupe sans mâle).
- Le **lot d'œufs** couvre une **période de N jours** (paramètre, 7 aujourd'hui) **par race** (et par groupe s'il y en a plusieurs) ; il est créé automatiquement à la première collecte de la période (code `L-GOL-2026-012`) et reçoit les collectes de la période. Changer N s'applique aux lots suivants ; le lot en cours se termine à la date du changement.
- Chaque collecte journalière reste une **sous-partie datée** du lot : c'est elle qui porte l'âge et la péremption.
- Correction d'une collecte : opération d'ajustement motivée.

### M06 — Stock d'œufs, péremption et destinations

- Stock par race, par lot et par jour de collecte, avec âge en jours, nature (fécondable / non fécondé), badge « frais / bientôt périmé / périmé (pour couver) ».
- Sorties : mise en couveuse, **vente d'œufs à couver (fécondés)**, **vente d'œufs de consommation (non fécondés ou trop vieux pour couver)**, consommation de la maison, perte, périmé, ajustement — toujours avec quantité, motif et **auteur**.
- Un œuf de plus de **N jours** (paramètre, 7) est **refusé** à la mise en couveuse et à la vente comme œuf à couver, sans exception ; il reste vendable en œuf de consommation jusqu'à la durée max de consommation.
- Un œuf **non fécondé** n'est jamais proposé pour la couveuse ni vendu comme œuf à couver.
- Alerte quotidienne : œufs qui atteignent le seuil d'alerte, œufs périmés encore en stock.
- Proposition de chargement **FIFO** : les œufs les plus anciens encore valides d'abord, de la race choisie.

### M07 — Couveuses et chargements continus

- Couveuse : nom, **type automatique ou manuelle**, **nombre de places** propre à chaque couveuse (ex. 56), modèle, date d'achat, état (active, maintenance, hors service), fait éclosoir ou non.
- Couveuse **manuelle** : l'application génère les rappels de **retournement** (N fois par jour, paramètre de la couveuse) et de contrôle de température/humidité ; l'éleveur coche « fait » (auteur et heure tracés). Couveuse **automatique** : pas de rappel de retournement, contrôle quotidien simple.
- La couveuse n'a pas de « session » obligatoire : elle reçoit des **chargements** (ajouts) au fil de l'eau. Chaque chargement est d'**une seule race**, a sa date/heure, ses origines (collectes, lots, quantités, âge des œufs à l'entrée), son auteur, et **son propre calendrier** issu des paramètres de sa race : mirage J7, début d'éclosion J21, sortie J22, clôture J24. Une couveuse peut contenir des chargements de races différentes en même temps.
- **Occupation en temps réel** : œufs présents, places libres, taux de remplissage, segmenté par chargement.
- Refus de dépasser la capacité ; seul un administrateur peut forcer avec motif (journalisé).
- **Places libérées** (mirage, casse, clôture) : l'application le signale et propose de compléter avec les œufs valides en stock.
- Remplacement d'un œuf = retrait motivé dans le chargement A + nouveau chargement B daté du jour. A ne change jamais de date.

### M08 — Mirage J7, retraits, clôture J24

- Mirage par chargement : examinés, fécondés, clairs (non fécondés), embryons morts, douteux.
- Retraits : quantité, motif (non fécondé, mort embryonnaire précoce/intermédiaire/tardive, poussin mort dans l'œuf, fêlé/cassé, contaminé, odeur, autre), jour d'incubation (pré-rempli), photo et note facultatives.
- Saisie rapide : un même motif sur plusieurs chargements, un retrait par chargement conservé.
- **Clôture J24** : tous les œufs restants sont soit éclos (déjà saisis), soit retirés avec cause. Un chargement clos est équilibré : `chargés = retirés + éclos`.

### M09 — Éclosion, sortie, vaccination, poussinières

- Saisie des éclosions au fil de J21–J23 : éclos vivants, faibles/anomalies, morts à l'éclosion.
- **Sortie de couveuse** (≈ 24 h après éclosion) : les poussins vivants d'un ou plusieurs chargements **de la même race** partent vers une **poussinière** et forment un **lot d'élevage** (nouveau ou existant du même jour et de la même race) ; les origines et quantités sont conservées ; le mélange de chargements est signalé. Deux races = deux lots, même dans la même poussinière.
- La sortie propose d'enregistrer la **vaccination J1** selon le protocole de l'élevage (produit, lot du vaccin, quantité, opérateur).
- Poussinières et bâtiments : nom, type (poussinière, croissance, reproducteurs, isolement), capacité, occupation.

### M10 — Lots d'élevage

- Lot : code (`P-GOL-2026-014`), **race**, date d'éclosion, âge calculé, effectif initial et courant, emplacement, origines, objectif (vente, renouvellement, mixte), sexe (mixte, mâles, femelles), statut.
- Événements : déplacement, décès (cause suspectée / confirmée), vente (livraison), réforme, ajustement, **tri par sexe** (division en sous-lots), **promotion** de sujets en reproducteurs (fiche individuelle).
- Pesées (lot ou échantillon), courbe de croissance comparée aux autres lots.
- Le lot change de **tranche de prix** automatiquement avec l'âge.

### M11 — Clients et grille de prix

- Client : nom, téléphone, WhatsApp, **canal d'arrivée** (réseaux sociaux, **quartier/voisinage**, **appel direct**, bouche-à-oreille, client déjà connu… liste paramétrable), quartier/zone, type (particulier, revendeur, éleveur, restaurant), notes, **enregistré par**. Recherche par nom ou numéro ; création express avec seulement nom + téléphone (un client de passage peut rester anonyme). Boutons « Appeler » et « WhatsApp ».
- **Grille de prix** par **race**, produit et **tranche d'âge** (1 jour → adulte), éventuellement par sexe, datée (historique des prix). Produits : poussins/sujets par âge, reproducteurs, **œufs à couver (fécondés)**, **œufs de consommation (non fécondés)**, autre. Prix à l'unité, et pour les œufs aussi au plateau (30) si l'éleveur le souhaite.

### M12 — Commandes, réservations, disponibilités

- Commande : client, date, lignes (race, produit, tranche d'âge, sexe, quantité, prix de la grille modifiable avec motif), date souhaitée, acompte, notes, **prise par** (membre).
- Statuts : brouillon, réservée, confirmée, partiellement livrée, livrée, annulée.
- **Disponibilités** : pour une date, une race et une tranche d'âge, l'application calcule l'offre **certaine** (lots existants) et **prévue** (chargements en cours), moins les réservations. Ex. : « Le 20/01, Goliath 1 jour : 18 prévus, 6 déjà réservés, 12 disponibles (prévision) ».
- **Œufs** : disponible = stock valide (à couver : âge ≤ N jours et fécondable ; consommation : tous les aptes non périmés pour la consommation) + ponte prévue jusqu'à la date (taux de ponte), moins réservations et œufs que l'éleveur garde pour ses couveuses (paramètre « réserve couveuse » : places libres prévues).
- Réservation sur un lot existant, une éclosion prévue ou le stock/la ponte d'œufs ; une réservation baisse le disponible, pas l'effectif physique.
- Si l'offre prévue est insuffisante : liste d'attente par ordre de commande, et alerte quand l'éclosion réelle est connue.

### M13 — Livraisons et paiements

- Livraisons partielles multiples ; chaque livraison sort des sujets d'un lot précis ou des œufs de collectes précises (effectif/stock mis à jour, lot non clôturé) et indique **qui a livré**.
- Paiements : date, montant, moyen, référence (n° de transaction Wave/OM), commande liée ; acomptes ; **qui a encaissé** (utile entre associés pour savoir qui détient l'argent).
- Solde par client ; liste des clients qui doivent de l'argent ; historique client complet.
- Vente directe sans commande préalable (comptoir) en 1 écran.

### M14 — Dépenses

- Dépense : date, catégorie (aliment, vitamines, médicaments, vaccins, soins/vétérinaire, matériel, couveuse, électricité, eau, transport, main-d'œuvre, achat de reproducteurs, autre), montant (devise de l'élevage), fournisseur, description, affectation (lot, groupe, général), justificatif photo, payé par (associé ou caisse), statut payé/à payer.
- **Dépenses mensuelles** : modèles récurrents (aliment, électricité, santé…) qui génèrent chaque mois une dépense « à confirmer » avec montant estimé ; l'utilisateur confirme le montant réel.
- Un achat d'aliment/médicament peut créer **en une saisie** la dépense et l'entrée en stock.

### M15 — Stocks

- Articles : aliment (démarrage, croissance, ponte…), vitamines, médicaments, vaccins, litière, matériel consommable ; unité, seuil d'alerte, date d'expiration.
- Mouvements : achat, consommation (affectée à un lot/groupe, mesurée ou estimée), perte, ajustement d'inventaire. Stock = somme des mouvements.
- Alerte stock bas → rappel d'achat ; estimation « il reste ≈ N jours d'aliment » selon la consommation récente.

### M16 — Santé

- Épisode sanitaire sur un animal, un groupe ou un lot : début/fin, nb concernés, cas, décès, symptômes horodatés, gravité, maladie **suspectée** vs diagnostic **confirmé**, vétérinaire, photos.
- Décès : toujours rattaché à un lot ou un animal, avec cause suspectée/confirmée.
- Traitements individuels ou collectifs : produit, dose et unité **saisies** avec leur origine (vétérinaire, notice, protocole, expérience), voie, durée, quantité utilisée (sortie de stock), résultat, effets indésirables.
- Vaccinations planifiées par **protocole** (âge en jours → vaccin) et réalisées ; rappels.
- Bibliothèque produits et remèdes traditionnels (séparés, niveau de validation affiché), historique d'utilisation sans conclusion d'efficacité.
- Signes graves (mortalité élevée, détresse respiratoire, signes nerveux, sang dans les fientes) → bandeau « consulter rapidement un vétérinaire » + rappels de biosécurité.

### M17 — Tableau de bord, indicateurs, rapports

- Écran **Aujourd'hui** : tâches du jour (collecte, mirages dus, éclosions, sorties à faire, clôtures J24, vaccins, œufs à périmer, livraisons, paiements à relancer, dépenses mensuelles à confirmer, stock bas).
- Indicateurs : taux de ponte, fécondité, éclosion (sur incubés et sur fécondés), viabilité, mortalité embryonnaire par stade, mortalité des lots, ventes, encaissements, dépenses, marge — avec **période et dénominateur** ([05-indicateurs.md](05-indicateurs.md)).
- Rapports et exports CSV/PDF : bilan d'incubation, fiche de lot, ventes et paiements, dépenses, bilan mensuel, historique sanitaire.

### M18 — Planification et prévisions (sans IA)

Règles déterministes détaillées dans [06-previsions-et-planification.md](06-previsions-et-planification.md) :

- Calendrier des éclosions prévues et poussins attendus, par race (avec taux historiques).
- Disponibilités par race, âge et date (pour les commandes), y compris les œufs.
- **Capacité** : la couveuse suit-elle la ponte ? Œufs perdus faute de place → recommandation « acheter une couveuse de N places ». Couveuse sous-remplie et demande forte → « augmenter le nombre de femelles ».
- **Renouvellement** (par race) : mâles nécessaires (ratio), mâles à remplacer (durée, fécondité), femelles à réformer ; selon les **préférences d'origine** de l'éleveur, recommandation de garder des sujets des lots en cours ou d'en acheter.
- Besoin d'aliment et budget mensuel prévisionnel.

### M19 — Alertes et notifications

- Centre d'alertes : ouvrir → aller à l'action ; marquer traitée ou reporter ; historique.
- Notifications push (si l'appareil le permet) pour les tâches du jour à l'heure choisie.

### M20 — Hors connexion

- Consultation des données récentes sans réseau.
- Saisie hors ligne des opérations de terrain : ponte, mirage/retraits, éclosion, décès, pesée, consommation d'aliment, dépense simple. Statut visible (en attente, synchronisé, échec, conflit), aucun doublon, aucune perte silencieuse.
- Les opérations dépendant d'une capacité ou d'un stock partagé (chargement de couveuse, réservation, livraison) exigent le réseau en V1.

### M21 — Plus tard (IA et services externes)

Assistant d'analyse des symptômes (hypothèses, jamais diagnostic), détection d'anomalies (baisse de ponte, fécondité), prévisions statistiques, météo et conseils, alertes sanitaires officielles. À construire quand l'historique est suffisant.

## 7. Exigences non fonctionnelles

| Domaine        | Exigence                                                                                                       |
| -------------- | -------------------------------------------------------------------------------------------------------------- |
| Mobile         | Chaque saisie quotidienne en moins de 30 s au pouce ; cibles tactiles ≥ 44 px ; lisible en plein soleil.       |
| PWA            | Installable Android/iOS, icône Ngunu gui, démarrage hors ligne.                                                |
| Performance    | Écran « Aujourd'hui » < 2 s en 3G ; bundle initial < 300 ko gzip.                                              |
| Sécurité       | Mots de passe hachés (argon2id), autorisations vérifiées côté serveur (CASL), limitation de débit, journal.    |
| Données        | Sauvegarde quotidienne chiffrée, restauration testée, export complet de l'élevage.                             |
| Pays           | **Sénégal par défaut, paramétrable** : devise, format, fuseau, indicatif, moyens de paiement, unités, langue issus d'un profil pays (architecture/09). |
| Montants       | Entiers dans la plus petite unité de la devise ; au Sénégal FCFA sans décimales, affichés `12 500 FCFA`.        |
| Dates          | Fuseau de l'élevage (`Africa/Dakar` par défaut) ; jours d'incubation comptés en jours calendaires.            |
| Langue         | Français et arabe (écran de droite à gauche), interface traduisible (clés) ; libellés d'éleveur, pas de jargon informatique.          |
| Accessibilité  | Contraste AA, focus visible, pas d'information portée par la seule couleur.                                    |
| Démo           | Données d'exemple marquées « EXEMPLE » et supprimables en un clic.                                             |

## 8. Critères d'acceptation du MVP

1. Deux associés se connectent au même élevage et voient les mêmes données ; le gestionnaire ne peut pas gérer les membres.
2. La ponte du jour se saisit en moins de 30 s ; le lot de la période (7 jours, paramètre) est créé ou complété automatiquement ; passer la durée à 2 jours s'applique aux lots suivants.
3. Le stock d'œufs affiche l'âge de chaque collecte ; un œuf de 8 jours est refusé en couveuse.
4. Une couveuse de 56 places affiche ses places libres ; un dépassement est refusé ; une couveuse manuelle génère ses rappels de retournement.
5. Deux chargements à des dates différentes ont chacun leur calendrier J7 / J21 / J22 / J24.
6. Le mirage J7 retire les clairs et la couveuse propose de compléter les places libérées.
7. L'éclosion puis la sortie à 24 h crée un lot de poussins relié à ses chargements d'origine, avec la vaccination J1.
8. La clôture J24 impose une cause pour chaque œuf non éclos ; le bilan du chargement est équilibré.
9. Le bilan affiche fécondité, éclosion et mortalité embryonnaire avec dénominateurs.
10. Un client réserve 10 poussins d'1 jour pour une date future ; la disponibilité prévue diminue de 10.
11. Un acompte, puis deux livraisons partielles, puis le solde : la dette client est juste à chaque étape.
12. Les prix suivent l'âge du lot selon la grille.
13. Une dépense mensuelle d'électricité est proposée le 1er du mois et confirmée avec son montant réel.
14. Une femelle gardée d'un lot devient reproductrice avec sa génération et ses pères probables.
15. L'ajout d'un mâle dans un groupe contenant ses filles probables déclenche un avertissement.
16. Toute correction apparaît au journal avec son auteur et son motif.
17. Deux races (ex. Goliath et Rainbow) coexistent : lots d'œufs, chargements, lots de poussins, prix et disponibilités sont séparés par race ; aucune race n'est imposée à la création de l'élevage.
18. Des œufs fécondés (à couver) et non fécondés (consommation) se vendent avec leur prix ; un œuf non fécondé ou trop vieux ne peut pas être vendu comme œuf à couver.
19. Sur chaque liste et fiche (collecte, chargement, lot, commande, livraison, paiement, dépense), on voit qui l'a ajouté, modifié, vendu, livré ou encaissé, et quand ; la fiche a un onglet Historique.
20. Un client peut être enregistré comme venant du quartier ou d'un appel direct.
