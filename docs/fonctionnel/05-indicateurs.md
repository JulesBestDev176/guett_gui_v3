# Indicateurs — formules documentées

Règle R-T-8 : chaque indicateur affiche **valeur, numérateur/dénominateur, période** ; si une donnée manque, résultat `null` + raison (« aucun mirage enregistré »), jamais 0 %. Les fonctions pures vivent dans `libs/domain/src/indicators` et sont testées sur l'exemple de référence en fin de page.

Tous les indicateurs sont filtrables **par race** (et par groupe, couveuse, lot, période, **membre** pour les indicateurs d'activité) ; une vue « toutes races » additionne numérateurs et dénominateurs.

## 1. Grandeurs de base d'un chargement

| Symbole | Grandeur                               | Source                                                   |
| ------- | -------------------------------------- | -------------------------------------------------------- |
| `P`     | Œufs chargés                           | Σ quantités du chargement                                |
| `C`     | Œufs contrôlés au mirage J7            | examinés du premier mirage                               |
| `NF`    | Non fécondés (clairs)                  | retraits motif `INFERTILE`                               |
| `MEp/MEi/MEt` | Morts embryonnaires précoces / intermédiaires / tardives | retraits par stade                |
| `MT`    | Morts en coquille à terme              | retraits motif `DEAD_IN_SHELL` (clôture J24)             |
| `Rx`    | Autres retraits (fêlé, contaminé…)     | retraits autres motifs                                   |
| `F`     | Fécondés estimés                       | `C − NF` si mirage, sinon `P − NF` marqué « estimé »      |
| `E`     | Éclos                                  | Σ éclosions (vivants + faibles + morts à l'éclosion)     |
| `V`     | Vivants à la sortie                    | Σ sortis vers un lot                                     |

Invariant d'un chargement clos : `P = NF + MEp + MEi + MEt + MT + Rx + E`.

## 2. Taux d'incubation

| Indicateur                        | Formule                     | Dénominateur | Non calculé si                 |
| --------------------------------- | --------------------------- | ------------ | ------------------------------ |
| Fécondité                         | `F / C`                     | `C`          | aucun mirage (`C = 0`)         |
| Éclosion sur œufs chargés         | `E / P`                     | `P`          | chargement non clos            |
| Éclosion sur œufs fécondés        | `E / F`                     | `F`          | `F` inconnu ou nul ; non clos  |
| Pertes embryonnaires              | `(MEp+MEi+MEt+MT) / F`      | `F`          | `F` inconnu ou nul ; non clos  |
| Mortalité embryonnaire par stade  | `MEx / F`                   | `F`          | idem                           |
| Viabilité à l'éclosion            | `V / E`                     | `E`          | `E = 0`                        |
| Taux de remplissage couveuse      | `occupés / capacité`        | capacité     | —                              |
| Utilisation couveuse (période)    | `Σ places-jours occupées / (capacité × jours)` | capacité × jours | couveuse hors service toute la période |

Agrégation sur une période ou une couveuse : on **somme les numérateurs et les dénominateurs** des chargements clos de la période (jamais la moyenne des taux).

## 3. Ponte et œufs

| Indicateur                     | Formule                                                         | Condition                                   |
| ------------------------------ | --------------------------------------------------------------- | ------------------------------------------- |
| Œufs collectés (jour/sem/mois) | Σ collectés                                                     | —                                           |
| Taux de ponte                  | Σ collectés / Σ femelles-jours actives                          | affectations connues sur la période         |
| Ponte par femelle et par mois  | taux de ponte × 30                                              | idem                                        |
| Taux de défauts                | Σ défauts / Σ collectés                                         | collectés > 0                               |
| Œufs périmés                   | Σ sorties motif `EXPIRED` / Σ aptes                             | aptes > 0                                   |
| Âge moyen à la mise en couveuse | Σ (qté × âge) / Σ qté des origines de chargements              | chargements sur la période                  |

*Femelles-jours* = pour chaque jour, nombre de femelles affectées actives dans le groupe (R-C-5).

## 4. Élevage

| Indicateur                   | Formule                                             | Condition              |
| ---------------------------- | --------------------------------------------------- | ---------------------- |
| Mortalité d'un lot           | Σ décès / effectif initial                          | effectif initial > 0   |
| Mortalité par tranche d'âge  | décès à l'âge [a,b) / sujets présents au début de la tranche | lots ayant atteint a |
| Survie jusqu'à l'âge a       | produit des survies par tranche                     | historique ≥ 3 lots, sinon hypothèse |
| Poids moyen                  | poids total / nombre pesés                          | nombre pesés > 0       |
| Consommation par sujet/jour  | consommation **mesurée** / sujets-jours             | effectif connu ; estimée affichée à part |
| Indice de consommation (option) | aliment consommé / gain de poids                 | pesées début et fin    |

## 5. Ventes et finances

| Grandeur                | Définition                                                                         |
| ----------------------- | ---------------------------------------------------------------------------------- |
| Chiffre d'affaires      | Σ montants des **livraisons** de la période                                        |
| Encaissements           | Σ paiements reçus de la période (acomptes compris)                                 |
| Créances clients        | Σ livraisons − Σ paiements, par client (> 0)                                       |
| Avances clients         | Σ paiements − Σ livraisons, par client (> 0 : acomptes non encore livrés)          |
| Carnet de commandes     | Σ (commandé − livré) × prix des commandes actives                                  |
| Dépenses                | Σ dépenses **confirmées** de la période (par catégorie)                            |
| Résultat de trésorerie  | encaissements − dépenses payées                                                    |
| Marge estimée           | CA − dépenses de la période (libellé « estimée »)                                  |
| Coût de revient poussin | (coûts affectés à l'incubation + part des coûts généraux selon clé) / poussins sortis ; `null` si aucune affectation |
| Prix moyen par tranche  | CA tranche / sujets livrés tranche                                                 |
| Ventes d'œufs           | CA œufs à couver et œufs de consommation, par race (unités et plateaux)            |
| Activité par membre     | commandes prises, livraisons, encaissements, dépenses payées par membre (R-T-10)    |
| Argent détenu par membre | Σ encaissements reçus par le membre − Σ dépenses payées par lui − remises en caisse (si suivies, voir Q19) |

## 6. Exemple de référence (test obligatoire)

Chargement de 12 œufs. Mirage J7 : `C = 12`, 2 clairs, 1 mort précoce. Éclosion : 8 éclos (7 vivants, 1 faible compté vivant ⇒ `V = 8`). Clôture J24 : 1 mort en coquille.

- `F = 12 − 2 = 10` → fécondité **10/12 = 83,3 %**
- éclosion sur chargés **8/12 = 66,7 %** ; sur fécondés **8/10 = 80,0 %**
- pertes embryonnaires **(1 + 1)/10 = 20,0 %** ; viabilité **8/8 = 100 %**
- équilibre : 12 = 2 + 1 + 1 + 8 ✔

Ponte : groupe de 8 femelles actives 7 jours, 35 œufs collectés → taux de ponte **35/56 = 62,5 %**.
