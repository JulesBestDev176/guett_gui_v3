import type { Route } from '@angular/router';
import { adminGuard, authGuard, guestGuard, writeGuard } from './core/auth/guards';

const form = { chrome: false };

export const appRoutes: Route[] = [
  { path: 'bienvenue', canActivate: [guestGuard], title: 'pages.routes.welcome', loadComponent: () => import('./features/auth/pages/welcome').then((m) => m.WelcomePage) },
  { path: 'connexion', canActivate: [guestGuard], title: 'pages.routes.login', loadComponent: () => import('./features/auth/pages/login').then((m) => m.LoginPage) },
  { path: 'inscription', canActivate: [guestGuard], title: 'pages.routes.register', loadComponent: () => import('./features/auth/pages/register').then((m) => m.RegisterPage) },
  { path: 'mot-de-passe-oublie', title: 'pages.routes.forgot', loadComponent: () => import('./features/auth/pages/forgot').then((m) => m.ForgotPage) },
  { path: 'reinitialiser-mot-de-passe', title: 'pages.routes.newPassword', loadComponent: () => import('./features/auth/pages/reset-password').then((m) => m.ResetPasswordPage) },
  { path: 'invitation/:token', title: 'pages.routes.invitation', loadComponent: () => import('./features/auth/pages/invitation').then((m) => m.InvitationPage) },
  {
    path: '',
    loadComponent: () => import('./layout/shell').then((m) => m.Shell),
    canActivate: [authGuard],
    children: [
      { path: '', title: 'pages.routes.home', loadComponent: () => import('./features/today/pages/today').then((m) => m.TodayPage) },
      { path: 'alertes', title: 'pages.alerts.alerts', loadComponent: () => import('./features/today/pages/alerts').then((m) => m.AlertsPage) },
      { path: 'activite', title: 'pages.routes.activity', loadComponent: () => import('./features/today/pages/activity').then((m) => m.ActivityPage) },
      { path: 'synchronisation', title: 'common.sync', loadComponent: () => import('./features/today/pages/sync').then((m) => m.SyncPage) },
      { path: 'plus', title: 'pages.more.menu', loadComponent: () => import('./features/today/pages/more').then((m) => m.MorePage) },
      { path: 'compte', title: 'pages.account.title', loadComponent: () => import('./features/settings/pages/account').then((m) => m.AccountPage) },


      { path: 'assistant', title: 'common.title', data: form, loadComponent: () => import('./features/assistant/pages/assistant').then((m) => m.AssistantPage) },

      { path: 'elevage', title: 'common.farm', loadComponent: () => import('./features/today/pages/production').then((m) => m.ProductionPage) },
      { path: 'oeufs', title: 'common.eggs', loadComponent: () => import('./features/eggs/pages/eggs').then((m) => m.EggsPage) },
      { path: 'oeufs/ponte', title: 'pages.laying.title', data: form, canActivate: [writeGuard], loadComponent: () => import('./features/eggs/pages/laying').then((m) => m.LayingPage) },
      { path: 'oeufs/sortie', title: 'common.takeEggsOut', data: form, canActivate: [writeGuard], loadComponent: () => import('./features/eggs/pages/egg-exit').then((m) => m.EggExitPage) },
      { path: 'oeufs/lots/:id', title: 'pages.eggLot.title', loadComponent: () => import('./features/eggs/pages/egg-lot').then((m) => m.EggLotPage) },

      { path: 'couveuses', title: 'common.incubators', loadComponent: () => import('./features/hatchery/pages/incubators').then((m) => m.IncubatorsPage) },
      { path: 'couveuses/:id', title: 'pages.incubator.incubator', loadComponent: () => import('./features/hatchery/pages/incubator').then((m) => m.IncubatorPage) },
      { path: 'couveuses/:id/charger', title: 'common.load', data: form, canActivate: [writeGuard], loadComponent: () => import('./features/hatchery/pages/load').then((m) => m.LoadPage) },
      { path: 'chargements/:id', title: 'common.batch', loadComponent: () => import('./features/hatchery/pages/batch').then((m) => m.BatchPage) },
      { path: 'chargements/:id/mirage', title: 'common.candling', data: form, canActivate: [writeGuard], loadComponent: () => import('./features/hatchery/pages/candling').then((m) => m.CandlingPage) },
      { path: 'chargements/:id/retrait', title: 'pages.routes.removal', data: form, canActivate: [writeGuard], loadComponent: () => import('./features/hatchery/pages/removal').then((m) => m.RemovalPage) },
      { path: 'chargements/:id/eclosions', title: 'pages.routes.hatch', data: form, canActivate: [writeGuard], loadComponent: () => import('./features/hatchery/pages/hatch').then((m) => m.HatchPage) },
      { path: 'chargements/:id/cloture', title: 'common.close', data: form, canActivate: [writeGuard], loadComponent: () => import('./features/hatchery/pages/close').then((m) => m.ClosePage) },
      { path: 'chargements/:id/bilan', title: 'pages.routes.report', loadComponent: () => import('./features/hatchery/pages/batch-report').then((m) => m.BatchReportPage) },
      { path: 'sorties/nouvelle', title: 'pages.transfer.transferChicks', data: form, canActivate: [writeGuard], loadComponent: () => import('./features/hatchery/pages/transfer').then((m) => m.TransferPage) },

      { path: 'lots', title: 'pages.lots.lots', loadComponent: () => import('./features/flock/pages/lots').then((m) => m.LotsPage) },
      { path: 'lots/deces', title: 'pages.routes.deaths', data: form, canActivate: [writeGuard], loadComponent: () => import('./features/flock/pages/death').then((m) => m.DeathPage) },
      { path: 'lots/:id', title: 'common.lot', loadComponent: () => import('./features/flock/pages/lot').then((m) => m.LotPage) },

      { path: 'reproducteurs', title: 'common.breeders', loadComponent: () => import('./features/breeding/pages/breeders').then((m) => m.BreedersPage) },
      { path: 'reproducteurs/:id', title: 'pages.routes.pool', loadComponent: () => import('./features/breeding/pages/pool').then((m) => m.PoolPage) },
      { path: 'groupes/:id', title: 'pages.laying.group', loadComponent: () => import('./features/breeding/pages/group').then((m) => m.GroupPage) },
      { path: 'animaux/nouveau', title: 'pages.routes.newAnimal', data: form, canActivate: [writeGuard], loadComponent: () => import('./features/breeding/pages/animal-new').then((m) => m.AnimalNewPage) },
      { path: 'animaux/:id', title: 'pages.routes.animal', loadComponent: () => import('./features/breeding/pages/animal').then((m) => m.AnimalPage) },

      { path: 'ventes', title: 'common.sales', loadComponent: () => import('./features/sales/pages/sales').then((m) => m.SalesPage) },
      { path: 'ventes/disponibilites', title: 'pages.routes.availability', loadComponent: () => import('./features/sales/pages/availability').then((m) => m.AvailabilityPage) },
      { path: 'ventes/commandes/nouvelle', title: 'common.newOrder', data: form, canActivate: [writeGuard], loadComponent: () => import('./features/sales/pages/order-new').then((m) => m.OrderNewPage) },
      { path: 'ventes/commandes/:id', title: 'common.order', loadComponent: () => import('./features/sales/pages/order').then((m) => m.OrderPage) },
{ path: 'ventes/prix', title: 'common.prices', loadComponent: () => import('./features/sales/pages/prices').then((m) => m.PricesPage) },
      { path: 'clients', title: 'common.customers', loadComponent: () => import('./features/sales/pages/customers').then((m) => m.CustomersPage) },
      { path: 'clients/:id', title: 'common.customer', loadComponent: () => import('./features/sales/pages/customer').then((m) => m.CustomerPage) },

      { path: 'argent', title: 'common.money', loadComponent: () => import('./features/money/pages/money').then((m) => m.MoneyPage) },
      { path: 'argent/caisse', title: 'common.cash', loadComponent: () => import('./features/money/pages/cash').then((m) => m.CashPage) },
      { path: 'argent/depense', title: 'pages.expense.recordExpense', data: form, canActivate: [writeGuard], loadComponent: () => import('./features/money/pages/expense').then((m) => m.ExpensePage) },
      { path: 'stocks', title: 'common.stocks', loadComponent: () => import('./features/money/pages/stocks').then((m) => m.StocksPage) },
      { path: 'stocks/:id', title: 'common.item', loadComponent: () => import('./features/money/pages/stock-item').then((m) => m.StockItemPage) },

      { path: 'sante', title: 'common.health', loadComponent: () => import('./features/health/pages/health').then((m) => m.HealthPage) },
      { path: 'sante/episodes/nouveau', title: 'common.reportProblem', data: form, canActivate: [writeGuard], loadComponent: () => import('./features/health/pages/episode-new').then((m) => m.EpisodeNewPage) },
      { path: 'sante/episodes/:id', title: 'pages.routes.episode', loadComponent: () => import('./features/health/pages/episode').then((m) => m.EpisodePage) },

      { path: 'bilans', title: 'common.reports', loadComponent: () => import('./features/reports/pages/reports').then((m) => m.ReportsPage) },

      { path: 'parametres', title: 'pages.settings.settings', loadComponent: () => import('./features/settings/pages/settings').then((m) => m.SettingsPage) },
      { path: 'parametres/elevage', title: 'common.farm', canActivate: [adminGuard], loadComponent: () => import('./features/settings/pages/farm').then((m) => m.FarmSettingsPage) },
      { path: 'parametres/membres', title: 'common.members', canActivate: [adminGuard], loadComponent: () => import('./features/settings/pages/members').then((m) => m.MembersPage) },
      { path: 'parametres/abonnement', title: 'common.subscription', loadComponent: () => import('./features/settings/pages/subscription').then((m) => m.SubscriptionPage) },
      { path: 'parametres/races', title: 'common.breeds', loadComponent: () => import('./features/settings/pages/breeds').then((m) => m.BreedsPage) },
      { path: 'parametres/couveuses', title: 'common.incubators', loadComponent: () => import('./features/settings/pages/incubators').then((m) => m.IncubatorSettingsPage) },
      { path: 'parametres/batiments', title: 'common.housings', loadComponent: () => import('./features/settings/pages/housings').then((m) => m.HousingsPage) },

      { path: 'interdit', title: 'pages.forbidden.forbidden', loadComponent: () => import('./features/today/pages/forbidden').then((m) => m.ForbiddenPage) },
      { path: '**', title: 'pages.forbidden.notFound', loadComponent: () => import('./features/today/pages/forbidden').then((m) => m.NotFoundPage) },
    ],
  },
];
