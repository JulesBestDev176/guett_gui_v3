import { Injectable, signal } from '@angular/core';

export interface ArtBook {
  symbols: string;
  farmer: string;
  hen: string;
  truck: string;
  landscape: string;
}

/** Dessins animés du site, chargés une fois à part du code et posés dans la page pour que `<use href="#…">` les trouve. */
@Injectable({ providedIn: 'root' })
export class Art {
  readonly book = signal<ArtBook | null>(null);

  async load() {
    try {
      const r = await fetch('art.json');
      if (!r.ok) return;
      const book = (await r.json()) as ArtBook;
      const holder = document.createElement('div');
      // Fichier du site lui-même, jamais une donnée d'utilisateur.
      holder.innerHTML = book.symbols;
      document.body.prepend(...holder.childNodes);
      this.book.set(book);
    } catch {
      // Sans les dessins, les pages restent lisibles et utilisables.
    }
  }
}
