import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { Router } from '@angular/router';

/** Page obsolète — redirige vers /reproducteurs. */
@Component({
  selector: 'gg-animal-new',
  imports: [],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: ``,
})
export class AnimalNewPage implements OnInit {
  private readonly router = inject(Router);
  ngOnInit() { void this.router.navigateByUrl('/reproducteurs'); }
}
