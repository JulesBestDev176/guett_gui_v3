# Frontend : PWA Angular mobile-first

## 1. Principes

1. **Mobile d'abord** : conçu pour un téléphone à 360 px tenu d'une main au poulailler ; le bureau est une mise en page élargie du même écran.
2. **Saisie en moins de 30 s** pour les gestes quotidiens (ponte, mirage, décès, vente rapide).
3. **Le serveur décide**, la PWA prévisualise avec `libs/domain` (âge des œufs, échéances, prix selon l'âge) pour un retour immédiat.
4. **Standalone + signals + zoneless**, pas de NgModules, pas de NgRx (inutile à cette taille).

## 2. Structure

```
apps/web/src/
├─ app/
│  ├─ core/                     # singletons
│  │  ├─ auth/                  # AuthService (signals), interceptors (bearer, refresh, farm, idempotency), guards
│  │  ├─ authz/                 # AppAbility (CASL), directive *ableTo, guard de route
│  │  ├─ api/                   # client HTTP typé (libs/contracts), mapping problem+json → messages FR
│  │  ├─ offline/               # Dexie outbox, SyncService, NetworkStatus
│  │  ├─ pwa/                   # SwUpdate (nouvelle version), SwPush
│  │  └─ layout/                # shell : barre du haut, navigation basse, tiroir, toasts
│  ├─ shared/ui/                # design system : button, field, numeric-pad, card, stat-card, sheet, badge, sync-badge, fill-gauge, empty-state, confirm-dialog, chart
│  ├─ shared/format/            # pipes : fcfa, age (« 12 j », « 3 sem », « 2 mois »), date FR, quantité + unité
│  └─ features/
│     ├─ today/                 # Aujourd'hui
│     ├─ laying/                # Ponte & stock d'œufs
│     ├─ incubators/            # Couveuses, chargements, mirage, éclosion, sortie, clôture
│     ├─ lots/                  # Lots d'élevage, poussinières, décès, tri, promotion
│     ├─ flock/                 # Reproducteurs, groupes
│     ├─ sales/                 # Clients, disponibilités, commandes, livraisons, paiements, prix
│     ├─ money/                 # Dépenses, mensuelles, fournisseurs
│     ├─ stock/                 # Articles et mouvements
│     ├─ health/                # Épisodes, traitements, vaccins, bibliothèque
│     ├─ planning/              # Indicateurs, prévisions, plan
│     ├─ alerts/
│     └─ settings/              # Élevage, membres, référentiels, profil
└─ environments/
```

Chaque feature :

```
features/incubators/
├─ data-access/     # incubators.api.ts (requêtes TanStack Query), incubators.store.ts (signals d'écran si besoin)
├─ pages/           # composants routés (incubator-list.page.ts, batch-detail.page.ts…)
├─ ui/              # composants de présentation purs (input()/output())
└─ incubators.routes.ts   # lazy-loaded
```

Règle de traçabilité : **aucune** fiche ni liste métier sans `audit-meta` (vérifié en revue et par un test e2e qui parcourt les écrans principaux).

Règle : `pages` → `data-access` + `ui` ; `ui` ne fait **aucun** appel réseau ; une feature n'importe pas une autre feature (passer par `shared` ou par la route).

## 3. État et données

| Besoin                         | Outil                                                                                   |
| ------------------------------ | --------------------------------------------------------------------------------------- |
| Données serveur (listes, fiches) | `injectQuery` (TanStack Query) : cache, `staleTime`, rafraîchissement au focus et au retour réseau |
| Écritures                      | `injectMutation` → passe **toujours** par `OutboxService` (en ligne : envoi immédiat ; hors ligne : file) |
| Persistance hors ligne du cache | `persistQueryClient` sur IndexedDB (lecture des dernières données sans réseau)          |
| État local d'écran             | `signal`, `computed`, `linkedSignal`                                                    |
| Formulaires                    | Reactive Forms typés + validateurs dérivés des schémas Zod                              |
| Session / ability              | `AuthService` signals (`user`, `farm`, `role`, `ability`)                               |

Invalidations : après une mutation, invalider les clés concernées (`['incubators', id]`, `['egg-stock']`, `['today']`). Une table de dépendances centralisée (`query-keys.ts`) évite les oublis.

## 4. Navigation

- **Téléphone** : barre de navigation basse à 5 entrées — **Aujourd'hui · Œufs · Couveuses · Lots · Plus** ; bouton flottant **« + »** (actions rapides : Ponte, Décès, Vente rapide, Dépense, Commande).
- « Plus » : Ventes, Clients, Reproducteurs, Santé, Dépenses, Stocks, Planification, Rapports, Alertes, Paramètres.
- **Bureau (≥ 1024 px)** : barre latérale (design system Ngunu gui repris de V2), listes et fiches côte à côte.
- Les entrées non autorisées (CASL) ou non livrées sont masquées.

Inventaire des écrans : [design/ECRANS.md](../design/ECRANS.md).

## 5. PWA

| Sujet            | Choix                                                                                                              |
| ---------------- | ------------------------------------------------------------------------------------------------------------------ |
| Service worker   | `@angular/service-worker` ; `assetGroups` : shell `prefetch`, polices/icônes `lazy`                                |
| Données          | `dataGroups` : `/api/v1/today`, référentiels, listes → stratégie `freshness` (réseau d'abord, timeout 4 s, repli cache) ; jamais `/auth/*` |
| Mises à jour     | `SwUpdate.versionUpdates` → bannière « Nouvelle version disponible » ; rechargement à la demande (jamais au milieu d'une saisie) |
| Manifeste        | nom « Ngunu gui », `display: standalone`, `theme_color` vert forêt, icônes 192/512 + maskable (reprises de V2 `public/brand`) |
| iOS              | balises `apple-touch-icon`, `apple-mobile-web-app-capable` ; écran d'aide « Ajouter à l'écran d'accueil »          |
| Push             | `SwPush.requestSubscription` après action explicite de l'utilisateur ; clic sur notification → route de la tâche   |
| Stockage         | `navigator.storage.persist()` demandé au premier lancement (évite l'effacement de la file hors ligne)              |

## 6. Composants clés du design system

| Composant          | Usage                                                                                              |
| ------------------ | -------------------------------------------------------------------------------------------------- |
| `numeric-stepper`  | quantité avec gros boutons − / + et clavier numérique natif (`inputmode="numeric"`)                 |
| `fill-gauge`       | jauge de couveuse segmentée par chargement (couleur par chargement, J du jour affiché)              |
| `egg-age-badge`    | frais (vert) / bientôt périmé (orange, ≥ 5 j) / périmé (rouge, > 7 j) + texte (pas seulement couleur) |
| `day-timeline`     | frise J0 → J24 d'un chargement avec le jour courant et les échéances                               |
| `task-card`        | tâche du jour : icône, titre, échéance, action principale en un toucher                            |
| `stat-card`        | valeur + **numérateur/dénominateur + période** ; état « données insuffisantes »                    |
| `forecast-value`   | valeur prévisionnelle (violet hachuré) + info-bulle hypothèses et fiabilité                        |
| `sync-badge`       | en attente / synchronisé / échec / conflit                                                         |
| `money`            | montant formaté selon la devise et la locale de l'élevage (`12 500 FCFA` au Sénégal)                                                                       |
| `bottom-sheet`     | formulaires courts sur téléphone (plein écran si long)                                             |
| `confirm-with-reason` | confirmation d'une action sensible avec motif obligatoire                                       |
| `audit-meta`       | « Ajouté par Awa · 12/12 07:42 · Modifié par Moussa · 13/12 » (avatar + prénom), affiché en tête de **chaque** fiche et en pied de **chaque** ligne de liste |
| `actor-chip`       | acteur d'une action clé : « Vendu par », « Livré par », « Encaissé par », « Payé par », « Retourné par » |
| `history-tab`      | onglet Historique d'une fiche : timeline des opérations (auteur, date, avant/après, motif) via `/history/{type}/{id}` |
| `activity-feed`    | fil d'activité des associés (accueil), filtrable par membre                                     |
| `breed-picker` / `breed-badge` | choix et pastille de race (code court + couleur choisie par l'éleveur) sur collectes, chargements, lots, prix |

Jetons de couleur et typographie : [design/tokens.css](../design/tokens.css) et [DESIGN-SYSTEM](../design/DESIGN-SYSTEM.md).

## 7. Qualité front

- Performance : routes lazy, `@defer` pour graphiques, images en `NgOptimizedImage`, budget initial < 300 ko gzip (vérifié par `angular.json budgets` en CI).
- Accessibilité : cibles 44 px, `aria-label` sur boutons icônes, focus visible, `lang="fr"`, tests axe dans Playwright.
- Tests : composants `ui` et pipes (Vitest + Angular Testing Library) ; parcours e2e mobile (Playwright, viewport 390×844) pour chaque UC du MVP.
- Messages d'erreur : chaque `code` métier de l'API a un libellé français dans `core/api/error-messages.ts` (test : aucun code sans libellé).
