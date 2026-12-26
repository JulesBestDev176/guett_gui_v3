import { inject } from '@angular/core';
import { type CanActivateFn, Router, type Routes } from '@angular/router';
import { Session } from './core/session';
import { HomePage } from './pages/home';
import { SiteLayout, SpaceLayout } from './ui/layout';

/** Attend la session, puis laisse passer l'administration ou envoie vers la connexion. */
const admin: CanActivateFn = async (_route, state) => {
  const session = inject(Session);
  const router = inject(Router);
  await session.restore();
  if (!session.me()) return router.createUrlTree(['/connexion'], { queryParams: { suite: state.url } });
  return session.me()?.admin ? true : router.parseUrl('/');
};
const visitor: CanActivateFn = async () => {
  const session = inject(Session);
  const router = inject(Router);
  await session.restore();
  return session.me()?.admin ? router.parseUrl('/admin') : true;
};

const catalog = () => import('./pages/catalog');
const publish = () => import('./pages/publish');
const info = () => import('./pages/info');
const auth = () => import('./pages/auth');
const platform = () => import('./pages/admin');

export const routes: Routes = [
  { path: 'admin', component: SpaceLayout, canActivate: [admin], title: 'title.admin', children: [
    { path: '', loadComponent: () => import('./pages/admin-home').then((m) => m.AdminHome) },
    { path: 'paiements', loadComponent: () => platform().then((m) => m.AdminPayments) },
    { path: 'paiements/historique', loadComponent: () => import('./pages/admin-history').then((m) => m.AdminHistory) },
    { path: 'vendeurs', loadComponent: () => import('./pages/admin-sellers').then((m) => m.AdminSellers) },
    { path: 'categories', loadComponent: () => import('./pages/admin-categories').then((m) => m.AdminCategories) },
    { path: 'annonces', loadComponent: () => platform().then((m) => m.AdminListings) },
    { path: 'signalements', loadComponent: () => platform().then((m) => m.AdminReports) },
    { path: 'messages', loadComponent: () => platform().then((m) => m.AdminMessages) },
    { path: 'reglages', loadComponent: () => platform().then((m) => m.AdminSettings) },
  ] },
  { path: '', component: SiteLayout, children: [
    { path: '', pathMatch: 'full', component: HomePage },
    { path: 'annonces', title: 'listings.title', loadComponent: () => catalog().then((m) => m.ListingsPage) },
    { path: 'annonces/:id', loadComponent: () => catalog().then((m) => m.ListingPageView) },
    { path: 'publier', title: 'publish.cta', loadComponent: () => publish().then((m) => m.EditorPage) },
    { path: 'mes-annonces', title: 'nav.mine', loadComponent: () => import('./pages/mine').then((m) => m.MinePage) },
    { path: 'mes-annonces/:id', title: 'editor.edit', loadComponent: () => publish().then((m) => m.EditorPage) },
    { path: 'aide', title: 'nav.help', loadComponent: () => info().then((m) => m.HelpPage) },
    { path: 'a-propos', title: 'nav.about', data: { text: 'about' }, loadComponent: () => info().then((m) => m.TextPage) },
    { path: 'conditions', title: 'nav.terms', data: { text: 'terms' }, loadComponent: () => info().then((m) => m.TextPage) },
    { path: 'vie-privee', title: 'nav.privacy', data: { text: 'privacy' }, loadComponent: () => info().then((m) => m.TextPage) },
    { path: 'connexion', title: 'nav.login', canActivate: [visitor], loadComponent: () => auth().then((m) => m.LoginPage) },
    { path: 'mot-de-passe', title: 'password.title', loadComponent: () => auth().then((m) => m.PasswordPage) },
    { path: '**', title: 'title.lost', loadComponent: () => info().then((m) => m.LostPage) },
  ] },
];
