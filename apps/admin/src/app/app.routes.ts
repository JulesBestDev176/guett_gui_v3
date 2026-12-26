import { inject } from '@angular/core';
import { Router, type Routes } from '@angular/router';
import { Session } from './core/session';

const signedIn = async () => {
  const session = inject(Session);
  const router = inject(Router);
  return (await session.restore()) || router.createUrlTree(['/connexion']);
};

export const routes: Routes = [
  { path: 'connexion', title: 'Connexion · Ngunu gui', loadComponent: () => import('./pages/login').then((m) => m.LoginPage) },
  {
    path: '',
    canActivate: [signedIn],
    loadComponent: () => import('./ui/shell').then((m) => m.Shell),
    children: [
      { path: '', title: 'Vue d’ensemble · Ngunu gui', loadComponent: () => import('./pages/overview').then((m) => m.OverviewPage) },
      { path: 'elevages', title: 'Élevages · Ngunu gui', loadComponent: () => import('./pages/farms').then((m) => m.FarmsPage) },
      { path: 'elevages/:id', title: 'Élevage · Ngunu gui', loadComponent: () => import('./pages/farm').then((m) => m.FarmPage) },
      { path: 'tarifs', title: 'Tarifs et réglages · Ngunu gui', loadComponent: () => import('./pages/settings').then((m) => m.SettingsPage) },
    ],
  },
  { path: '**', redirectTo: '' },
];
