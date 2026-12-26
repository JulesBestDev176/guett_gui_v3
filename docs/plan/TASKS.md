# Plan complet des tâches — de la préparation à l'exploitation

**Règles du plan**
- Une tâche est cochée `[x]` seulement quand elle est **réalisée et vérifiée** selon la [définition de « fini »](../qualite/CHECKLISTS.md#1-définition-de-fini-une-tâche), dans le même commit que le code. `[~]` = en cours (préciser ce qui reste).
- Chaque tâche respecte les [conventions](../conventions/CONVENTIONS.md) et les [exigences non fonctionnelles](../qualite/EXIGENCES-NON-FONCTIONNELLES.md). Les tests suivent la [stratégie de tests](../qualite/STRATEGIE-DE-TESTS.md).
- Références : **F** fonctionnalité, **UC** cas d'utilisation, **R** règle métier, **C** convention, **SEC/PERF/REL/MOB/A11Y/OBS/PRIV** exigence, **E** scénario e2e.
- Chaque lot se termine par une tâche **« Vérification de fin de lot »** : rien ne passe au lot suivant sans elle.
- Ordre : P → S0 → S1 → (mise en service progressive) → S2 → S3 → **L (go-live MVP)** → S4 → S5 → R (exploitation continue) → S6.

---

## P — Préparation (avant la première ligne de code)

- [ ] **P.1 Réponses aux questions bloquantes** — Q1–Q3, Q5b, Q5d, Q7, Q12, Q13, Q18, Q22, Q24 de [QUESTIONS](../fonctionnel/QUESTIONS.md) ; à défaut, noter que les valeurs par défaut s'appliquent.
- [ ] **P.2 Maquettes prioritaires validées** — Aujourd'hui, Ponte, Œufs, Couveuse, Chargement, Commande, Vente rapide ([ECRANS](../design/ECRANS.md)) ; validées sur téléphone par au moins deux associés.
- [ ] **P.3 Comptes et accès** — dépôt Git privé (GitHub) avec `main`/`develop` protégées ; compte fournisseur VPS ; nom de domaine ; fournisseur SMTP transactionnel ; stockage objet compatible S3 (ou MinIO sur le VPS) ; stockage de sauvegarde hors site ; gestionnaire de mots de passe pour les secrets. Propriétaire de chaque compte noté dans `docs/exploitation/COMPTES.md` (sans les secrets).
- [ ] **P.4 Choix d'hébergement** — VPS (2 vCPU, 4 Go, 80 Go), région la plus proche du Sénégal avec bonne latence (mesurer depuis Dakar), coût mensuel validé par les associés. Q24.
- [ ] **P.5 Conformité** — rédiger CGU et politique de confidentialité (Sénégal), vérifier l'obligation de déclaration auprès de la CDP (loi 2008-12). PRIV-2, PRIV-4.
- [ ] **P.6 Environnement de développement** — Node LTS (22), pnpm ou npm 10, Docker Desktop, VS Code + extensions (ESLint, Prettier, Angular, Prisma, Playwright), Git configuré (fin de ligne LF : `.gitattributes`).
- [ ] **P.7 Gel du périmètre MVP** — S0→S3 relus et acceptés ; toute demande nouvelle passe dans `QUESTIONS.md` ou après le MVP.

---

## S0 — Socle technique, sécurité, localisation, qualité

### Dépôt et outillage
- [ ] **T0.1 Monorepo** — Nx, `apps/web` (Angular standalone, zoneless, Tailwind v4), `apps/api` (NestJS), `apps/web-e2e` (Playwright), `libs/domain`, `libs/contracts`, `libs/test-utils` ; tags et `enforce-module-boundaries`. C-G-9.
- [ ] **T0.2 Qualité de code automatisée** — TypeScript strict (C-G-1), ESLint (règles C-G-2/6/8, C-F-12, `no-restricted-imports` inter-modules C-A-9), Prettier, Husky + lint-staged + commitlint (C-V-2), gitleaks en pré-commit (C-V-6), `.editorconfig`, `.gitattributes`.
- [ ] **T0.3 Scripts de garde** (`tools/guards`) exécutés en CI :
  - détection de valeurs métier/pays en dur (`Goliath`, `'XOF'`, `'FCFA'`, `'Africa/Dakar'`, `'+221'`, `7` jours…) hors seeds/tests (C-G-7, C-L-2) ;
  - chaque `R-…` du document 02 apparaît dans au moins un nom de test (C-T-1) ;
  - chaque route a `@CheckPolicies` ou `@Public` (C-A-3) ;
  - chaque `POST` exige `Idempotency-Key` (C-A-4) ;
  - aucune chaîne française en dur dans les templates (C-L-1).
- [ ] **T0.4 Infra locale** — `infra/docker-compose.dev.yml` (PostgreSQL 16, MinIO, Mailpit), `.env.example` complet et commenté, proxy Angular `/api`, script `npm run dev` unique.

### Données et domaine de base
- [ ] **T0.5 Prisma** — schéma initial (identity, farms, country_profiles, currencies, payment_methods, audit, idempotency, sequences, job_runs), UUID v7, colonnes d'audit/version (C-B-2), `CHECK >= 0` (C-B-3), extension `farmScope` (C-S-1), extension auteurs `created_by/updated_by`, droits SQL (utilisateur applicatif sans `UPDATE/DELETE` sur `audit_logs`, utilisateur de migration séparé) SEC-17.
- [ ] **T0.6 Seeds** — référence (profils pays SN, CI, ML, BF, GN, CM, FR ; devises), valeurs de départ par langue (motifs, catégories, canaux), données de démonstration `is_demo` ; idempotents (C-B-9).
- [ ] **T0.7 Domain : temps, argent, quantités** — `Clock` (réelle/figée), `LocalDate`, calculs de jours dans un fuseau ; `Money`, `roundMoney`, `formatMoney` ; `assertNonNegativeInt` ; tests Dakar + Paris (heure d'été), XOF + EUR. R-T-6, R-T-7, R-T-12, ADR 0012.
- [ ] **T0.8 Contrats** — `libs/contracts` : schémas Zod `.strict()` communs (pagination, `meta`, `problem+json`, `Money`, `LocalDate`, téléphone E.164), génération OpenAPI 3.1, vérification contrat ↔ OpenAPI en CI (T4).

### Socle API
- [ ] **T0.9 Socle API** — config validée au démarrage (C-A-13), `nestjs-pino` JSON avec `requestId` et masquage des données personnelles (C-A-12, OBS-1), `nestjs-cls` + transactional (C-A-7), filtre `DomainError` → problem+json sans stack (C-A-6), `/health` et `/ready` (REL-11), arrêt propre (REL-10), helmet + CSP + en-têtes (SEC-10), limite de corps 1 Mo (SEC-9), CORS restreint, compression, OpenAPI servi en recette seulement.
- [ ] **T0.10 Auth** — inscription (élevage + admin, choix du **pays** qui pré-remplit devise/fuseau/langue/paiements), connexion e-mail/téléphone (E.164, `libphonenumber-js`), argon2id (SEC-2), jeton 15 min + refresh rotatif httpOnly et détection de réutilisation (SEC-3, SEC-11), déconnexion (tous appareils), mot de passe oublié sans énumération (SEC-4, C-S-4), blocage progressif (SEC-6), TOTP admin optionnel (SEC-18), acceptation versionnée des CGU (PRIV-2). F-01-1/2/3, R-M-4, UC-01.
- [ ] **T0.11 CASL** — fabrique d'abilities (matrice doc 07), `PoliciesGuard` global, `@CheckPolicies`, réponse 404 pour un objet d'un autre élevage (C-S-2), tests : matrice rôle × route (SEC-7), suite d'isolement « 2 élevages » réutilisable par toutes les routes (SEC-8).
- [ ] **T0.12 Throttler** — profils `default`, `burst`, `auth-login` (IP + identifiant), `auth-sensitive`, `sync`, `reports`, `files` ; clé utilisateur en priorité (CGNAT) ; `Retry-After` ; tests dont « 30 utilisateurs, même IP » (SEC-5).
- [ ] **T0.13 Idempotence et concurrence** — intercepteur `Idempotency-Key` (stockage réponse 48 h, clé + empreinte du corps), ETag/`If-Match` → 412, helper d'écriture conditionnelle (C-A-8) ; tests R-T-4, R-T-5, REL-5, REL-6.
- [ ] **T0.14 Journal et auteurs** — service d'audit (avant/après, motif) dans la transaction, bloc `meta` dans toutes les réponses, `/history/{type}/{id}`, test « toute ressource a `meta` » (parcours OpenAPI). F-01-6, F-01-8, R-T-2, R-T-10, ADR 0011.
- [ ] **T0.15 Élevage et membres** — paramètres d'élevage (pays, devise figée après la 1re donnée financière, locale, fuseau, langue, unités, plateau, durée de lot, conservation…), moyens de paiement, membres, invitations par lien (expiration, usage unique, partage WhatsApp), dernier admin protégé, désactivation immédiate (sessions révoquées), anonymisation d'un ancien membre (PRIV-6). F-01-4/5, F-02-1, UC-02, R-M-1→3.
- [ ] **T0.16 Erreurs client et version** — `POST /client-errors` (throttlé, OBS-2), en-tête `X-App-Version` / `X-Min-Client-Version` (REL-8), code incident sur les 5xx (OBS-3).

### Socle web
- [ ] **T0.17 Web : shell et design system** — jetons V2, Geist, Lucide, Tailwind ; composants `shared/ui` de base (bouton, champ, sheet, toast, carte, liste, squelette, état vide/erreur/refus/hors ligne) ; `audit-meta`, `actor-chip`, `history-tab` ; layout mobile (barre basse + « + ») et bureau ; tests composants + axe. C-F-1/7/10/13, A11Y-1.
- [ ] **T0.18 Web : localisation** — Transloco (`fr.json`), pipes `money`, `localDate`, `age`, `qty`, `phone` selon le contexte d'élevage ; garde de chaînes en dur. C-L-1→4, ADR 0012.
- [ ] **T0.19 Web : auth et droits** — `AuthService` (signals, jeton en mémoire), intercepteurs (bearer, refresh unique concurrent, idempotency, version), `@casl/angular` + directive `*ableTo` (C-F-8), garde de routes, pages connexion/inscription/invitation/mot de passe oublié.
- [ ] **T0.20 Web : PWA** — ngsw (stratégies de cache, `index.html` no-cache, PERF-8), manifeste et icônes Ngunu gui (depuis `GuetteGui_V2/apps/frontends/farm-app/public/brand`), bannière de mise à jour sans recharger pendant une saisie, aide d'installation iOS (MOB-3), `storage.persist()`, budgets bloquants (PERF-1). F-20-1.
- [ ] **T0.21 Web : OutboxService et TanStack Query** — toutes les mutations passent par l'outbox (en ligne seulement à ce stade), clés de requêtes centralisées (C-F-3), avertissement avant déconnexion si opérations en attente (REL-4). ADR 0007.
- [ ] **T0.22 Web : paramètres et profil** — écrans élevage (pays, devise, fuseau, paiements…), membres, invitations, profil (langue, mot de passe, TOTP), À propos (version). UC-01, UC-02.

### Tests, CI/CD, environnements
- [ ] **T0.23 Infrastructure de tests** — Vitest (domaine, web), Testcontainers PostgreSQL (base par fichier), fabriques `libs/test-utils`, `Clock` figée par défaut, Playwright (390×844 Chromium, iPhone WebKit, bureau), axe-core, seuils de couverture (C-T-5).
- [ ] **T0.24 CI** — GitHub Actions : install avec cache, `nx affected -t lint typecheck test build`, gardes T0.3, intégration Postgres, e2e, Lighthouse CI (PERF-3), `npm audit` + Dependabot/Renovate (SEC-14), CodeQL (SEC-15), gitleaks, construction des images + Trivy (SEC-19).
- [ ] **T0.25 Images et compose** — Dockerfiles multi-étapes (non root, Node LTS slim, `HEALTHCHECK`), `docker-compose.prod.yml` (api, web statique via Caddy, postgres, minio), Caddy (TLS, HSTS, compression, cache, en-têtes), migrations au démarrage (`prisma migrate deploy`).
- [ ] **T0.26 Recette (staging)** — ressource Coolify de recette ([DEPLOIEMENT](../exploitation/DEPLOIEMENT.md)), déploiement automatique depuis `develop`, données de démonstration, accès restreint (mot de passe Caddy), e-mails vers Mailpit ou boîte de test.
- [ ] **T0.27 Sauvegardes dès la recette** — job `pg_dump` + fichiers, chiffrement, copie hors site, contrôle quotidien et alerte ; script de restauration documenté. REL-2.
- [ ] **T0.28 Documentation développeur** — README racine (démarrer en 5 commandes), README par app/lib, `CONTRIBUTING.md` (branches, PR, checklists), modèle de PR contenant la checklist « fini ».

### Fin de lot
- [ ] **T0.V Vérification de fin de lot S0** — E01, E16 (partiel), E19 (partiel), E22, E23, E24 verts ; matrice CASL et isolement verts ; ZAP baseline sur la recette sans alerte haute ; Lighthouse ≥ seuils sur connexion/accueil ; restauration de la sauvegarde de recette réussie ; UAT S0 avec deux associés.

---

## S1 — Races, cheptel, ponte, stock d'œufs

- [ ] **T1.1 Domain : œufs** — âge, validité (paramètre), état frais/bientôt/périmé, période de lot de N jours (changement de N), nature fécondable/non fécondée, compatibilité vente à couver/consommation, FIFO. R-P-1→11 (tests avec N = 7 et N = 2).
- [ ] **T1.2 Domain : généalogie de base** — génération, pères probables à une date, ratio. R-C-2, R-C-4→6, R-C-9.
- [ ] **T1.3 Référentiels** — **races créées par l'éleveur** (aucune par défaut, code court unique, paramètres d'incubation/croissance), lignées, défauts d'œufs, motifs de retrait, causes de mortalité, canaux clients (réseaux, quartier, appel direct…) ; désactivation au lieu de suppression ; données d'exemple supprimables. F-02-2/3/6, UC-26, ADR 0010.
- [ ] **T1.4 Fournisseurs (base)** — CRUD minimal (éleveurs, vendeurs). F-14-3.
- [ ] **T1.5 Animaux** — fiche, liste paginée filtrée (race, sexe, groupe, statut), événements (sortie, décès, vente, réforme), achat d'un reproducteur mâle ou femelle (dépense optionnelle différée en S4), génération. F-03-1→4, R-C-1/1b/2/9, UC-04.
- [ ] **T1.6 Groupes** — CRUD (une race par groupe), affectations datées (contrainte d'exclusion), composition à une date, ratio et alerte sans mâle. F-04-1→3, R-C-1c, R-C-4→6.
- [ ] **T1.7 Situation initiale** — assistant (races, reproducteurs, groupes ; couveuses et lots en S2), reprenable, saisie en masse. F-03-5, UC-03.
- [ ] **T1.8 Ponte** — `POST /egg-collections` (un par groupe et par jour, correction motivée), nature fécondable, lot par race de N jours auto + code, historique, taux de ponte par race (`null` si données insuffisantes). F-05-1→3, R-P-1→3, R-P-10, UC-05.
- [ ] **T1.9 Stock d'œufs** — vue stock par race/collecte, sorties motivées (casse, consommation familiale, don…), sortie groupée des périmés, écritures conditionnelles, test de concurrence. F-06-1→3, R-P-5/6/9, UC-06.
- [ ] **T1.10 Web : Œufs** — écran Œufs, sheet de ponte < 30 s (clavier numérique, valeurs de la veille proposées), stock avec badges d'âge, fiche lot ; E02, E03.
- [ ] **T1.11 Web : races, reproducteurs et groupes** — Paramètres › Races, liste et fiche reproducteur, achat, groupe et affectations, assistant de situation initiale.
- [ ] **T1.V Vérification de fin de lot S1** — règles R-P et R-C couvertes ; E02, E03, E17 (partie œufs) verts ; jeu volumineux : listes œufs < 100 ms ; UAT S1 (situation réelle saisie, une semaine de ponte réelle).
- [ ] **T1.P Mise en service progressive** — premier déploiement en production (procédure L.1–L.6 allégée : serveur, sauvegarde, supervision), saisie de la situation réelle, ponte quotidienne dans l'app en parallèle du cahier.

---

## S2 — Couveuses → poussins → lots, Aujourd'hui

- [ ] **T2.1 Domain : incubation** — calendrier d'un chargement à partir des paramètres copiés, occupation, capacité, bilan, invariants, indicateurs (exemple de référence du doc 05), retournements. R-I-1→11, R-E-1→7, R-T-9.
- [ ] **T2.2 Couveuses** — CRUD, type automatique/manuelle, nombre de places propre, états (active, en panne, hors service), occupation. F-07-1/2, R-I-3/9.
- [ ] **T2.3 Retournements** — tâches générées pour les couveuses manuelles jusqu'au jour d'arrêt, « fait » avec auteur et heure, rappel. F-07-7, R-I-11.
- [ ] **T2.4 Chargement** — race du chargement (R-I-10), proposition FIFO des fécondables, `POST /incubators/{id}/batches` (sources, péremption, capacité, forçage admin motivé), sorties de stock, test de concurrence (2 chargements simultanés). F-07-3/4/6, UC-07.
- [ ] **T2.5 Mirage et retraits** — mirage → retraits pré-remplis, retraits libres, saisie groupée, places libres. F-08-1→3, UC-08.
- [ ] **T2.6 Remplacement** — retrait A + chargement B dans une transaction. F-07-5, R-I-7, UC-09.
- [ ] **T2.7 Éclosions** — saisies multiples J21–J23. F-08-4, UC-10.
- [ ] **T2.8 Poussinières** — bâtiments, capacité, occupation. F-09-1.
- [ ] **T2.9 Sortie de couveuse** — transfert vers lot (nouveau/existant, même race), origines, mélange, vaccination J1 (protocole minimal), transaction hatchery + flock. F-09-2/3, R-L-1→3, R-L-8, UC-11.
- [ ] **T2.10 Lots d'élevage** — fiche, âge, tranche (affichage), événements, décès rapide, déplacement, ajustement motivé. F-10-1→3, R-L-4, R-S-1, UC-13.
- [ ] **T2.11 Clôture J24** — répartition des restants par cause, bilan équilibré, lecture seule ensuite. F-08-5, R-E-6/7, UC-12.
- [ ] **T2.12 Bilans** — chargement, couveuse, période, par race. F-08-6.
- [ ] **T2.13 Alertes** — génération à l'événement + job quotidien à 05:00 heure de l'élevage (péremption, J7, J21, J22, J24, retournements, places libres, sans mâle, mortalité), `dedupe_key`, auto-fermeture, verrou consultatif, `job_runs`. F-19-1/2, doc 07, C-A-14.
- [ ] **T2.14 Contrôle d'intégrité nocturne** — recalcul des compteurs (stock, occupation, effectifs) depuis les mouvements, alerte admin en cas d'écart. REL-7.
- [ ] **T2.15 `/today` et activité** — endpoint composé (≤ 400 ms p95, PERF-6), écran Aujourd'hui, fil d'activité (`/activity`, écran Activité). F-17-1, F-01-9, UC-14, UC-27.
- [ ] **T2.16 Web : couvoir** — couveuses, jauge, charger, chargement (frise J0–J24), retournements, mirage, éclosions, sortie, clôture ; E04–E09.
- [ ] **T2.17 Web : lots** — liste, fiche, décès rapide, poussinières ; situation initiale (couveuses et chargements en cours, lots existants).
- [ ] **T2.V Vérification de fin de lot S2** — R-I, R-E, R-L couverts ; E04–E09, E19 verts ; k6 `/today` sur jeu volumineux ; un chargement réel suivi J0 → J24 en parallèle du cahier, chiffres identiques ; UAT S2.

---

## S3 — Clients, prix, commandes, ventes de sujets et d'œufs

- [ ] **T3.1 Domain : ventes** — tranche d'âge, prix applicable par race (repli « toutes races »), disponibilités certain/prévu (sujets et œufs, réserve couveuse), poussins attendus, réaffectation à l'éclosion réelle, soldes. R-V-1→12, doc 06 §2–3.
- [ ] **T3.2 Clients** — fiche, canal d'arrivée, création express (nom + téléphone), client de passage, recherche par numéro, solde, enregistré par, export et anonymisation sur demande (PRIV-1, PRIV-3). F-11-1.
- [ ] **T3.3 Tranches et grille de prix** — datées, par race × produit × tranche × sexe ; œufs à l'unité et au plateau ; montants en devise de l'élevage. F-11-2.
- [ ] **T3.4 Disponibilités** — endpoint par date/race/tranche et calendrier ; prévisions marquées `forecast`. F-12-1, UC-15.
- [ ] **T3.5 Commandes et réservations** — statuts, lignes, réservation lot/chargement/collecte/ponte prévue, liste d'attente, annulation motivée, « prise par ». F-12-2→4, R-V-5/7, UC-16.
- [ ] **T3.6 Livraisons** — partielles, sortie du lot ou des collectes (transaction sales + flock/eggs, écriture conditionnelle), « livré par », avertissement délai d'attente sanitaire (dès S4). F-13-1, R-V-6, R-V-12, UC-17.
- [ ] **T3.7 Paiements et soldes** — acomptes, moyens issus du référentiel du pays, référence de transaction, créances, avances, annulation motivée, « encaissé par ». F-13-2/3, R-V-9/10.
- [ ] **T3.8 Vente rapide et texte WhatsApp** — sujets ou œufs, en un écran ; message prérempli (disponibilités, récapitulatif de commande) via lien `wa.me` sans API payante. F-13-4/5, UC-18.
- [ ] **T3.9 Vente d'œufs** — à couver / consommation, proposition FIFO, refus des non fécondés et des œufs trop vieux pour couver. F-13-6, R-P-10/11, R-V-11/12, UC-18b.
- [ ] **T3.10 Tri par sexe et promotion** — sous-lots, fiches reproductrices, pères probables. F-10-4/5, R-L-5/6, R-C-2/3, UC-19.
- [ ] **T3.11 Calendrier des éclosions prévues** — F-18-1.
- [ ] **T3.12 Reçu** — reçu de vente/paiement PDF ou image partageable (nom de l'élevage, montants en devise, mentions légales paramétrables), échappement des champs saisis. SEC-21.
- [ ] **T3.13 Web : ventes** — disponibilités, commande, fiche commande, client, vente rapide, grille de prix ; E10–E12, E14, E17, E18, E20.
- [ ] **T3.V Vérification de fin de lot S3 (= MVP complet)** — R-V couverts, E01–E25 verts, ZAP + k6 « journée type » + Lighthouse, matrice CASL/isolement sur toutes les routes, revue de sécurité complète (checklist de revue, partie sécurité, sur tout le code), UAT S3 avec 3 vraies commandes.

---

## L — Mise en service du MVP (go-live)

- [ ] **L.1 Serveur de production** — durcissement (SEC-19, SEC-20) : utilisateur non root, SSH par clé, ufw, fail2ban, mises à jour automatiques de sécurité, NTP, Docker + Coolify.
- [ ] **L.2 Domaine, TLS, e-mail** — DNS (A/AAAA, CAA), TLS Caddy, HSTS, SPF/DKIM/DMARC, mail-tester ≥ 9/10. SEC-1, REL-13.
- [ ] **L.3 Secrets** — génération, stockage dans le gestionnaire de mots de passe, injection par variables Coolify, aucun secret dans le dépôt ; procédure de rotation écrite. SEC-13.
- [ ] **L.4 Sauvegardes de production** — dump/WAL, fichiers, chiffrement, hors site, rétention ; **restauration complète testée sur serveur vierge** avec procès-verbal. REL-2, REL-3.
- [ ] **L.5 Supervision** — Uptime Kuma (ou équivalent), alertes disponibilité/certificat/disque/sauvegarde/jobs/5xx vers l'admin technique (e-mail ou Telegram) ; alerte de test reçue. REL-1, REL-12.
- [ ] **L.6 Runbook** — `docs/exploitation/RUNBOOK.md` : déployer, revenir en arrière, restaurer, faire pivoter un secret, réinitialiser le mot de passe d'un membre, mettre en maintenance, lire les logs.
- [ ] **L.7 Textes légaux** — CGU et confidentialité publiées et versionnées ; démarche CDP faite ou écartée par écrit. PRIV-2, PRIV-4.
- [ ] **L.8 Tests sur appareils réels** — Android entrée de gamme, iPhone, plein soleil, 3G, installation PWA, notifications (si S5 livré). MOB-1→6.
- [ ] **L.9 Données réelles** — élevage créé (Sénégal, FCFA, Africa/Dakar vérifiés), situation initiale complète, prix, protocoles, données d'exemple supprimées.
- [ ] **L.10 Formation et aide** — 30 min avec les associés, aide-mémoire d'une page (ponte, chargement, mirage, sortie, vente, dépense), canal de remontée des problèmes.
- [ ] **L.11 Double saisie** — un cycle complet (≥ 24 jours) cahier + app, comparaison hebdomadaire ; arrêt du cahier sur décision des associés.
- [ ] **L.12 Livraison v1.0.0** — [checklist de livraison](../qualite/CHECKLISTS.md#3-livraison-en-production) complète, tag `v1.0.0`, note de version.

---

## S4 — Argent, stocks, santé

- [ ] **T4.1 Fichiers** — téléversement (redimensionné côté client PERF-9, signature, ré-encodage, EXIF supprimé, 5 Mo max), URL signées, quotas par élevage. SEC-12, C-S-5.
- [ ] **T4.2 Dépenses** — saisie, catégories, affectation (race, lot, couveuse, général), payé par, justificatif. F-14-1, UC-20.
- [ ] **T4.3 Dépenses mensuelles** — modèles, job mensuel idempotent (une par mois), confirmation. F-14-2, R-D-2, UC-21 ; E13.
- [ ] **T4.4 Synthèse des dépenses** — par mois/catégorie/race. F-14-4.
- [ ] **T4.5 Rapport par membre** — commandes prises, livraisons, encaissements, dépenses payées, argent détenu. F-01-10, UC-27.
- [ ] **T4.6 Stocks** — articles, mouvements, achat = dépense + entrée, consommation affectée, jours restants, alertes de seuil, écritures conditionnelles. F-15-1→3, R-D-3→5.
- [ ] **T4.7 Santé : épisodes** — cibles, symptômes, suspicion/confirmation, bandeau signes graves (appeler un vétérinaire). F-16-1/5, R-S-5, UC-22.
- [ ] **T4.8 Traitements** — dose **saisie** + origine du conseil obligatoire (aucun calcul de dose), sortie de stock, suivi, délai d'attente. F-16-2, R-S-2/3.
- [ ] **T4.9 Vaccinations** — protocoles par âge et par race, planification par lot, réalisation, rappels. F-16-3.
- [ ] **T4.10 Bibliothèque** — produits, remèdes traditionnels (avec source), historique d'utilisation, avertissement délai d'attente à la vente. F-16-4/7, R-S-4/6.
- [ ] **T4.11 Web : Argent, Stocks, Santé** — écrans, saisies rapides, e2e.
- [ ] **T4.V Vérification de fin de lot S4** — R-D, R-S couverts ; E13 ; tests de fichiers (SEC-12) ; UAT S4 (un mois de dépenses réelles) ; livraison v1.1.

---

## S5 — Pilotage, planification, hors ligne, notifications

- [ ] **T5.1 Indicateurs** — production et finances, filtres (période, race, membre), coût de revient (`null` sans affectation), dénominateurs visibles. F-17-2/3, R-T-8.
- [ ] **T5.2 Rapports** — CSV (UTF-8 BOM, `;`, injection de formules neutralisée) et PDF (bilan d'incubation, fiche de lot, ventes, dépenses, bilan mensuel), throttlés. F-17-5, UC-25, SEC-21.
- [ ] **T5.3 Recherche globale** — clients, commandes, lots, animaux, collectes (index trigram). F-17-4.
- [ ] **T5.4 Planification** — capacité couveuses vs ponte (exemple chiffré du doc 06), renouvellement selon les préférences, projections et scénarios, budget aliment ; diagnostic hebdomadaire. F-18-2→5, doc 06, UC-23.
- [ ] **T5.5 Consanguinité** — contrôle à l'affectation, pédigrée, décision tracée. F-03-6, F-04-4, R-C-7/8 ; E15.
- [ ] **T5.6 Pesées et courbes** — F-10-6.
- [ ] **T5.7 Hors ligne** — `/sync/batch` (ordonné, idempotent, rejets isolés), file Dexie active pour les opérations autorisées, écran Synchronisation, résolution de conflits, contrôle d'horloge client (REL-14). F-20-2/3, UC-24 ; E21.
- [ ] **T5.8 Notifications push** — VAPID, abonnements par appareil, résumé quotidien, critiques immédiates, contenu sans donnée personnelle (C-S-6). F-19-3.
- [ ] **T5.9 Export complet et restauration** — export de toutes les données de l'élevage (admin), restauration testée. F-21-5.
- [ ] **T5.10 Performance et charge** — jeu volumineux (2 ans), k6 « journée type » et « pic de synchronisation », `pg_stat_statements`, index manquants corrigés. PERF-5→7.
- [ ] **T5.V Vérification de fin de lot S5** — E15, E21 ; k6 ; ZAP ; matinée hors réseau avec les associés ; recommandations de planification jugées crédibles ; livraison v1.2.

---

## X — Transverse (en continu, chaque lot)

- [ ] **X.1 Revue de sécurité par lot** — checklist de revue (partie sécurité) sur le code du lot ; `npm audit` sans haute/critique ; ZAP baseline. SEC-14→16.
- [ ] **X.2 Accessibilité par lot** — axe sans violation sérieuse ; test TalkBack rapide sur 2 écrans du lot. A11Y-1→3.
- [ ] **X.3 Performance par lot** — budgets, Lighthouse, requêtes nouvelles indexées. PERF-1→3, PERF-7.
- [ ] **X.4 Documentation par lot** — glossaire, API (OpenAPI), règles, ADR, ECRANS, CHANGELOG à jour.
- [ ] **X.5 Localisation par lot** — aucune chaîne ni valeur pays en dur (gardes T0.3) ; écran du lot vérifié avec un élevage `FR` (E24).
- [ ] **X.6 Migrations par lot** — rétrocompatibles, rejouées sur copie anonymisée de la production avant livraison. REL-9.

---

## R — Exploitation continue (après le go-live)

- [ ] **R.1 Quotidien automatique** — sauvegarde vérifiée, jobs (alertes, intégrité), supervision.
- [ ] **R.2 Hebdomadaire** — lecture des erreurs front/API et des alertes de supervision, espace disque.
- [ ] **R.3 Mensuel** — test de restauration (procès-verbal), mises à jour de dépendances (Renovate), mises à jour serveur, revue des membres actifs.
- [ ] **R.4 Trimestriel** — rotation des secrets, versions LTS (Node, Angular, Nest, PostgreSQL), revue des performances, revue des retours des associés.
- [ ] **R.5 Incidents** — procédure de la [checklist incident](../qualite/CHECKLISTS.md#5-incident), post-mortem écrit.
- [ ] **R.6 Ouverture à un autre pays (si demandé)** — profil pays vérifié (devise, fuseau, paiements, unités), textes légaux du pays, traduction éventuelle (`en`, `wo`…), E24 adapté ; aucun changement de code attendu (ADR 0012).

---

## A — Abonnements et ouverture à tous

- [x] **A.1** Nom « Ngunu gui » et nouveau logo ; les noms techniques gardent `guettgui`. Q28
- [x] **A.2** Abonnement par élevage : essai, places, renouvellement, délai, consultation seulement. F-22-2, R-AB-1 à R-AB-6, ADR 0014
- [x] **A.3** Tableau de bord Angular de la plateforme, lancé en local. F-22-3 à F-22-5, R-AB-7, R-AB-8
- [x] **A.4** Page « Abonnement », rappels et file hors ligne. F-22-1, F-22-2, UC-28
- [ ] **A.5** Textes légaux : conditions, confidentialité, déclaration à la CDP.
- [ ] **A.6** Vidéos de présentation avec le nouveau nom.
- [ ] **T-A.V** Vérification du lot : tarifs fixés, un renouvellement réel fait depuis le tableau de bord, sauvegarde restaurée.

---

## B — Site d'annonces

- [x] **B.1** Première version : boutique en ligne avec comptes, paniers et commandes. ADR 0015, remplacée par B.2 à B.4.
- [x] **B.2** Annonces sans compte : modèle, prix, durées, code WhatsApp, paiements à confirmer, messages. F-23-2 à F-23-6, R-PA-1 à R-PA-10, ADR 0016
- [x] **B.3** Site public, publier et « Mes annonces » (`apps/market`). F-23-1 à F-23-3, UC-29, UC-30
- [x] **B.4** Administration du site. F-23-4, F-23-5
- [x] **B.5** Déploiement dans l'image web : domaine à elle (`MARKET_HOST`) ou chemin `/marche/`.
- [x] **B.9** Matériel avicole, tableau de bord complet, vendeurs, historique des paiements, ordre des catégories. F-23-7, R-PA-11
- [x] **B.10** Lancement gratuit : interrupteur « Annonces payantes », éteint par défaut. R-PA-12
- [x] **B.11** Site d'annonces en arabe : textes, sens de lecture, catégories, erreurs, messages WhatsApp. F-23-8, R-PA-13
- [ ] **B.12** Textes arabes relus par une personne qui lit l'arabe.
- [x] **B.13** Photos des annonces dans MinIO, reprise des anciennes photos. F-23-2, R-PA-14
- [x] **B.15** Publication refusée ou coupée : la raison s'affiche à l'écran du téléphone, la saisie reste. UC-29
- [x] **B.16** Bouton WhatsApp sur chaque annonce de la liste. UC-30, R-PA-6
- [x] **B.17** Prénom et nom de l'annonceur, demandés à la publication et montrés sur l'annonce. F-23-2, R-PA-15, UC-29
- [x] **B.18** Photos reçues réécrites (réduites, sans données cachées) et analysées par un antivirus. F-23-2, R-PA-16, SEC-12
- [ ] **B.19** Antivirus ClamAV démarré sur le serveur et `CLAMAV_HOST` posé dans l'API.
- [x] **B.20** Contrôle de sécurité et de performance : limite de débit par visiteur réel, journaux sans jeton, session volée fermée, purge des lignes techniques, scripts en ligne interdits, index, petites photos dans les listes. SEC-5, SEC-6, SEC-10, SEC-11, R-PA-16
- [ ] **B.14** Clés MinIO posées sur le serveur et première photo vue dans le seau.
- [ ] **B.6** Clé Relayio posée sur le serveur et premier code reçu sur un vrai téléphone.
- [ ] **B.7** Conditions et vie privée relues par un juriste.
- [ ] **B.8** Paiement automatique (Wave, Orange Money) qui confirme sans l'administration.
- [ ] **T-B.V** Vérification du lot : numéro de paiement réglé, une vraie annonce payée et confirmée, site relu sur téléphone.

---

## S6 — Plus tard

- [ ] **T6.1** Détection d'anomalies (ponte, fécondité, mortalité). F-21-1
- [ ] **T6.2** Assistant symptômes (hypothèses, épisodes similaires, jamais de dose). F-21-2
- [ ] **T6.3** Météo et conseils (chaleur → ponte, ventilation). F-21-3
- [ ] **T6.4** Prévisions statistiques (remplacent les règles quand l'historique suffit). F-21-4, ADR 0008
- [ ] **T6.5** Relevés de couveuse (température, humidité) et incidents. F-08-7
- [x] **T6.7** Assistant vocal et écrit, français et wolof : actions avec confirmation, réponses, service vocal Python. F-21-6, ADR 0013
- [ ] **T6.8** Relecture des phrases wolof par un locuteur et mesure de l'écoute sur le terrain. F-21-6, ADR 0013
- [x] **T6.9** Application en arabe : écrans, sens de lecture, textes du serveur, assistant. F-21-6, F-21-7, R-T-13
- [ ] **T6.10** Textes arabes de l'application relus par une personne qui lit l'arabe.
- [ ] **T6.6** Langues supplémentaires (anglais, wolof) et multi-devise si un usage le justifie.
