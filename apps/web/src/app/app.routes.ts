import type { Route } from '@angular/router';
import { adminGuard, authGuard, guestGuard, writeGuard } from './core/auth/guards';

const form = { chrome: false };

export const appRoutes: Route[] = [
  { path: 'bienvenue', canActivate: [guestGuard], title: 'Bienvenue · Ngunu gui', loadComponent: () => import('./features/auth/pages/welcome').then((m) => m.WelcomePage) },
  { path: 'connexion', canActivate: [guestGuard], title: 'Connexion · Ngunu gui', loadComponent: () => import('./features/auth/pages/login').then((m) => m.LoginPage) },
  { path: 'inscription', canActivate: [guestGuard], title: 'Créer mon élevage · Ngunu gui', loadComponent: () => import('./features/auth/pages/register').then((m) => m.RegisterPage) },
  { path: 'mot-de-passe-oublie', title: 'Mot de passe oublié · Ngunu gui', loadComponent: () => import('./features/auth/pages/forgot').then((m) => m.ForgotPage) },
  { path: 'reinitialiser-mot-de-passe', title: 'Nouveau mot de passe · Ngunu gui', loadComponent: () => import('./features/auth/pages/reset-password').then((m) => m.ResetPasswordPage) },
  { path: 'invitation/:token', title: 'Invitation · Ngunu gui', loadComponent: () => import('./features/auth/pages/invitation').then((m) => m.InvitationPage) },
  {
    path: '',
    loadComponent: () => import('./layout/shell').then((m) => m.Shell),
    canActivate: [authGuard],
    children: [
      { path: '', title: 'Accueil · Ngunu gui', loadComponent: () => import('./features/today/pages/today').then((m) => m.TodayPage) },
      { path: 'alertes', title: 'Alertes', loadComponent: () => import('./features/today/pages/alerts').then((m) => m.AlertsPage) },
      { path: 'activite', title: 'Activité', loadComponent: () => import('./features/today/pages/activity').then((m) => m.ActivityPage) },
      { path: 'synchronisation', title: 'Envoi des saisies', loadComponent: () => import('./features/today/pages/sync').then((m) => m.SyncPage) },
      { path: 'plus', title: 'Menu', loadComponent: () => import('./features/today/pages/more').then((m) => m.MorePage) },
      { path: 'compte', title: 'Mon compte', loadComponent: () => import('./features/settings/pages/account').then((m) => m.AccountPage) },


      { path: 'assistant', title: 'Assistant', data: form, loadComponent: () => import('./features/assistant/pages/assistant').then((m) => m.AssistantPage) },

      { path: 'elevage', title: 'Élevage', loadComponent: () => import('./features/today/pages/production').then((m) => m.ProductionPage) },
      { path: 'oeufs', title: 'Œufs', loadComponent: () => import('./features/eggs/pages/eggs').then((m) => m.EggsPage) },
      { path: 'oeufs/ponte', title: 'Saisir la ponte', data: form, canActivate: [writeGuard], loadComponent: () => import('./features/eggs/pages/laying').then((m) => m.LayingPage) },
      { path: 'oeufs/sortie', title: 'Sortir des œufs', data: form, canActivate: [writeGuard], loadComponent: () => import('./features/eggs/pages/egg-exit').then((m) => m.EggExitPage) },
      { path: 'oeufs/lots/:id', title: 'Lot d’œufs', loadComponent: () => import('./features/eggs/pages/egg-lot').then((m) => m.EggLotPage) },

      { path: 'couveuses', title: 'Couveuses', loadComponent: () => import('./features/hatchery/pages/incubators').then((m) => m.IncubatorsPage) },
      { path: 'couveuses/:id', title: 'Couveuse', loadComponent: () => import('./features/hatchery/pages/incubator').then((m) => m.IncubatorPage) },
      { path: 'couveuses/:id/charger', title: 'Charger', data: form, canActivate: [writeGuard], loadComponent: () => import('./features/hatchery/pages/load').then((m) => m.LoadPage) },
      { path: 'chargements/:id', title: 'Chargement', loadComponent: () => import('./features/hatchery/pages/batch').then((m) => m.BatchPage) },
      { path: 'chargements/:id/mirage', title: 'Mirage', data: form, canActivate: [writeGuard], loadComponent: () => import('./features/hatchery/pages/candling').then((m) => m.CandlingPage) },
      { path: 'chargements/:id/retrait', title: 'Retirer des œufs', data: form, canActivate: [writeGuard], loadComponent: () => import('./features/hatchery/pages/removal').then((m) => m.RemovalPage) },
      { path: 'chargements/:id/eclosions', title: 'Éclosions', data: form, canActivate: [writeGuard], loadComponent: () => import('./features/hatchery/pages/hatch').then((m) => m.HatchPage) },
      { path: 'chargements/:id/cloture', title: 'Clôturer', data: form, canActivate: [writeGuard], loadComponent: () => import('./features/hatchery/pages/close').then((m) => m.ClosePage) },
      { path: 'chargements/:id/bilan', title: 'Bilan du chargement', loadComponent: () => import('./features/hatchery/pages/batch-report').then((m) => m.BatchReportPage) },
      { path: 'sorties/nouvelle', title: 'Sortir les poussins', data: form, canActivate: [writeGuard], loadComponent: () => import('./features/hatchery/pages/transfer').then((m) => m.TransferPage) },

      { path: 'lots', title: 'Lots', loadComponent: () => import('./features/flock/pages/lots').then((m) => m.LotsPage) },
      { path: 'lots/deces', title: 'Noter des décès', data: form, canActivate: [writeGuard], loadComponent: () => import('./features/flock/pages/death').then((m) => m.DeathPage) },
      { path: 'lots/:id', title: 'Lot', loadComponent: () => import('./features/flock/pages/lot').then((m) => m.LotPage) },

      { path: 'reproducteurs', title: 'Reproducteurs', loadComponent: () => import('./features/breeding/pages/breeders').then((m) => m.BreedersPage) },
      { path: 'reproducteurs/:id', title: 'Groupe de reproducteurs', loadComponent: () => import('./features/breeding/pages/pool').then((m) => m.PoolPage) },
      { path: 'groupes/:id', title: 'Groupe', loadComponent: () => import('./features/breeding/pages/group').then((m) => m.GroupPage) },
      { path: 'animaux/nouveau', title: 'Ajouter un animal', data: form, canActivate: [writeGuard], loadComponent: () => import('./features/breeding/pages/animal-new').then((m) => m.AnimalNewPage) },
      { path: 'animaux/:id', title: 'Animal', loadComponent: () => import('./features/breeding/pages/animal').then((m) => m.AnimalPage) },

      { path: 'ventes', title: 'Ventes', loadComponent: () => import('./features/sales/pages/sales').then((m) => m.SalesPage) },
      { path: 'ventes/disponibilites', title: 'Disponibilités', loadComponent: () => import('./features/sales/pages/availability').then((m) => m.AvailabilityPage) },
      { path: 'ventes/commandes/nouvelle', title: 'Nouvelle commande', data: form, canActivate: [writeGuard], loadComponent: () => import('./features/sales/pages/order-new').then((m) => m.OrderNewPage) },
      { path: 'ventes/commandes/:id', title: 'Commande', loadComponent: () => import('./features/sales/pages/order').then((m) => m.OrderPage) },
{ path: 'ventes/prix', title: 'Prix', loadComponent: () => import('./features/sales/pages/prices').then((m) => m.PricesPage) },
      { path: 'clients', title: 'Clients', loadComponent: () => import('./features/sales/pages/customers').then((m) => m.CustomersPage) },
      { path: 'clients/:id', title: 'Client', loadComponent: () => import('./features/sales/pages/customer').then((m) => m.CustomerPage) },

      { path: 'argent', title: 'Argent', loadComponent: () => import('./features/money/pages/money').then((m) => m.MoneyPage) },
      { path: 'argent/caisse', title: 'Caisse', loadComponent: () => import('./features/money/pages/cash').then((m) => m.CashPage) },
      { path: 'argent/depense', title: 'Noter une dépense', data: form, canActivate: [writeGuard], loadComponent: () => import('./features/money/pages/expense').then((m) => m.ExpensePage) },
      { path: 'stocks', title: 'Stocks', loadComponent: () => import('./features/money/pages/stocks').then((m) => m.StocksPage) },
      { path: 'stocks/:id', title: 'Article', loadComponent: () => import('./features/money/pages/stock-item').then((m) => m.StockItemPage) },

      { path: 'sante', title: 'Santé', loadComponent: () => import('./features/health/pages/health').then((m) => m.HealthPage) },
      { path: 'sante/episodes/nouveau', title: 'Signaler un problème', data: form, canActivate: [writeGuard], loadComponent: () => import('./features/health/pages/episode-new').then((m) => m.EpisodeNewPage) },
      { path: 'sante/episodes/:id', title: 'Problème de santé', loadComponent: () => import('./features/health/pages/episode').then((m) => m.EpisodePage) },

      { path: 'bilans', title: 'Bilans', loadComponent: () => import('./features/reports/pages/reports').then((m) => m.ReportsPage) },

      { path: 'parametres', title: 'Paramètres', loadComponent: () => import('./features/settings/pages/settings').then((m) => m.SettingsPage) },
      { path: 'parametres/elevage', title: 'Élevage', canActivate: [adminGuard], loadComponent: () => import('./features/settings/pages/farm').then((m) => m.FarmSettingsPage) },
      { path: 'parametres/membres', title: 'Associés', canActivate: [adminGuard], loadComponent: () => import('./features/settings/pages/members').then((m) => m.MembersPage) },
      { path: 'parametres/abonnement', title: 'Abonnement', loadComponent: () => import('./features/settings/pages/subscription').then((m) => m.SubscriptionPage) },
      { path: 'parametres/races', title: 'Races', loadComponent: () => import('./features/settings/pages/breeds').then((m) => m.BreedsPage) },
      { path: 'parametres/couveuses', title: 'Couveuses', loadComponent: () => import('./features/settings/pages/incubators').then((m) => m.IncubatorSettingsPage) },
      { path: 'parametres/batiments', title: 'Bâtiments', loadComponent: () => import('./features/settings/pages/housings').then((m) => m.HousingsPage) },

      { path: 'interdit', title: 'Accès refusé', loadComponent: () => import('./features/today/pages/forbidden').then((m) => m.ForbiddenPage) },
      { path: '**', title: 'Page introuvable', loadComponent: () => import('./features/today/pages/forbidden').then((m) => m.NotFoundPage) },
    ],
  },
];
