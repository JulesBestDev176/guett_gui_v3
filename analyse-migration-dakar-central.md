# Données à reprendre de DAKAR (Central)

Analyse en lecture seule des huit classeurs Excel du dossier. Les montants proviennent des lignes de détail et des valeurs enregistrées dans les classeurs. Aucun écrasement de fichier ni import dans Guett Gui n’a été effectué. Les correspondances avec les opérations déjà saisies dans l’application restent à vérifier avant l’import.

## Priorité de reprise

| Données | Volume vérifié | Traitement proposé |
| --- | --- | --- |
| Dépenses et achats | 20 opérations réalisées, datées et payées pour 85 980 FCFA | Reprendre les dépenses avec leur date, leur montant et leur référence C-xxx. Affecter la catégorie d’après le libellé et confirmer le payeur. Contrôler les doublons avant de recréer un achat de reproducteurs. |
| Dépense non datée | C-007, vaccin, 4 000 FCFA | Attendre la date réelle. Elle porterait le total des 21 opérations à 89 980 FCFA. |
| Ventes de poussins | 6 lignes réalisées et encaissées avec quantité et prix cohérents. 45 poussins et 71 000 FCFA | Reprendre comme ventes historiques après vérification des clients ou validation du compte « Client de passage ». Vérifier l’origine des lots avant de créer des sorties d’effectif. |
| Encaissement à identifier | V-004, 10 novembre, 15 700 FCFA, concept « Inconnu » | Faire préciser la nature de l’encaissement avant de lui attribuer un produit. Les 7 lignes réalisées totalisent 86 700 FCFA avec celle-ci. |
| Vente non réalisée | V-003, 20 poussins à 1 200 FCFA, 24 000 FCFA, aucune date | Garder hors des ventes réalisées, de la caisse et du stock réservé. Confirmer si une demande est toujours en cours. |
| Investissement | 400 005 FCFA, 1er septembre, libellé « Poules reproductrices » | Vérifier la composition du montant et les éventuels recouvrements avec les autres achats. La quantité 1 correspond à une ligne d’investissement et ne permet pas de déduire le nombre de poules. |
| Tarifs | 1 000 FCFA le poussin nouveau-né, 5 000 FCFA le poussin de trois mois | Tarifs candidats. Confirmer qu’ils sont applicables et préciser leur date d’effet. Le second se trouve dans une simulation. Les tarifs d’œufs restent à renseigner. |

## Rapprochements et données à préserver

### Ventes et éclosions

Les ventes V-001, V-002, V-005, V-006 et V-007 totalisent **35 poussins** avant le premier relevé L0 du 25 novembre. C’est cohérent en quantité avec les **39 éclosions notées en septembre et octobre moins les 4 femelles conservées en septembre**. Cette concordance ne fournit pas les lots livrés ni les dates d’éclosion des femelles. Les annotations négatives du relevé précédent n’ont pas été traitées comme des retraits.

La vente **V-008** concerne 10 poussins le 29 novembre. Ce jour-là, les éclosions L0 cumulées dans le relevé sont de 10, dont 5 sujets du 25 novembre conservés. Les achats **C-018** et **C-019** du 29 novembre mentionnent respectivement 1 poussin destiné à être offert et 4 poussins achetés. Les documents ne permettent pas d’attribuer précisément les 10 sujets vendus à ces origines. Préserver les cinq sujets conservés et ne pas déduire V-008 automatiquement de leur lot.

Dans **09.01 › Lots**, les lignes 3 à 6 de **LOT-000** présentent les quantités **6, 1, 3, 1** les **25, 26, 29 et 30 décembre**. Le relevé déjà repris donne ces mêmes quantités aux mêmes jours de **novembre** pour L0. L’export étant daté du 16 décembre, ces quatre dates de fin décembre ne constituent pas des éclosions passées indépendantes. Vérifier s’il s’agit d’un décalage de mois avant tout ajout. La ligne **LOT-004 du 2 décembre** affiche « En attente » et une quantité finale de 1, alors que le relevé L0 indique 3 éclosions à cette date. Aucun rapprochement automatique.

**LOT-001** et **LOT-002** partent chacun de 56 et affichent des soldes calculés de 35 et 21 après retrait des démarques. Une période de LOT-001 commence en 2023 et se termine en 2026. Revoir la période et préciser ce que mesurent les quantités avant de créer des chargements, des éclosions ou du stock.

### Finances et trésorerie

Utiliser **09.01 › Ventas** et **CompraGastos** comme sources des transactions. L’onglet **Trésoreie 1** reprend 25 mouvements non nuls liés à leurs références, dont 84 880 FCFA de paiements et 70 700 FCFA d’encaissements. Importer les deux sources comme des écritures indépendantes créerait des doublons.

Le journal de trésorerie ne reprend pas **C-008** (4 800 FCFA), **C-009** (300 FCFA) et **V-005** (16 000 FCFA). Ces écarts expliquent la différence avec les totaux des deux journaux de détail.

Les achats anciens d’aliments, de litière et de produits de soin sont des dépenses historiques. Le fichier ne fournit pas leur solde actuel ni des unités fiables sur toutes les lignes. Distinguer les sacs, demi-sacs et kilogrammes lorsqu’ils sont indiqués. Partir d’un inventaire réel pour le stock actuel. C-003 et C-013 sont du transport. C-006 et C-012 correspondent à de la litière. Les classer par nature plutôt que reprendre mécaniquement leur catégorie Excel.

### Clients, reproducteurs et prévisions

- Ventes_Clients dans **08.09_Control Simple** est un modèle sans lignes clients remplies. Les fichiers consultés ne permettent pas de créer des fiches clients.
- Dans ce même classeur, les zones de relevé des onglets **Œufs_Consommation**, **Œufs_Fertiles** et **Poussins** sont vides. Elles ne fournissent aucune collecte datée d’œufs ni aucun relevé supplémentaire d’incubation.
- L’effectif **7 femelles et 4 mâles** est repris comme situation de départ dans les modèles. Il n’est pas daté assez précisément pour écraser le groupe Goliath actuel. Vérifier également si les deux pondeuses de C-002 font déjà partie du groupe.
- Les feuilles de rentabilité, coûts unitaires, budgets, prévisions, flux de trésorerie prévisionnels et plans marketing sont des données d’analyse. Les montants calculés et objectifs restent hors des écritures réelles.

## Références principales

- **09.01_Goliath_Gestion Financère.xlsx** — Ventas, lignes 2 à 9. CompraGastos, lignes 2 à 22. Lots, lignes 3 à 9. Investissements, ligne 2. Trésoreie 1, mouvements référencés.
- **09.02_Produits et prix.xlsx** — PRODUITS ET PRIX, ligne 6. INFORMATIONS, cellule J4 et hypothèses de coût.
- **08.09_Control Simple.xlsx** — Ventes_Clients, zone de saisie sous la ligne 5.
- **Modele_plan_elevage_Goliath_equipe.xlsx** — Plan, lignes 1 à 3. **Modelo Financiero.xlsx** — HIPÓTESIS, situation et projections.
