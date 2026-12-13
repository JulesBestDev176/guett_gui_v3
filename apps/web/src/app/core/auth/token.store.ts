import { Injectable, signal } from '@angular/core';

/** Jeton d'accès en mémoire seulement (SEC-3) ; le rafraîchissement passe par un cookie httpOnly côté API. */
@Injectable({ providedIn: 'root' })
export class TokenStore {
  readonly token = signal<string | null>(sessionStorage.getItem('gg.at'));
  set(t: string | null) {
    this.token.set(t);
    // Mode démo : on garde le jeton le temps de l'onglet pour survivre au rechargement.
    if (t) sessionStorage.setItem('gg.at', t);
    else sessionStorage.removeItem('gg.at');
  }
}
