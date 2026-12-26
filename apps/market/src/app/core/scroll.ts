import { Injectable, inject } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import Lenis from 'lenis';

/** Défilement fluide des pages publiques ; rien si la personne a demandé moins d'animations. */
@Injectable({ providedIn: 'root' })
export class Scroll {
  private lenis: Lenis | null = null;

  constructor() {
    // Une page plus courte ou plus longue change la hauteur à parcourir.
    // L'arrêt efface l'élan en cours, qui ramènerait sinon la nouvelle page à l'ancienne position.
    inject(Router).events.subscribe((e) => {
      if (!(e instanceof NavigationEnd)) return;
      this.lenis?.stop();
      setTimeout(() => { this.lenis?.resize(); this.lenis?.start(); });
    });
  }

  start() {
    if (this.lenis || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.lenis = new Lenis({ lerp: 0.1, autoRaf: true });
  }
  stop() {
    this.lenis?.destroy();
    this.lenis = null;
  }
  hold(on: boolean) {
    if (on) this.lenis?.stop();
    else this.lenis?.start();
  }
}
