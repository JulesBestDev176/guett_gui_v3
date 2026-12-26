import { inject } from '@angular/core';
import { type CanActivateFn, Router, type Routes } from '@angular/router';
import { Session } from './core/session';
import { HomePage } from './pages/home';
import { SiteLayout, SpaceLayout } from './ui/layout';

/** Attend la session, puis laisse passer ou envoie vers la page qui débloque. */
const requires = (redirect: (s: Session) => string | null): CanActivateFn => async (_route, state) => {
  const session = inject(Session);
  const router = inject(Router);
  await session.restore();
  if (!session.me()) return router.createUrlTree(['/connexion'], { queryParams: { suite: state.url } });
  const to = redirect(session);
  return to ? router.parseUrl(to) : true;
};
const signedIn = requires(() => null);
const seller = requires((s) => (!s.me()?.shop ? '/ouvrir' : s.me()?.farm?.canSell ? null : '/compte'));
const admin = requires((s) => (s.me()?.admin ? null : '/compte'));
const withoutShop: CanActivateFn = async () => {
  const session = inject(Session);
  const router = inject(Router);
  await session.restore();
  if (!session.me()) return router.createUrlTree(['/inscription'], { queryParams: { suite: '/ouvrir' } });
  return session.me()?.shop ? router.parseUrl('/vendeur') : true;
};
const visitor: CanActivateFn = async (route) => {
  const session = inject(Session);
  const router = inject(Router);
  await session.restore();
  const next = route.queryParamMap.get('suite');
  return session.me() ? router.parseUrl(next && /^\/(?!\/)/.test(next) ? next : session.home()) : true;
};

const catalog = () => import('./pages/catalog');
const checkout = () => import('./pages/checkout');
const info = () => import('./pages/info');
const auth = () => import('./pages/auth');
const buyer = () => import('./pages/buyer');
const sell = () => import('./pages/seller');
const sellOrders = () => import('./pages/seller-orders');
const sellListings = () => import('./pages/seller-listings');
const platform = () => import('./pages/admin');

export const routes: Routes = [
  { path: 'compte', component: SpaceLayout, canActivate: [signedIn], children: [
    { path: '', title: 'title.account', loadComponent: () => buyer().then((m) => m.BuyerHome) },
    { path: 'commandes', title: 'buyer.orders', loadComponent: () => buyer().then((m) => m.BuyerOrders) },
    { path: 'favoris', title: 'space.favorites', loadComponent: () => buyer().then((m) => m.BuyerFavorites) },
    { path: 'adresses', title: 'space.addresses', loadComponent: () => buyer().then((m) => m.BuyerAddresses) },
    { path: 'profil', title: 'space.profile', loadComponent: () => buyer().then((m) => m.BuyerProfile) },
  ] },
  { path: 'vendeur', component: SpaceLayout, canActivate: [seller], title: 'footer.seller', children: [
    { path: '', loadComponent: () => sell().then((m) => m.SellerHome) },
    { path: 'commandes', loadComponent: () => sellOrders().then((m) => m.SellerOrders) },
    { path: 'commandes/:id', loadComponent: () => sellOrders().then((m) => m.SellerOrderPage) },
    { path: 'annonces', loadComponent: () => sellListings().then((m) => m.SellerListings) },
    { path: 'annonces/nouvelle', loadComponent: () => sellListings().then((m) => m.ListingEditor) },
    { path: 'annonces/:id', loadComponent: () => sellListings().then((m) => m.ListingEditor) },
    { path: 'livraison', loadComponent: () => sell().then((m) => m.SellerDelivery) },
    { path: 'ventes', loadComponent: () => sell().then((m) => m.SellerSales) },
    { path: 'clients', loadComponent: () => sell().then((m) => m.SellerCustomers) },
    { path: 'avis', loadComponent: () => sell().then((m) => m.SellerReviews) },
    { path: 'boutique', loadComponent: () => sell().then((m) => m.SellerShopPage) },
  ] },
  { path: 'admin', component: SpaceLayout, canActivate: [admin], title: 'title.admin', children: [
    { path: '', loadComponent: () => platform().then((m) => m.AdminHome) },
    { path: 'eleveurs', loadComponent: () => platform().then((m) => m.AdminShops) },
    { path: 'acheteurs', loadComponent: () => platform().then((m) => m.AdminBuyers) },
    { path: 'annonces', loadComponent: () => platform().then((m) => m.AdminListings) },
    { path: 'commandes', loadComponent: () => platform().then((m) => m.AdminOrders) },
    { path: 'messages', loadComponent: () => platform().then((m) => m.AdminMessages) },
  ] },
  { path: '', component: SiteLayout, children: [
    { path: '', pathMatch: 'full', component: HomePage },
    { path: 'annonces', title: 'listings.title', loadComponent: () => catalog().then((m) => m.ListingsPage) },
    { path: 'annonces/:id', loadComponent: () => catalog().then((m) => m.ListingPageView) },
    { path: 'eleveurs', title: 'home.farmers', loadComponent: () => catalog().then((m) => m.ShopsPage) },
    { path: 'eleveurs/:slug', loadComponent: () => import('./pages/shop').then((m) => m.ShopPage) },
    { path: 'panier', title: 'cart.title', loadComponent: () => checkout().then((m) => m.CartPage) },
    { path: 'commander', title: 'cart.order', loadComponent: () => checkout().then((m) => m.CheckoutPage) },
    { path: 'merci', title: 'title.sent', loadComponent: () => checkout().then((m) => m.ThanksPage) },
    { path: 'suivi', title: 'nav.track', loadComponent: () => checkout().then((m) => m.TrackPage) },
    { path: 'commandes/:code', title: 'title.order', loadComponent: () => checkout().then((m) => m.OrderPage) },
    { path: 'vendre', title: 'nav.sell', loadComponent: () => info().then((m) => m.SellPage) },
    { path: 'aide', title: 'nav.help', loadComponent: () => info().then((m) => m.HelpPage) },
    { path: 'a-propos', title: 'nav.about', data: { text: 'about' }, loadComponent: () => info().then((m) => m.TextPage) },
    { path: 'conditions', title: 'nav.terms', data: { text: 'terms' }, loadComponent: () => info().then((m) => m.TextPage) },
    { path: 'vie-privee', title: 'nav.privacy', data: { text: 'privacy' }, loadComponent: () => info().then((m) => m.TextPage) },
    { path: 'connexion', title: 'nav.login', canActivate: [visitor], loadComponent: () => auth().then((m) => m.LoginPage) },
    { path: 'inscription', title: 'register.title', canActivate: [visitor], loadComponent: () => auth().then((m) => m.RegisterPage) },
    { path: 'mot-de-passe', title: 'password.title', loadComponent: () => auth().then((m) => m.PasswordPage) },
    { path: 'ouvrir', title: 'sell.open', canActivate: [withoutShop], loadComponent: () => auth().then((m) => m.OpenPage) },
    { path: '**', title: 'title.lost', loadComponent: () => info().then((m) => m.LostPage) },
  ] },
];
