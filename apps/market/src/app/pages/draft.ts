import { Injectable } from '@angular/core';
import type { ListingSuggestion } from '@guettgui/contracts';

/** Lot prêt à la vente choisi dans la liste, repris une seule fois par le formulaire d'annonce. */
@Injectable({ providedIn: 'root' })
export class Draft {
  value: ListingSuggestion | null = null;
  take() {
    const v = this.value;
    this.value = null;
    return v;
  }
}
