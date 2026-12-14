# Stratégie et catalogue de tests

Objectif : **aucune règle métier, aucune permission, aucun parcours du MVP sans test automatisé**, plus des tests non fonctionnels (sécurité, performance, hors ligne, sauvegarde) et une recette avec les associés.

## 1. Niveaux

| Niveau | Outil | Où | Quand | Bloquant |
| ------ | ----- | -- | ----- | -------- |
| T1 Unitaires domaine | Vitest | `libs/domain/**/*.spec.ts` | chaque commit (hook) + CI | oui |
| T2 Unitaires API (cas d'usage avec faux ports) | Vitest/Jest | `apps/api/**/application/*.spec.ts` | CI | oui |
| T3 Intégration API (HTTP + PostgreSQL réel) | Supertest + Testcontainers | `apps/api/test/integration/**` | CI | oui |
| T4 Contrats | Zod ↔ OpenAPI ↔ client | `tools/contract-check` | CI | oui |
| T5 Composants Angular | Vitest + Angular Testing Library | `apps/web/**/*.spec.ts` | CI | oui |
| T6 E2E | Playwright (Chromium mobile 390×844, WebKit iPhone, Chromium bureau) | `apps/web-e2e` | CI sur `develop` et avant `main` | oui |
| T7 Accessibilité | axe-core dans Playwright | e2e | CI | oui (violations sérieuses) |
| T8 Performance front | Lighthouse CI | 5 pages clés | CI sur `develop` | oui (seuils PERF-3) |
| T9 Charge API | k6 | `tools/k6` | avant chaque version majeure, en recette | oui pour la mise en production |
| T10 Sécurité | gitleaks, npm audit, CodeQL, Trivy, ZAP baseline | CI / recette | chaque PR / avant production | oui (haut/critique) |
| T11 Migrations | migrate sur copie anonymisée de la production | recette | avant chaque livraison avec migration | oui |
| T12 Restauration | restauration complète sur serveur vierge | exploitation | mensuel + avant go-live | oui pour le go-live |
| T13 Appareils réels | Android entrée de gamme, iPhone | manuel | avant chaque version | oui pour le go-live |
| T14 Recette utilisateurs (UAT) | scénarios §6 avec les associés | recette | fin de chaque lot | oui |

Règles : [C-T-1 → C-T-6](../conventions/CONVENTIONS.md#7-tests). Seuils de couverture : domaine 95 %, API 80 %, web 60 %.

## 2. Catalogue des tests de règles (T1/T3)

Chaque ligne = un fichier de tests ; chaque règle listée a au moins un cas nominal **et** un cas de refus/limite.

| Suite | Règles | Cas indispensables |
| ----- | ------ | ------------------ |
| `domain/time.spec` | R-T-7, R-T-12 | jour local Dakar à 23:59 UTC ; fuseau à heure d'été (Paris) la veille/le lendemain du changement ; `Clock` figée |
| `domain/money.spec` | R-T-6 | XOF 0 décimale, EUR 2 décimales ; `roundMoney` ; refus d'additionner deux devises ; pas de flottant |
| `domain/indicators.spec` | R-T-8, doc 05 | **exemple de référence** (83,3 % / 66,7 % / 80 % / 20 % / 100 %) ; dénominateur 0 ⇒ `null` + raison ; agrégation par somme des numérateurs |
| `domain/eggs.spec` | R-P-1 → R-P-11 | aptes = collectés − défauts ; période de lot N = 7 puis N = 2 (changement en cours de lot) ; code lot ; âge 7 j accepté / 8 j refusé ; seuil d'alerte ; FIFO ; nature fécondable avec/sans mâle à la date ; vente à couver refusée si non fécondé ou > 7 j ; consommation ≤ 21 j |
| `domain/incubation.spec` | R-I-1 → R-I-11, R-E-1 → R-E-7 | calendrier J7/J21/J22/J24 depuis les paramètres copiés ; deux chargements = deux calendriers ; capacité exacte, +1 refusé ; race unique par chargement ; mirage somme = examinés ; Σ retraits + éclos ≤ chargés ; clôture équilibrée ; retournements générés seulement pour une couveuse manuelle jusqu'au jour d'arrêt |
| `domain/rearing.spec` | R-L-1 → R-L-8 | sortie ≤ vivants ; lot mono-race et même jour ; origines mélangées ; effectif jamais négatif ; tri par sexe ; promotion |
| `domain/genealogy.spec` | R-C-1 → R-C-9 | génération G0/G+1 ; pères probables à la date de collecte ; affectations sans chevauchement ; ratio ; consanguinité père/grand-père probable ; « données insuffisantes » si généalogie incomplète ; préférences d'origine sans effet bloquant |
| `domain/sales.spec` | R-V-1 → R-V-12 | prix par race puis « toutes races » ; tranche d'âge aux bornes ; disponible certain/prévu ; réservation ≠ effectif ; livraison partielle ; annulation ; réaffectation par ordre de commande quand l'éclosion est inférieure ; soldes/avances ; disponibilité œufs avec réserve couveuse |
| `domain/finance.spec` | R-D-1 → R-D-6 | une dépense mensuelle par mois ; non comptée avant confirmation ; stock jamais négatif ; achat = dépense + entrée ; mesuré/estimé ; coût de revient `null` sans affectation |
| `domain/health.spec` | R-S-1 → R-S-6 | décès rattaché ; origine du conseil obligatoire ; aucune fonction de dose ; seuil de mortalité ⇒ alerte ; délai d'attente ⇒ avertissement à la vente |
| `domain/forecast.spec` | doc 06, ADR 0008 | taux historiques vs repli (fiabilité HISTORY / WEAK / DEFAULT) ; **exemple chiffré couveuse 56** (débit ≈ 2,5/j, 105 places, ≈ 47 → 88 poussins/mois) ; arrondi vers le bas ; `kind: 'forecast'` présent |
| `api/members.int` | R-M-1 → R-M-4 | dernier admin protégé ; invitation expirée/réutilisée ; membre désactivé ⇒ 401 immédiat |
| `api/audit.int` | R-T-2, R-T-10, SEC-17 | chaque écriture ⇒ ligne de journal avant/après ; `meta` sur **toutes** les ressources (test qui parcourt l'OpenAPI) ; journal non modifiable |
| `api/idempotency.int` | R-T-4, REL-5 | même clé ⇒ même réponse, une seule ligne ; clé réutilisée avec un autre corps ⇒ 409 |
| `api/concurrency.int` | R-T-5, R-P-9, R-I-2, REL-6 | deux chargements simultanés sur la même collecte ; deux chargements dépassant la capacité ; deux livraisons sur le même lot ; `If-Match` périmé ⇒ 412 |
| `api/isolation.int` | R-T-1, SEC-8 | pour **chaque** route : ressource d'un autre élevage ⇒ 404 ; liste ne contient rien de l'autre élevage |
| `api/authz.int` | SEC-7, doc 07 | matrice rôle × route générée depuis la doc 07 ; route sans politique ⇒ test en échec |
| `api/auth.int` | SEC-2 → SEC-6, SEC-11, SEC-18 | rotation du refresh, réutilisation ⇒ famille révoquée ; récupération connue/inconnue indiscernable et mise en file ; jeton de réinitialisation valide/expiré/réutilisé ; sessions révoquées ; blocage progressif ; TOTP |
| `api/email-outbox.int` | SEC-4 | PostgreSQL réel et fournisseur Resend simulé : payload chiffré, réservation concurrente unique, reprise, succès et échec final sans fuite de données |
| `api/throttling.int` | SEC-5 | profils ; 30 utilisateurs sur une même IP non bloqués ; 429 + `Retry-After` |
| `api/files.int` | SEC-12 | type usurpé refusé ; > 5 Mo refusé ; EXIF supprimé ; URL signée expirée |
| `api/exports.int` | SEC-21, C-S-7 | cellule `=CMD()` neutralisée ; en-têtes période/date de génération ; respect des droits |
| `api/jobs.int` | doc 07, REL-7 | alertes idempotentes (`dedupe_key`), fermeture automatique, exécution à 05:00 locale, dépenses mensuelles une fois/mois, contrôle d'intégrité détecte un écart provoqué |
| `api/sync.int` | ADR 0007 | rejeu ordonné ; rejet métier isolé ; conflit ; double rejeu sans doublon ; UUID client invalide refusé |
| `api/localization.int` | ADR 0012 | élevage SN et FR : devise, paiements semés, téléphone E.164 ; changement de devise refusé après une vente |

## 3. Scénarios E2E (T6) — un par critère d'acceptation

| E2E | Critère (CDC §8) | Parcours |
| --- | ---------------- | -------- |
| E01 | 1 | inscription admin, invitation gestionnaire par lien, connexion des deux, gestionnaire sans accès « Membres » |
| E02 | 2 | ponte < 30 s (chronométré), date sélectionnable jusqu'à aujourd'hui incluse, lot créé ; durée de lot passée à 2 j ⇒ nouveau lot au bon moment |
| E03 | 3 | stock avec âges ; œuf de 8 j refusé au chargement |
| E04 | 4 | couveuse 56 ; dépassement refusé ; couveuse manuelle ⇒ tâches de retournement cochées avec auteur |
| E05 | 5 | deux chargements à des dates différentes ⇒ deux calendriers |
| E06 | 6 | mirage J7 ⇒ retraits ⇒ « compléter » ⇒ nouveau chargement |
| E07 | 7 | éclosion, sortie +24 h, lot créé avec origines, vaccin J1 |
| E08 | 8 | clôture J24 avec causes, bilan équilibré |
| E09 | 9 | bilan avec taux et dénominateurs ; « données insuffisantes » sur un chargement sans mirage |
| E10 | 10 | réservation de 10 poussins prévus ⇒ disponible −10 |
| E11 | 11 | acompte, 2 livraisons partielles, solde ⇒ dette juste à chaque étape |
| E12 | 12 | prix suit l'âge du lot (horloge avancée) |
| E13 | 13 | dépense mensuelle proposée le 1er, confirmée |
| E14 | 14 | tri par sexe, promotion d'une femelle ⇒ génération et pères probables |
| E15 | 15 | mâle affecté à un groupe avec ses filles probables ⇒ avertissement, confirmation tracée |
| E16 | 16 | correction ⇒ journal avec auteur et motif |
| E17 | 17 | deux races : lots, chargements, prix et disponibilités séparés |
| E18 | 18 | vente d'œufs à couver et de consommation ; refus de non fécondés en « à couver » |
| E19 | 19 | auteur visible sur listes et fiches, onglet Historique, fil d'activité (parcourt 10 écrans) |
| E20 | 20 | client « quartier » et « appel direct » |
| E21 | hors ligne | `setOffline` : ponte + décès + dépense ⇒ en attente ⇒ synchronisés sans doublon ; échec métier corrigeable |
| E22 | PWA | installation, démarrage hors ligne, bannière de nouvelle version, pas de rechargement pendant une saisie |
| E23 | sécurité UI | lecteur ne voit aucun bouton d'écriture ; URL directe d'écriture ⇒ accès refusé |
| E24 | localisation | élevage FR : montants en €, téléphone +33 |
| E25 | états d'écran | vide / erreur réseau / accès refusé sur 5 écrans |
| E26 | identité | mobile : confirmation et visibilité indépendantes des mots de passe, invitation, récupération e-mail générique et réinitialisation ; sept pays et placeholder international |

Les tests d'intégration d'e-mail utilisent PostgreSQL réel et `FakeEmailProvider` ; ils n'appellent jamais Resend. Le parcours E26 intercepte les réponses de l'API et vérifie aussi qu'aucune confirmation de mot de passe ni aucun jeton n'est exposé.

## 4. Tests non fonctionnels

| Test | Contenu | Critère |
| ---- | ------- | ------- |
| k6 « journée type » | 30 utilisateurs virtuels : `/today`, ponte, chargement, commande, livraison, listes | PERF-5, PERF-6, 0 % d'erreurs |
| k6 « pic de synchronisation » | 30 appareils rejouant 50 opérations chacun | pas d'erreur 5xx, pas de doublon |
| Jeu de données volumineux | générateur : 2 ans, 3 races, 4 couveuses | PERF-6, PERF-7 |
| Lighthouse CI | Aujourd'hui, Œufs, Couveuse, Commande, Disponibilités | PERF-2, PERF-3 |
| ZAP baseline | recette authentifiée (script de login) | aucune alerte haute |
| Restauration | dump + fichiers sur serveur vierge, contrôle de cohérence (compteurs, nombre de lignes, connexion) | REL-3 |
| Migration | `migrate deploy` sur copie anonymisée de la prod, puis e2e de fumée | REL-9 |
| Montée de version | client v N ouvert pendant le déploiement de N+1 | REL-8 |
| Chaos léger | coupure de la base 30 s ; redémarrage de l'API pendant une synchro | reprise sans perte |
| Appareils réels | Android 2 Go RAM, iPhone ; soleil ; 3G | MOB-1 → MOB-6 |

## 5. Données de test

- Fabriques par entité (`test/factories`), `Clock` figée au **2026-12-14 08:00 Africa/Dakar** par défaut.
- Jeu « élevage type » : 2 races (codes `RA1`, `RA2` — pas de nom de race en dur dans les règles), 1 groupe par race, 2 couveuses (1 auto 56, 1 manuelle 30), 3 lots de poussins, 5 clients, 10 commandes.
- Jeu volumineux généré (pas de données réelles).
- Données de démonstration (`is_demo`) distinctes des données de test.

## 6. Recette utilisateurs (UAT) — à la fin de chaque lot

Avec au moins deux associés, sur leurs propres téléphones, en recette avec des données réalistes :

| Lot | Scénarios |
| --- | --------- |
| S0 | s'inscrire, inviter, se connecter sur 2 téléphones, installer la PWA, voir qui a fait quoi |
| S1 | saisir la situation réelle (races, reproducteurs, groupes) ; une semaine de ponte réelle ; sortir des œufs |
| S2 | suivre au moins un chargement complet J0 → J24 en parallèle du cahier papier ; comparer les chiffres |
| S3 | prendre 3 vraies commandes (dont une d'œufs), acompte Wave, livraison partielle |
| S4 | saisir un mois de dépenses, un épisode de santé, un traitement |
| S5 | lire la planification et juger si les recommandations sont crédibles ; travailler une matinée hors réseau |

Chaque anomalie ⇒ ticket avec capture, appareil, étapes ; correction + test de non-régression (C-T-4) avant clôture du lot.
