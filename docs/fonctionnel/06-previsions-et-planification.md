# Prévisions et planification (sans IA)

Toutes les prévisions de ce document sont des **règles déterministes** calculées à partir des données de l'élevage. Elles sont implémentées comme fonctions pures dans `libs/domain/src/forecast` et respectent :

- **P4** : affichées en couleur « prévision » (violet hachuré), jamais mélangées au réel ;
- **P8** : ce sont des recommandations, rien n'est décidé automatiquement ;
- chaque résultat porte : `kind: 'forecast'`, la **période**, les **hypothèses** utilisées (taux et leur origine), la **date de calcul** et un niveau de **fiabilité** (`historique` / `historique faible` / `hypothèse par défaut`).

L'IA et les modèles statistiques viendront plus tard (S6) et remplaceront certaines hypothèses, pas ces règles.

**Par race** : tous les taux et toutes les prévisions sont calculés **par race** (une race Rainbow n'emprunte pas les taux Goliath) ; les vues globales additionnent les races. Les hypothèses par défaut sont réglables par race.

## 1. Taux de référence

Les prévisions utilisent des taux **historiques glissants**, avec repli sur une hypothèse paramétrable :

| Taux                        | Historique utilisé                                            | Minimum requis   | Repli (paramètre, à ajuster) |
| --------------------------- | ------------------------------------------------------------- | ---------------- | ---------------------------- |
| Fécondité `f`               | chargements mirés des 90 derniers jours                       | 30 œufs contrôlés | 80 %                         |
| Éclosion des fécondés `h`   | chargements clos des 90 derniers jours                        | 30 œufs fécondés | 80 %                         |
| Viabilité à la sortie `v`   | sorties des 90 derniers jours                                 | 20 éclos         | 97 %                         |
| Survie jusqu'à l'âge `s(a)` | lots des 12 derniers mois                                     | 3 lots           | 95 % à 1 mois, 92 % à 3 mois |
| Taux de ponte `t`           | 28 derniers jours                                             | 14 jours de données | 60 %                      |
| Taux de défauts `d`         | 28 derniers jours                                             | 50 œufs          | 5 %                          |

Fiabilité : `historique` si le minimum est atteint, `historique faible` si au moins la moitié, sinon `hypothèse par défaut` (affichée en clair : « basé sur une hypothèse de 80 %, pas encore sur vos données »).

## 2. Poussins attendus par chargement

| État du chargement             | Poussins attendus                     |
| ------------------------------ | ------------------------------------- |
| Avant mirage                   | `présents × f × h × v`                |
| Après mirage J7                | `fécondés présents × h × v`           |
| En éclosion (J21–J23)          | `éclos vivants + restants × h' × v`   (h' = part des éclosions tardives historiques) |
| Sorti                          | réel (plus de prévision)              |

Date d'éclosion prévue = `J0 + jour d'éclosion` ; date de disponibilité « 1 jour » = date de sortie prévue.
Les résultats sont arrondis **vers le bas** (on ne promet pas un poussin à 0,6).

## 3. Disponibilités pour les commandes (F-12-1)

Pour une date `D`, un produit et une tranche d'âge `[a, b]` :

```
certain(D)   = Σ lots existants dont l'âge à D ∈ [a,b] : effectif courant × s(âge à D | âge actuel) − réservés
prévu(D)     = Σ chargements dont (date de sortie prévue + a) ≤ D ≤ (date de sortie prévue + b) :
               poussins attendus × s(âge à D) − réservés
disponible   = certain + prévu  (affichés séparément)
```

- Si le sexe est demandé et que le lot n'est pas trié : appliquer la proportion de femelles historique (repli 50 %) et marquer « estimé ».
- La mortalité future (`s`) n'est appliquée que si l'option « tenir compte de la mortalité prévue » est active (par défaut : oui, affichée à part).

### Œufs (vente)

```
ponte prévue(race, jusqu'à D) = femelles actives × t × (1 − d) × jours
disponible à couver(D)        = stock fécondable d'âge ≤ 7 j à D + ponte prévue fécondable − réservations − réserve couveuse
disponible consommation(D)    = stock apte d'âge ≤ 21 j à D (y compris non fécondés et trop vieux pour couver) − réservations
```

La **réserve couveuse** = places qui se libéreront d'ici D (mirages, clôtures) : l'éleveur choisit dans les paramètres s'il privilégie la couveuse (défaut) ou la vente d'œufs à couver.

## 4. Capacité des couveuses vs ponte (F-18-2)

### Débit d'une couveuse

Un œuf chargé occupe une place :
- `jc = 7` jours s'il est clair (retiré au mirage J7) ;
- `jf ≈ 23` jours s'il est fécondé (sortie J22 pour les éclos, clôture J24 pour les autres).

Durée moyenne d'occupation : `D = f × jf + (1 − f) × jc`.
Avec un taux de remplissage effectif `u` (les places ne sont pas comblées à la minute ; historique, repli 90 %) :

```
débit (œufs/jour) = Σ capacités × u / D
```

### Ponte utilisable

```
œufs aptes/jour = femelles actives × t × (1 − d)
```

### Diagnostic

| Situation                                   | Message (exemple)                                                                                           |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| aptes/jour > débit                          | « Vos couveuses ne suivent pas la ponte : ≈ N œufs/semaine ne pourront pas être couvés. Ajouter ≈ X places. » |
| aptes/jour < 60 % du débit (sur 4 semaines) | « Vos couveuses sont sous-utilisées : il faudrait ≈ Y femelles en plus pour les remplir. »                  |
| sinon                                       | « Capacité équilibrée. »                                                                                    |

Places nécessaires : `X = ⌈aptes/jour × D / u⌉ − Σ capacités`, arrondi au **modèle de couveuse paramétré** (ex. 56).
Femelles nécessaires : `Y = ⌈débit / (t × (1 − d))⌉ − femelles actives`.

On croise avec le **réel** : œufs sortis en « périmé » sur les 8 dernières semaines alors que la couveuse était pleine = œufs perdus faute de place (indicateur confirmé, pas seulement prévu).

### Exemple chiffré avec la situation actuelle (hypothèses par défaut)

- 1 couveuse de 56, `f = 80 %`, `u = 90 %` → `D = 0,8 × 23 + 0,2 × 7 = 19,8 j` → débit **≈ 2,5 œufs/jour**.
- Ponte ≈ 5 œufs/jour, défauts 5 % → **≈ 4,75 œufs aptes/jour**.
- ⇒ ≈ **2,2 œufs/jour (≈ 16/semaine) ne peuvent pas être couvés**.
- Places nécessaires : `⌈4,75 × 19,8 / 0,9⌉ = 105` → **il manque ≈ 49 places : une seconde couveuse de 56 suffit**.
- Poussins attendus/mois : aujourd'hui `2,5 × 0,8 × 0,8 × 0,97 × 30 ≈ 47` ; avec 2 couveuses `4,75 × 0,62 × 30 ≈ 88`.

Ces chiffres seront remplacés par les taux réels de l'élevage dès que l'historique le permet.

## 5. Production et demande

- **Demande observée** : poussins commandés/vendus par mois et par tranche (12 derniers mois).
- **Capacité de production** : poussins attendus/mois (§4).
- Message : « Sur les 3 derniers mois vous avez eu N demandes non servies (liste d'attente) ; il manque ≈ K poussins/mois → voir §4 (couveuse) ou §6 (femelles). »

Chaîne inverse — pour produire `Q` poussins/mois :

```
œufs aptes/jour nécessaires = Q / (30 × f × h × v)
femelles nécessaires        = œufs aptes/jour / (t × (1 − d))
places de couveuse          = œufs aptes/jour × D / u
mâles nécessaires           = ⌈femelles / ratio⌉   (ratio 4)
```

## 6. Renouvellement des reproducteurs (F-18-3)

Calculé **par race**. Les **préférences d'origine** (paramètres) choisissent la forme de la recommandation : méthode actuelle = mâles **achetés**, femelles **gardées** ; mais si l'éleveur indique « femelles achetées » ou « mâles gardés », le plan propose des achats de femelles ou la sélection de jeunes mâles (avec contrôle de consanguinité renforcé).

### Femelles

Entrées : objectif `T` (paramètre), femelles actives, âge de réforme (paramètre), maturité (paramètre), candidates en croissance (fiches individuelles et sous-lots femelles), survie `s`.

```
actives à l'horizon H   = actives − réformes prévues avant H − pertes (taux annuel)
candidates matures à H  = Σ candidates dont (naissance + maturité) ≤ H × s
manque à H              = T − (actives à H + candidates matures à H)
femelles à garder       = ⌈manque / s(maturité)⌉ prises dans les lots en cours
                          (en priorité les lots dont l'âge permet la maturité avant H)
```

Message : « Pour avoir 16 femelles en production au 1er juin, gardez 6 femelles du lot P-GOL-2026-031 (né le 23/12) » ou « … aucun lot ne sera mature à temps : prévoir un achat ».

### Mâles

(Recommandations formulées en achat externe si la préférence est « mâles achetés », sinon en sélection dans les lots.)

- Besoin : `⌈femelles actives (et à venir) / ratio⌉ − mâles actifs`.
- **Remplacement** recommandé si : durée d'utilisation > paramètre, **ou** fécondité du groupe < seuil sur les 3 derniers mirages (≥ 30 œufs), **ou** des filles probables du mâle vont rejoindre son groupe.
- **Anticipation consanguinité** : pour chaque candidate, ses pères probables sont connus (R-C-3). Si un père probable est encore dans le groupe où elle doit entrer : « Les filles de M-003 seront matures vers le 15/03 : prévoir un nouveau mâle d'une autre lignée ou un autre groupe ».
- Délai d'achat : un rappel est créé N semaines avant la date (paramètre, défaut 4).

## 7. Projection de cheptel et de production (F-18-4)

Simulation **jour par jour** sur 3 à 12 mois, déterministe :

1. Femelles actives(t) = actuelles − réformes + candidates arrivant à maturité.
2. Œufs aptes(t) = femelles × t × (1 − d).
3. Chargement(t) = min(aptes disponibles valides ≤ 7 j, places libres(t)) ; œufs non chargés > 7 j = perdus.
4. Libérations de places selon `f`, `jc`, `jf`.
5. Poussins(t + 22) = chargés × f × h × v.
6. Effectifs par tranche d'âge avec survie `s`, moins ventes moyennes (ou carnet de commandes).

**Scénarios** comparables côte à côte : actuel / + N femelles / + 1 couveuse de C places / les deux. Résultat : courbes poussins/mois, œufs perdus, effectifs, aliment.

## 8. Aliment et budget (F-18-5)

- Consommation par sujet et par jour, par tranche d'âge : mesurée (historique) sinon paramètre de la race.
- Besoin d'aliment (kg/mois) = Σ effectifs projetés × consommation × 30.
- Jours restants de stock = stock / consommation moyenne des 14 derniers jours.
- Budget prévisionnel du mois = aliment prévu × dernier prix d'achat + dépenses récurrentes (électricité, santé…) + vaccins planifiés.

## 9. Ce qui viendra avec l'IA (S6)

- Détection d'anomalies (baisse de ponte, de fécondité, hausse de mortalité) par comparaison à l'historique.
- Saisonnalité des ventes et des maladies (nécessite ≥ 12 mois de données).
- Assistant symptômes (hypothèses « à vérifier », jamais diagnostic).
Ces fonctions afficheront toujours la quantité de données utilisée et leurs limites.
