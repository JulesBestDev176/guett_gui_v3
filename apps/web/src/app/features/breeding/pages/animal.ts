import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { Router } from '@angular/router';

/** Page obsolète — redirige vers /reproducteurs. */
@Component({
  selector: 'gg-animal',
  imports: [],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: ``,
})
export class AnimalPage implements OnInit {
  private readonly router = inject(Router);
  ngOnInit() { void this.router.navigateByUrl('/reproducteurs'); }
}
