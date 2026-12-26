import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Page } from '../core/page';
import { Field, Problem } from '../ui/form';
import { Icon } from '../ui/icon';
import { Empty } from '../ui/parts';

const OnPush = ChangeDetectionStrategy.OnPush;

@Component({
  selector: 'gm-help',
  imports: [Field, Icon, Problem],
  changeDetection: OnPush,
  template: `<div class="wrap stack" style="--gap:30px;padding-block:20px 90px"><h1>{{ t('help.title') }}</h1><div class="columns"><div>@for (q of questions; track q[0]) { <details [open]="$first"><summary>{{ q[0] }}<gm-icon name="next" /></summary><p>{{ q[1] }}</p></details> }</div>
    @if (sent()) { <div class="card" [style.background]="colors.mint" role="status"><h2 style="font-size:28px">{{ t('help.sent') }}</h2><p>{{ t('help.sentText') }}</p></div> }
    @else { <form class="card stack" (submit)="send($event)"><h2 style="font-size:28px">{{ t('help.write') }}</h2><gm-field name="name" [label]="t('field.yourName')" [required]="true" autocomplete="name" /><gm-field name="phone" type="tel" [label]="t('field.phone')" [required]="true" /><gm-field name="subject" [label]="t('help.subject')" [options]="subjects" [value]="subjects[0]!.value" /><gm-field name="body" [label]="t('help.message')" [long]="true" [max]="2000" [required]="true" /><gm-problem [text]="problem()" /><button class="btn" [disabled]="busy()">{{ t('common.send') }}</button></form> }</div></div>`,
})
export class HelpPage extends Page {
  protected readonly sent = signal(false);
  protected readonly subjects = [this.t('help.s1'), ...(this.market.free ? [] : [this.t('help.s2')]), this.t('help.s3'), this.t('help.s4')].map((s) => ({ value: s, label: s }));
  protected readonly questions = [
    [this.t('help.q1'), this.market.free ? this.t('help.a1free') : this.t('help.a1')],
    [this.t('help.q2'), this.market.free ? this.t('help.a2free') : this.t('help.a2')],
    [this.t('help.q3'), this.t('help.a3')],
    [this.t('help.q4'), this.t('help.a4')],
    [this.t('help.q5'), this.t('help.a5')],
  ] as const;

  protected send(e: Event) {
    const f = this.fields(e);
    void this.act(async () => { await this.api.post('/market/messages', f); this.sent.set(true); }, true);
  }
}

@Component({
  selector: 'gm-text',
  changeDetection: OnPush,
  template: `<div class="wrap stack" style="--gap:26px;max-width:860px;padding-block:20px 90px"><h1>{{ content.title }}</h1>@for (p of content.parts; track p[0]) { <section class="stack" style="--gap:8px"><h2 style="font-size:28px">{{ p[0] }}</h2><p style="font-size:17px">{{ p[1] }}</p></section> }</div>`,
})
export class TextPage extends Page {
  private readonly texts = {
    about: { title: this.t('nav.about'), parts: [
      [this.t('about.t1'), this.t('about.p1')],
      [this.t('about.t2'), this.t('about.p2')],
      [this.t('about.t3'), this.t('about.p3')],
    ] },
    terms: { title: this.t('nav.terms'), parts: [
      [this.t('terms.t1'), this.t('terms.p1')],
      [this.t('terms.t2'), this.market.free ? this.t('terms.p2free') : this.t('terms.p2')],
      [this.t('terms.t3'), this.t('terms.p3')],
      [this.t('terms.t4'), this.t('terms.p4')],
    ] },
    privacy: { title: this.t('nav.privacy'), parts: [
      [this.t('privacy.t1'), this.t('privacy.p1')],
      [this.t('privacy.t2'), this.t('privacy.p2')],
      [this.t('privacy.t3'), this.t('privacy.p3')],
      [this.t('privacy.t4'), this.t('privacy.p4')],
    ] },
  };
  protected readonly content = this.texts[inject(ActivatedRoute).snapshot.data['text'] as 'about' | 'terms' | 'privacy'];
}

@Component({
  selector: 'gm-lost',
  imports: [RouterLink, Empty],
  changeDetection: OnPush,
  template: `<div class="wrap" style="padding-block:40px 90px"><gm-empty [main]="true" art="goat" [title]="t('lost.title')" [text]="t('lost.text')"><a class="btn" routerLink="/">{{ t('lost.home') }}</a></gm-empty></div>`,
})
export class LostPage extends Page {}
