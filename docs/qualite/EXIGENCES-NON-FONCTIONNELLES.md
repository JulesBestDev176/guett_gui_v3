# Exigences non fonctionnelles vérifiables

Chaque exigence a un identifiant, une cible mesurable et **sa vérification**. Elles sont reprises dans [TASKS](../plan/TASKS.md) et contrôlées avant chaque mise en production ([checklist de livraison](CHECKLISTS.md#3-livraison-en-production)). Référence sécurité : OWASP ASVS 4 niveau 2 et OWASP Top 10.

## 1. Sécurité (SEC)

| ID | Exigence | Vérification |
| -- | -------- | ------------ |
| SEC-1 | Toutes les communications en HTTPS (TLS 1.2+), HSTS 1 an, redirection HTTP→HTTPS | test `curl`, SSL Labs ≥ A |
| SEC-2 | Mots de passe argon2id, ≥ 8 caractères, refus des 10 000 mots de passe les plus courants | tests unitaires auth |
| SEC-3 | Jeton d'accès 15 min en mémoire ; refresh rotatif httpOnly/Secure/SameSite=Strict ; réutilisation ⇒ révocation de la famille | tests d'intégration auth |
| SEC-4 | Pas d'énumération de comptes (login, mot de passe oublié, invitation) | tests API (réponses et temps identiques ± 50 ms) |
| SEC-5 | Limitation de débit par profil ([architecture/04](../architecture/04-securite.md) §4) ; clé **utilisateur** en priorité car les opérateurs mobiles partagent des IP (CGNAT) ; login limité par **IP + identifiant** | tests 429 ; test « 30 utilisateurs derrière la même IP peuvent travailler » |
| SEC-6 | Blocage progressif après échecs de connexion (délai exponentiel, pas de verrouillage définitif) | test d'intégration |
| SEC-7 | Autorisations CASL sur 100 % des routes ; matrice rôle × route testée | test de couverture des politiques + matrice |
| SEC-8 | Isolement des élevages : aucune lecture/écriture croisée (IDOR) | suite « 2 élevages » sur toutes les routes (réponse 404) |
| SEC-9 | Validation stricte des entrées (Zod `.strict()`, tailles max), corps JSON ≤ 1 Mo | tests de fuzz légers (fast-check) sur les schémas |
| SEC-10 | En-têtes : CSP stricte, `X-Content-Type-Options`, `Referrer-Policy: same-origin`, `Permissions-Policy` minimal, pas de `X-Powered-By` | ZAP baseline + test d'en-têtes |
| SEC-11 | CSRF : API en Bearer ; cookie de refresh limité à `/auth`, SameSite=Strict + en-tête obligatoire | test d'intégration |
| SEC-12 | Fichiers : types autorisés (JPEG, PNG, WebP, PDF), 5 Mo max, signature vérifiée, ré-encodage, URL signées 5 min | tests d'intégration |
| SEC-13 | Secrets hors dépôt, rotation documentée (JWT, VAPID, S3, SMTP, base) | gitleaks CI ; procédure dans le runbook |
| SEC-14 | Dépendances sans vulnérabilité haute/critique connue | `npm audit`, Dependabot/Renovate, Trivy sur les images |
| SEC-15 | Analyse statique de sécurité | CodeQL en CI |
| SEC-16 | Analyse dynamique | OWASP ZAP baseline sur la recette avant chaque mise en production |
| SEC-17 | Journal d'audit append-only (droits SQL), horodaté, avec `requestId` | test : l'utilisateur applicatif ne peut pas `UPDATE/DELETE` |
| SEC-18 | Comptes administrateurs : double authentification TOTP **proposée** (obligatoire si l'élevage l'active) | tests auth |
| SEC-19 | Conteneurs non root, système de fichiers en lecture seule sauf volumes, ports internes non exposés (seul Caddy écoute) | revue compose + scan Trivy |
| SEC-20 | Base de données non exposée sur Internet, accès admin par tunnel SSH ; SSH par clé, pare-feu (ufw) 22/80/443 seulement, fail2ban | revue serveur (checklist) |
| SEC-21 | Injection de formules CSV neutralisée ; PDF sans HTML non échappé | tests unitaires exports |

## 2. Confidentialité et conformité (PRIV)

| ID | Exigence | Vérification |
| -- | -------- | ------------ |
| PRIV-1 | Minimisation : client = nom, téléphone, zone, notes ; pas de pièce d'identité, pas de géolocalisation précise | revue du modèle |
| PRIV-2 | Information des utilisateurs : CGU et politique de confidentialité (par pays, Sénégal d'abord) acceptées à l'inscription, versionnées | e2e inscription |
| PRIV-3 | Droits des personnes : export des données d'un client, anonymisation sur demande (ventes conservées, identité effacée) | test d'intégration |
| PRIV-4 | Déclaration du traitement auprès de l'autorité compétente si requise (Sénégal : CDP, loi 2008-12) — **à vérifier par le porteur** | tâche de conformité |
| PRIV-5 | Hébergement et sauvegardes : localisation connue et documentée ; sauvegardes chiffrées | runbook |
| PRIV-6 | Suppression d'un compte utilisateur : désactivation + anonymisation du profil ; ses actions passées restent attribuées à « Ancien membre (nom initial) » pour l'audit | test d'intégration |

## 3. Performance (PERF)

Conditions de référence : Android d'entrée de gamme (2 Go RAM, Chrome), réseau « 3G rapide » (1,6 Mb/s, 150 ms RTT).

| ID | Exigence | Vérification |
| -- | -------- | ------------ |
| PERF-1 | Bundle JS initial ≤ 300 ko gzip ; chaque route lazy ≤ 150 ko | budgets `angular.json` bloquants |
| PERF-2 | Premier affichage (LCP) ≤ 2,5 s en 3G rapide au 1er lancement ; ≤ 1 s lancements suivants (service worker) | Lighthouse CI (mobile) |
| PERF-3 | Lighthouse mobile : Performance ≥ 85, Accessibilité ≥ 95, Bonnes pratiques ≥ 95, PWA installable | Lighthouse CI sur 5 pages clés |
| PERF-4 | INP ≤ 200 ms sur les saisies (ponte, mirage) | Lighthouse / Web Vitals en recette |
| PERF-5 | API : p95 ≤ 300 ms et p99 ≤ 800 ms en lecture, p95 ≤ 500 ms en écriture, à 30 utilisateurs simultanés | k6 en recette avant chaque version majeure |
| PERF-6 | `/today` ≤ 400 ms p95 avec 2 ans de données simulées (≈ 4 000 collectes, 500 chargements, 300 lots, 5 000 ventes) | k6 + jeu de données volumineux |
| PERF-7 | Requêtes de liste indexées ; aucune requête > 100 ms sur le jeu volumineux | `pg_stat_statements` + `EXPLAIN ANALYZE` en recette |
| PERF-8 | Compression Brotli/gzip, cache HTTP long (`immutable`) pour les fichiers hachés, `no-cache` pour `index.html` et `ngsw.json` | test d'en-têtes |
| PERF-9 | Images envoyées redimensionnées côté client (≤ 1600 px, WebP/JPEG 80 %) avant téléversement | test e2e |
| PERF-10 | Pool de connexions Prisma dimensionné (≤ 10), délais d'attente explicites (requête 10 s, transaction 15 s) | revue config |
| PERF-11 | Données consommées : une journée d'usage type ≤ 2 Mo hors première installation | mesure manuelle en recette |

## 4. Fiabilité, disponibilité, exploitation (REL)

| ID | Exigence | Vérification |
| -- | -------- | ------------ |
| REL-1 | Disponibilité visée 99,5 % / mois (hors maintenance annoncée) | supervision Uptime Kuma |
| REL-2 | Sauvegarde PostgreSQL quotidienne + WAL (PITR) ou dump toutes les 6 h ; fichiers synchronisés quotidiennement ; copie hors site chiffrée ; rétention 30 j quotidiennes + 12 mensuelles | contrôle quotidien automatique + alerte |
| REL-3 | **RPO ≤ 6 h, RTO ≤ 4 h** ; restauration testée **chaque mois** sur un serveur vierge | procès-verbal de test dans `docs/exploitation/` |
| REL-4 | Aucune perte silencieuse de saisie : file hors ligne persistée, `storage.persist()`, avertissement avant déconnexion avec opérations en attente | e2e hors ligne |
| REL-5 | Idempotence de toutes les écritures (double clic, rejeu, réseau instable) | tests d'intégration |
| REL-6 | Concurrence : deux associés sur la même ressource ⇒ un seul succès ou un conflit explicite | tests de concurrence (Promise.all) |
| REL-7 | Compteurs dénormalisés vérifiés chaque nuit contre les mouvements ; écart ⇒ alerte admin + journal | job `IntegrityCheckJob` testé |
| REL-8 | Mises à jour sans casser les clients ouverts : API rétrocompatible pendant au moins une version ; la PWA détecte une version incompatible (`X-Min-Client-Version`) et propose la mise à jour | test e2e de montée de version |
| REL-9 | Migrations rétrocompatibles (expand/contract), appliquées automatiquement au démarrage, testées sur une copie de la production avant livraison | checklist de livraison |
| REL-10 | Arrêt propre (SIGTERM) : fin des requêtes en cours, jobs interrompus proprement | test manuel + `enableShutdownHooks` |
| REL-11 | Healthchecks `/health` (vivant) et `/ready` (base joignable, migrations à jour) ; redémarrage automatique des conteneurs | test compose |
| REL-12 | Supervision : disponibilité, certificat (expiration < 14 j), disque (> 80 %), sauvegarde manquée, job quotidien manqué, taux de 5xx > 1 % ⇒ alerte e-mail/Telegram à l'admin technique | test d'alerte en recette |
| REL-13 | E-mails délivrables : domaine avec SPF, DKIM, DMARC ; fournisseur SMTP transactionnel | test mail-tester ≥ 9/10 |
| REL-14 | Horloge : serveur synchronisé NTP ; saisies hors ligne gardent la date métier saisie ; écart d'horloge client > 5 min signalé | test unitaire + e2e |

## 5. Compatibilité et ergonomie mobile (MOB)

| ID | Exigence | Vérification |
| -- | -------- | ------------ |
| MOB-1 | Navigateurs : Chrome Android ≥ 2 dernières versions majeures, Safari iOS ≥ 16.4, Samsung Internet, Chrome/Edge/Firefox bureau récents | Playwright (Chromium, WebKit, Firefox) + test sur appareils réels |
| MOB-2 | Écrans de 360 px à 1920 px, portrait prioritaire ; pas de défilement horizontal | e2e captures 360/390/768/1280 |
| MOB-3 | iOS : installation guidée (« Ajouter à l'écran d'accueil »), notifications seulement si installée (iOS ≥ 16.4) ; données hors ligne protégées contre l'effacement (installée + `persist`) | test manuel iPhone |
| MOB-4 | Saisies quotidiennes (ponte, mirage, décès, vente rapide) en ≤ 30 s et ≤ 5 touchers | chronométrage en recette avec les associés |
| MOB-5 | Lisibilité en plein soleil : contraste AA (texte de valeur ≥ AAA si possible), taille ≥ 16 px pour les champs | audit axe + test terrain |
| MOB-6 | Clavier numérique pour les quantités/montants (`inputmode`) ; pas de zoom involontaire iOS (champs 16 px) | e2e + test manuel |

## 6. Accessibilité (A11Y)

| ID | Exigence | Vérification |
| -- | -------- | ------------ |
| A11Y-1 | WCAG 2.1 AA sur les écrans du MVP | axe-core dans Playwright (0 violation sérieuse) |
| A11Y-2 | Navigation clavier complète sur bureau, focus visible, ordre logique | test manuel |
| A11Y-3 | Lecteurs d'écran : libellés, rôles, annonces `aria-live` des toasts et erreurs | test TalkBack rapide |
| A11Y-4 | `prefers-reduced-motion` respecté | revue CSS |

## 7. Observabilité (OBS)

| ID | Exigence | Vérification |
| -- | -------- | ------------ |
| OBS-1 | Logs JSON structurés avec `requestId`, `userId` (pas de nom), `farmId`, durée, statut | revue + test |
| OBS-2 | Erreurs front remontées (`/client-errors`, throttlé) avec version de l'app et route | test e2e |
| OBS-3 | Code incident affiché à l'utilisateur sur toute erreur 5xx, retrouvable dans les logs | test e2e |
| OBS-4 | Rétention des logs 30 jours, sans données personnelles | revue config |

## 8. Maintenabilité (MAINT)

| ID | Exigence | Vérification |
| -- | -------- | ------------ |
| MAINT-1 | Conventions [CONVENTIONS.md](../conventions/CONVENTIONS.md) respectées | lint + revue |
| MAINT-2 | Couverture minimale C-T-5 | CI bloquante |
| MAINT-3 | Documentation à jour (README par app/lib, OpenAPI, ADR) | checklist de revue |
| MAINT-4 | Mise à jour des dépendances mensuelle ; Angular/Nest/Node/Postgres sur une version supportée (LTS) | Renovate + revue trimestrielle |
