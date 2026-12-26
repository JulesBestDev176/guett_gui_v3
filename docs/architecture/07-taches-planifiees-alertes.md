# Tâches planifiées, alertes et notifications

## 1. Principe

Les **tâches du jour** (écran Aujourd'hui) sont des alertes générées par le serveur :

1. **à l'événement** : un chargement crée immédiatement ses alertes J7/J21/J22/J24 ; un retrait crée « places libres » ; une commande crée « livraison prévue » ;
2. **par un passage quotidien** (cron, 05:00 heure de l'élevage) qui recalcule ce qui dépend du temps : péremption des œufs, vaccins dus, dépenses mensuelles, stock bas, paiements en retard.

Chaque alerte a une `dedupe_key` unique (`BATCH_CANDLING:<batchId>`, `EGG_EXPIRING:<collectionId>`, `RECURRING:<id>:<YYYY-MM>`) : la génération est **idempotente**, on peut la relancer sans doublon. L'alerte se **ferme automatiquement** quand l'action est faite (le mirage enregistré clôt `BATCH_CANDLING`).

## 2. Catalogue

| Type                     | Déclencheur                                              | Échéance          | Gravité  | Action liée                |
| ------------------------ | -------------------------------------------------------- | ----------------- | -------- | -------------------------- |
| `LAYING_MISSING`         | pas de ponte saisie à [18 h] pour un groupe actif        | jour              | info     | Saisir la ponte            |
| `EGG_EXPIRING`           | collecte avec disponible et âge = [5 j]                  | J+2               | warning  | Charger / sortir           |
| `EGG_EXPIRED`            | collecte avec disponible et âge > [7 j]                  | jour              | warning  | Sortir les périmés         |
| `TURNING_DUE`            | couveuse **manuelle** contenant des œufs avant l'arrêt du retournement, N fois/jour | heure prévue | info | Cocher « retourné » (qui, quand) |
| `INCUBATOR_FREE_SLOTS`   | places libres > 0 et œufs valides en stock               | jour              | info     | Charger                    |
| `BATCH_CANDLING`         | chargement à J7                                          | J7                | warning  | Mirer                      |
| `BATCH_DOUBTFUL_RECHECK` | douteux au mirage                                        | J+3               | info     | Re-mirer                   |
| `BATCH_HATCHING`         | J21                                                      | J21               | info     | Noter les éclosions        |
| `BATCH_TRANSFER`         | première éclosion + [24 h]                               | J22               | warning  | Sortir et vacciner         |
| `BATCH_CLOSE`            | J24                                                      | J24               | warning  | Clôturer                   |
| `VACCINATION_DUE`        | vaccination planifiée (protocole) à date                 | date prévue       | warning  | Vacciner                   |
| `HEALTH_FOLLOW_UP`       | date de suivi d'un traitement                            | date             | info     | Noter le résultat          |
| `HIGH_MORTALITY`         | décès du jour > [3 %] d'un lot ou symptôme grave         | immédiat          | critical | Ouvrir l'épisode, vétérinaire |
| `GROUP_NO_MALE`          | groupe actif sans mâle actif                             | immédiat          | critical | Affecter un mâle           |
| `GROUP_RATIO`            | ratio hors tolérance                                     | —                 | info     | Voir le groupe             |
| `MALE_RENEWAL`           | durée d'utilisation atteinte / fécondité basse / filles à venir | date prévue − [4 sem] | warning | Plan de renouvellement |
| `ORDER_DELIVERY_DUE`     | date souhaitée d'une commande                            | J−1               | warning  | Livrer                     |
| `ORDER_SHORTAGE`         | éclosion réelle < réservations                           | immédiat          | critical | Réaffecter / prévenir      |
| `PAYMENT_OVERDUE`        | solde dû > 0 depuis [7 j] après livraison                | —                 | info     | Relancer (WhatsApp)        |
| `RECURRING_EXPENSE`      | jour du mois d'une dépense mensuelle                     | jour              | info     | Confirmer                  |
| `STOCK_LOW`              | stock ≤ seuil ou jours restants ≤ [7]                    | —                 | warning  | Acheter                    |
| `STOCK_EXPIRING`         | produit expirant sous [30 j]                             | —                 | info     | Voir le stock              |
| `CAPACITY_ADVICE`        | diagnostic capacité hebdomadaire (planning §4)           | lundi             | info     | Voir la planification      |

## 3. Planificateur

- `@nestjs/schedule` : `@Cron('0 * * * *')` toutes les heures ; le job ne traite que les élevages dont il est **05:00 locale** (fuseaux multiples supportés).
- Verrou `pg_try_advisory_lock(hash('daily-alerts', farmId))` : pas de double exécution si plusieurs instances.
- Jobs : `DailyAlertsJob`, `RecurringExpensesJob` (crée les dépenses « à confirmer »), `IntegrityCheckJob` (recalcule les compteurs dénormalisés et journalise tout écart), `CleanupService` (au démarrage puis toutes les 6 h : idempotence > 30 j ; codes, liens et sessions finis depuis 7 j), `DigestPushJob` (à l'heure choisie par chaque membre).
- Chaque job écrit une ligne `job_runs` (début, fin, résultat) consultable par l'ADMIN.

## 4. Notifications push

- Abonnement par appareil (`push_subscriptions`) ; préférences par membre : résumé quotidien (heure), alertes critiques immédiates, rien.
- Charge utile minimale (titre, nombre de tâches, URL) — aucune donnée sensible.
- Abonnement expiré (410) → supprimé.
- Plus tard : e-mail de résumé hebdomadaire ; WhatsApp via API officielle seulement si demandé (coût).
