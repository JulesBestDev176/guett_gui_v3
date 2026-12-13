import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { Session } from './session';

// inject() n'est valable qu'avant le premier `await` : on récupère Router et Session d'abord.

export const authGuard: CanActivateFn = async (_r, state) => {
  const session = inject(Session);
  const router = inject(Router);
  if (await session.restore()) return true;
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
