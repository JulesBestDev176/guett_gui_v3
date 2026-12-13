# Feuille de route

Objectif : remplacer le cahier papier **au plus vite**, puis enrichir. Chaque lot est **utilisable en production** à sa sortie (pas de lot « technique » sans valeur pour l'éleveur, sauf S0).

```mermaid
gantt
  dateFormat  YYYY-MM-DD
  title Lots de livraison (ordre et taille indicatifs)
  section Préparation
  P Questions, maquettes, comptes, hébergement   :p, 2026-12-14, 3d
  section MVP
  S0 Socle (sécurité, localisation, qualité, CI) :s0, after p, 7d
  S1 Races, cheptel, ponte, stock d'œufs         :s1, after s0, 6d
  S2 Couveuses → poussins → lots, Aujourd'hui    :s2, after s1, 9d
  S3 Clients, prix, commandes, ventes            :s3, after s2, 8d
  L  Go-live MVP (serveur, sauvegardes, formation) :l, after s3, 3d
  section V1
  S4 Dépenses, stocks, santé                     :s4, after l, 8d
  S5 Pilotage, planification, hors ligne, push   :s5, after s4, 10d
  section Plus tard
  S6 IA, météo, relevés couveuse                 :s6, after s5, 15d
```

Les durées supposent une génération de code assistée et un développeur à temps plein ; elles servent à ordonner, pas à promettre.

| Lot | Contenu | Valeur pour l'éleveur | Critères d'acceptation (CDC §8) |
| --- | ------- | --------------------- | ------------------------------- |
| **P Préparation** | questions bloquantes, maquettes, comptes (dépôt, VPS, domaine, SMTP, sauvegarde), CGU/CDP | Aucun blocage pendant le développement | — |
| **S0 Socle** | Nx, Angular PWA, NestJS, Postgres/Prisma, auth, élevage (pays → devise, fuseau, paiements), membres/invitations, CASL, throttler, idempotence, journal + auteurs visibles, localisation, gardes de qualité, CI sécurité, recette + sauvegardes | Les associés se connectent au même élevage et voient qui fait quoi | 1, 16, 19 |
| **S1 Cheptel & œufs** | races de l'éleveur, référentiels de base, situation initiale, reproducteurs (achetés ou nés ici), groupes/affectations, ponte du jour, lots d'œufs de N jours par race, stock et péremption, sorties d'œufs | Plus de cahier pour la ponte ; on sait quels œufs sont encore bons | 2, 3 |
| **S2 Couvoir → poussins** | couveuses automatiques/manuelles (retournements), chargement FIFO par race, calendrier par chargement, mirage J7, retraits, remplacement, éclosions, sortie + vaccin J1, poussinières, lots d'élevage, décès, clôture J24, bilans, alertes et écran Aujourd'hui | Le cycle complet de l'œuf au poussin, avec les taux | 4–9 |
| **S3 Ventes** | clients (tous canaux), tranches d'âge et grille de prix par race, **vente d'œufs à couver et de consommation**, disponibilités (certain/prévu), commandes, réservations, liste d'attente, livraisons, paiements, soldes, vente rapide, texte WhatsApp ; tri par sexe et promotion en reproductrices | Répondre aux clients, encaisser, savoir qui doit | 10–12, 14, 17, 18, 20 |
| **L Go-live MVP** | serveur durci, TLS, e-mail, secrets, sauvegardes + restauration testée, supervision, runbook, textes légaux, appareils réels, formation, double saisie | L'élevage travaille sur l'app en sécurité | tous MVP |
| **S4 Argent, stocks, santé** | dépenses, dépenses mensuelles, fournisseurs, stocks (achat = dépense + entrée), consommation, épisodes, traitements, protocoles et vaccinations, bibliothèque produits/remèdes | Marge du mois ; historique sanitaire | 13 |
| **S5 Pilotage** | indicateurs et filtres, rapports CSV/PDF, recherche, planification (capacité, renouvellement, projections, budget), consanguinité, pesées, hors ligne complet, push, export/sauvegarde | Décider : couveuse, femelles, mâles | 15 |
| **S6 Plus tard** | anomalies, assistant symptômes, météo, alertes externes, relevés de couveuse, prévisions statistiques | Aide à la décision avancée | — |

**MVP = P → S0 → S3 → L.** Chaque lot se termine par sa vérification (`T*.V`) ; les tâches transverses X (sécurité, accessibilité, performance, docs, localisation, migrations) s'appliquent à chaque lot, et R (exploitation) démarre au go-live. Mise en production dès S1 (avec saisie de la situation initiale) pour commencer à accumuler l'historique qui nourrira les taux et les prévisions.

## Avant de coder

1. Faire la phase **P** de [TASKS](TASKS.md) (questions 🔴, maquettes, comptes, hébergement).
2. Lire [CONVENTIONS](../conventions/CONVENTIONS.md), [exigences non fonctionnelles](../qualite/EXIGENCES-NON-FONCTIONNELLES.md), [stratégie de tests](../qualite/STRATEGIE-DE-TESTS.md) et [checklists](../qualite/CHECKLISTS.md).
3. Lancer S0.
