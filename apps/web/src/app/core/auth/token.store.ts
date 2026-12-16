import { HttpContextToken } from '@angular/common/http';
import { Injectable, signal } from '@angular/core';
import { environment } from '../../../environments/environment';

const SIGNED_OUT_KEY = 'gg.signed-out';
export const signedOut = () => localStorage.getItem(SIGNED_OUT_KEY) === '1';

export const SKIP_AUTH_REFRESH = new HttpContextToken(() => false);

/** Jeton d'accès en mémoire seulement (SEC-3) ; le rafraîchissement passe par un cookie httpOnly côté API. */
@Injectable({ providedIn: 'root' })
export class TokenStore {
  readonly token = signal<string | null>(environment.mockApi ? sessionStorage.getItem('gg.at') : null);
  markSignedIn() { localStorage.removeItem(SIGNED_OUT_KEY); }
  markSignedOut() { localStorage.setItem(SIGNED_OUT_KEY, '1'); }

  set(t: string | null) {
    this.token.set(t);
    // Mode démo : on garde le jeton le temps de l'onglet pour survivre au rechargement.
    if (t && environment.mockApi) sessionStorage.setItem('gg.at', t);
    else sessionStorage.removeItem('gg.at');
  }
}
