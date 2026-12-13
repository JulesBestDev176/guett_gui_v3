# Processus métier — le cycle de production dans Guett Gui

Les jours (J7, J21…) et durées (7 jours, 24 h) sont les **valeurs de la méthode actuelle**, paramétrables par élevage et par race (règles P7, P10). Le cycle est le même pour chaque race (Goliath, Rainbow…) : chaque race a ses propres groupes, lots, chargements et lots de poussins.

## 1. Vue d'ensemble

```mermaid
flowchart LR
  M[Reproducteurs achetés<br/>(aujourd'hui : les mâles)] --> G[Groupe de reproduction<br/>d'une race · 1 mâle : 4 femelles]
  F[Reproducteurs nés ici<br/>(aujourd'hui : les femelles)] --> G
  G -->|collecte quotidienne| C[Collecte du jour<br/>aptes / défauts]
  C --> L[Lot d'œufs de N jours<br/>L-GOL-2026-012]
  L -->|fécondables ≤ 7 j, FIFO| K[Chargement couveuse<br/>J0]
  L -->|fécondables ≤ 7 j| VO[Vente d'œufs à couver]
  L -->|non fécondés ou > 7 j| X[Vente d'œufs de consommation,<br/>maison, perte]
  K -->|J7 mirage| R1[Retrait des clairs]
  R1 -->|places libres| K
  K -->|J21–J23 éclosions| E[Poussins éclos]
  E -->|+24 h, vaccin J1| P[Lot d'élevage<br/>en poussinière]
  K -->|J24 clôture| R2[Non éclos + cause]
  P -->|vente par race et âge| V[Clients]
  VO --> V
  X --> V
  P -->|tri, sélection| F
```

## 2. Une journée type au poulailler

| Moment       | Action                                                  | Écran                           |
| ------------ | ------------------------------------------------------- | ------------------------------- |
| Matin        | Ouvrir **Aujourd'hui** : liste des tâches du jour      | Aujourd'hui                     |
| Matin/soir   | Collecter et saisir la ponte (≈ 5 œufs)                 | Ponte › Saisie du jour          |
| Plusieurs fois | Couveuse **manuelle** : retourner les œufs, cocher « fait » | Aujourd'hui › Retournement   |
| Selon tâches | Mirer les chargements à J7, retirer les clairs          | Couveuse › Chargement › Mirage  |
| Selon tâches | Compléter les places libres avec les œufs les plus anciens valides | Couveuse › Charger    |
| J21–J23      | Noter les éclosions                                     | Couveuse › Éclosions            |
| J22          | Sortir les poussins, vacciner, installer en poussinière | Couveuse › Sortie               |
| J24          | Clôturer : retirer les non éclos avec cause             | Couveuse › Clôture              |
| Quotidien    | Décès éventuels, consommation d'aliment                 | Lots                            |
| Selon besoin | Clients, commandes, livraisons, paiements, dépenses     | Ventes, Dépenses                |

## 3. Cycle de vie d'un œuf

```mermaid
stateDiagram-v2
  [*] --> EnStock: collecte (apte)
  [*] --> Défaut: collecte (cassé, sale…)
  EnStock --> EnCouveuse: chargement (âge ≤ 7 j)
  EnStock --> Périmé: âge > 7 j
  EnStock --> Sorti: vente œufs à couver / vente consommation / maison / perte
  [*] --> NonFécondé: collecte d'un groupe sans mâle
  NonFécondé --> Sorti: vente consommation / maison / perte
  Périmé --> Sorti: consommation / vente / perte
  EnCouveuse --> Retiré: mirage J7 (clair) / casse / mort embryonnaire
  EnCouveuse --> Éclos: J21–J23
  EnCouveuse --> Retiré: clôture J24 (non éclos + cause)
  Éclos --> Poussin: sortie J22 → lot d'élevage
```

Un œuf n'est pas suivi individuellement : ce sont des **quantités** rattachées à une collecte (jour), un lot (période de N jours) et un chargement. Une collecte d'un groupe sans mâle est « non fécondée » : elle ne va jamais en couveuse.

## 4. Calendrier d'un chargement (paramètres de la race ; valeurs actuelles)

| Jour       | Événement                                              | Tâche générée                         |
| ---------- | ------------------------------------------------------ | ------------------------------------- |
| J0         | Chargement : date/heure, origines, âge des œufs        | —                                     |
| J7         | Mirage de fécondité ; retrait des clairs               | « Mirer chargement C1-012 (12 œufs) » |
| J7         | Places libérées → compléter la couveuse                | « 3 places libres dans Couveuse 1 »   |
| J14 (opt.) | Second mirage (embryons morts)                         | si activé                             |
| J21        | Début d'éclosion                                       | « Éclosion attendue : C1-012 »        |
| J22        | Sortie des poussins (24 h après éclosion), vaccin J1   | « Sortir et vacciner les poussins »   |
| J24        | Clôture : non éclos retirés avec cause                 | « Clôturer C1-012 »                   |

Les jours sont calculés **par chargement**, à partir de sa propre date. Deux chargements dans la même couveuse ont deux calendriers.

## 5. Remplissage continu d'une couveuse

```mermaid
sequenceDiagram
  participant S as Stock d'œufs
  participant C as Couveuse 56
  Note over C: 1er déc : chargement A (20 œufs)
  S->>C: A = 20 (collectes 25–30 nov)
  Note over C: 4 déc : chargement B (15 œufs)
  S->>C: B = 15
  Note over C: 8 déc : mirage J7 de A → 4 clairs retirés
  C-->>C: places libres 56 − 31 = 25
  S->>C: 8 déc : chargement C (18 œufs, FIFO)
  Note over C: 22 déc : A éclot (J21)
  Note over C: 23 déc : sortie A → lot P-GOL-2026-031
  Note over C: 25 déc : clôture A (J24)
```

Règle : **occupés = Σ (chargés − retirés − sortis/éclos)** sur les chargements non clos.

## 6. Du poussin à la vente ou à la reproduction

```mermaid
flowchart LR
  S[Sortie de couveuse] --> P1[Lot P-GOL-2026-031<br/>poussinière]
  P1 -->|âge| T{Tranche de prix<br/>1 j, 1 sem, 1 mois…}
  T --> V[Vente / livraison]
  P1 -->|tri par sexe| PF[Sous-lot femelles]
  P1 -->|tri| PM[Sous-lot mâles → vente]
  PF -->|sélection| A[Fiche individuelle<br/>future reproductrice G+1]
  A -->|maturité| GR[Groupe de reproduction]
```

## 7. Commande client

```mermaid
sequenceDiagram
  actor Cl as Client (WhatsApp)
  participant App as Guett Gui
  Cl->>App: « 10 poussins d'1 jour pour le 20/01 »
  App-->>App: disponibilités du 20/01 : 18 prévus − 6 réservés = 12
  App->>App: commande + réservation sur éclosion prévue
  Cl->>App: acompte 15 000 FCFA (Wave)
  Note over App: 19/01 éclosion réelle : 15 poussins (< 18 prévus)
  App-->>App: réservations servies par ordre de commande ; alerte si manque
  App->>Cl: livraison partielle 10 (lot P-2027-002)
  Cl->>App: solde
```

## 8. Mois type (finances)

| Date     | Événement                                                                  |
| -------- | -------------------------------------------------------------------------- |
| 1er      | Dépenses mensuelles proposées « à confirmer » : aliment, électricité, santé |
| Au fil   | Achats (dépense + entrée en stock), ventes, paiements                       |
| Seuil    | Stock d'aliment bas → rappel d'achat                                        |
| Fin      | Bilan mensuel : ventes, encaissements, dettes clients, dépenses, marge      |

## 9. Qui a fait quoi

Chaque étape ci-dessus enregistre **son auteur** et l'affiche : « Ponte saisie par Awa, 07:42 », « Chargé par Moussa », « Miré par Awa », « Sortie et vaccin par Ibou », « Commande prise par Moussa », « Livré par Ibou », « Encaissé par Awa (Wave) », « Dépense payée par Moussa ». L'accueil montre le fil d'**activité récente** des associés ; chaque fiche a son **Historique** (modifications avant/après, motif).
