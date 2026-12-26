# Ngunu gui V3 — gestion d'élevage avicole multi-races

PWA mobile-first (Angular) + API NestJS pour gérer un élevage partagé entre associés, avec les races choisies par l'éleveur (Goliath, Rainbow…) : reproducteurs, ponte, couveuses, poussins, lots, santé, clients, ventes de sujets et d'œufs, dépenses et prévisions — avec, partout, qui a fait quoi.

> État : **documentation et plan prêts**, code pas encore généré. Commencer par [ROADMAP](docs/plan/ROADMAP.md) puis [TASKS](docs/plan/TASKS.md) (S0).

## Lire dans cet ordre

1. [Cahier des charges V3](docs/fonctionnel/00-cahier-des-charges.md) — le besoin
2. [Processus métier](docs/fonctionnel/01-processus-metier.md) — le cycle J0 → J24 → vente
3. [Règles métier](docs/fonctionnel/02-regles-metier.md) — invariants `R-…`
4. [Prévisions et planification](docs/fonctionnel/06-previsions-et-planification.md) — disponibilités, couveuses, renouvellement
5. [Architecture](docs/architecture/README.md) et [ADR](docs/adr/README.md) — choix techniques
6. [Écrans](docs/design/ECRANS.md) et [design system](docs/design/DESIGN-SYSTEM.md)
7. [Conventions de programmation](docs/conventions/CONVENTIONS.md) — règles `C-…` obligatoires
8. [Exigences non fonctionnelles](docs/qualite/EXIGENCES-NON-FONCTIONNELLES.md), [stratégie de tests](docs/qualite/STRATEGIE-DE-TESTS.md), [checklists](docs/qualite/CHECKLISTS.md)
9. [Plan complet des tâches](docs/plan/TASKS.md) et [feuille de route](docs/plan/ROADMAP.md)
10. [Questions ouvertes](docs/fonctionnel/QUESTIONS.md)

**Pays** : Sénégal (FCFA, Africa/Dakar, +221, Wave/Orange Money) par défaut ; tout est paramétrable par profil pays ([localisation](docs/architecture/09-localisation-multi-pays.md)).

## Stack

Nx · Angular (standalone, signals, zoneless, Tailwind v4, service worker) · NestJS (monolithe modulaire hexagonal) · PostgreSQL + Prisma · REST + OpenAPI (Zod partagé) · CASL · @nestjs/throttler · @nestjs/schedule · web-push · Docker Compose (Dokploy).

## Démarrage local

Prérequis : Node.js 22 LTS, npm 10 ou supérieur et Docker Desktop.

### Backend NestJS

Depuis la racine du dépôt, sous Windows PowerShell :

```powershell
docker compose -f infra/docker-compose.dev.yml up -d postgres mailpit

Set-Location apps/api
npx prisma migrate deploy
npx tsx prisma/seed.ts
Set-Location ../..

$env:NODE_ENV = "development"
$env:PORT = "3000"
$env:DATABASE_URL = "postgresql://guettgui:guettgui@localhost:5434/guettgui"
$env:JWT_SECRET = "change-me-change-me-change-me-change-me"
$env:ACCESS_TOKEN_TTL_SECONDS = "900"
$env:REFRESH_TOKEN_TTL_DAYS = "30"
$env:WEB_ORIGIN = "http://localhost:4200"
$env:PUBLIC_APP_URL = "http://localhost:4200"
$env:EXPOSE_OPENAPI = "true"
npx nx serve api
```

L’API répond sur `http://localhost:3000/api/v1`.

Vérification :

```powershell
Invoke-RestMethod -Uri "http://localhost:3000/api/v1/health"
```

### Frontend Angular

Pour utiliser les données simulées, sans l’API :

```powershell
$env:PORT = "4200"
npx nx serve web --configuration=development
```

Pour utiliser la vraie API NestJS locale :

```powershell
$env:PORT = "4200"
npx nx serve web --configuration=api
```

Le frontend répond sur `http://localhost:4200/`. Les requêtes `/api` sont transmises au backend sur `http://localhost:3000`.

L’interface de Mailpit est disponible sur `http://localhost:8025/`.

## Arborescence

```
docs/
  fonctionnel/   cahier des charges, processus, règles, fonctionnalités, use cases, indicateurs, prévisions, rôles, glossaire, questions
  architecture/  vue d'ensemble, données, API, sécurité, front PWA, hors ligne, alertes, qualité/déploiement, localisation
  adr/           décisions 0001–0012
  conventions/   règles de programmation C-…
  qualite/       exigences non fonctionnelles, stratégie de tests, checklists
  design/        design system, jetons, écrans
  plan/          roadmap, tâches
  reference/v2/  cahier des charges v1 et design system V2 (historique)
```
