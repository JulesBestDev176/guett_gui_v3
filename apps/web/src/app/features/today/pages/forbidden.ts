import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageHeader, StateView } from '../../../shared/ui';

@Component({
  selector: 'gg-forbidden',
  imports: [RouterLink, PageHeader, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Accès refusé" />
    <div class="page"><gg-state title="Vous n’avez pas accès à cette page" message="Demandez à l’administrateur de l’élevage de changer votre rôle." icon="lock"><a routerLink="/" class="btn btn-outline mt-2">Retour à l’accueil</a></gg-state></div>
  `,
})
export class ForbiddenPage {}

@Component({
  selector: 'gg-not-found',
  imports: [RouterLink, PageHeader, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Page introuvable" />
    <div class="page"><gg-state title="Cette page n’existe pas" message="Le lien est peut-être ancien." icon="search"><a routerLink="/" class="btn btn-outline mt-2">Retour à l’accueil</a></gg-state></div>
  `,
})
export class NotFoundPage {}
