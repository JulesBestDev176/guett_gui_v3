import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { Session } from './session';
import { signedOut } from './token.store';

// inject() n'est valable qu'avant le premier `await` : on récupère Router et Session d'abord.

const WELCOMED_KEY = 'gg.welcomed';
/** L'accueil illustré ne se montre qu'une fois par téléphone. */
export const markWelcomed = () => localStorage.setItem(WELCOMED_KEY, '1');

export const authGuard: CanActivateFn = async (_r, state) => {
  const session = inject(Session);
  const router = inject(Router);
  if (await session.restore()) return true;
  if (state.url === '/' && !signedOut() && !localStorage.getItem(WELCOMED_KEY)) return router.createUrlTree(['/bienvenue']);
  return router.createUrlTree(['/connexion'], { queryParams: state.url !== '/' ? { retour: state.url } : {} });
};

export const guestGuard: CanActivateFn = async () => {
  const session = inject(Session);
  const router = inject(Router);
  return (await session.restore()) ? router.createUrlTree(['/']) : true;
};

export const writeGuard: CanActivateFn = async () => {
  const session = inject(Session);
  const router = inject(Router);
  await session.restore();
  return session.canWrite() ? true : router.createUrlTree(['/interdit']);
};

export const adminGuard: CanActivateFn = async () => {
  const session = inject(Session);
  const router = inject(Router);
  await session.restore();
  return session.isAdmin() ? true : router.createUrlTree(['/interdit']);
};

/** Assistant éteint sur le serveur : retour à l'accueil. */
export const assistantGuard: CanActivateFn = async () => {
  const session = inject(Session);
  const router = inject(Router);
  await session.restore();
  return session.hasAssistant() ? true : router.createUrlTree(['/']);
};
