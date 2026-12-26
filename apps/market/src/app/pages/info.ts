import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Page } from '../core/page';
import { Field, Problem } from '../ui/form';
import { ArtImage, Icon } from '../ui/icon';
import { Empty } from '../ui/parts';
import { SellBand } from './home';

const OnPush = ChangeDetectionStrategy.OnPush;

@Component({
  selector: 'gm-sell',
  imports: [RouterLink, ArtImage, Icon, SellBand],
  changeDetection: OnPush,
  template: `<div [style.background]="colors.sun" style="margin-top:-74px;padding:104px 0 0;overflow:hidden"><div class="wrap detail" style="align-items:end"><div class="stack" style="--gap:22px;padding-bottom:clamp(24px,5vw,70px)"><h1 style="font-size:clamp(50px,8vw,112px);line-height:.88">{{ t('sellPage.title') }}</h1><p style="font-size:19px;max-width:44ch">{{ t('sellPage.lead') }}</p><div class="row"><a class="btn" routerLink="/ouvrir">{{ t('sell.open') }}</a><a class="btn outline" routerLink="/connexion">{{ t('sellPage.login') }}</a></div></div>
      <div style="position:relative;height:clamp(320px,42vw,600px)"><gm-art name="farmer" look="position:absolute;left:26%;bottom:-20px;width:62%;height:100%" /><gm-art name="sheep" look="position:absolute;left:0;bottom:-6px;width:38%;height:38%" /><gm-art name="chick" look="position:absolute;right:0;bottom:-4px;width:20%;height:20%" /></div></div></div>
    <section class="wrap section"><div class="farms">@for (s of steps; track s.title) { <article class="card stack" [style.background]="s.color" style="min-height:230px;justify-content:space-between"><gm-icon [name]="s.icon" [size]="40" /><div><h3 style="font-size:28px">{{ s.title }}</h3><p style="margin-top:8px">{{ s.text }}</p></div></article> }</div></section><gm-sell-band />`,
})
export class SellPage extends Page {
  protected readonly steps = [
    { icon: 'photo', color: this.colors.mint, title: this.t('sellPage.t1'), text: this.t('sellPage.p1') },
    { icon: 'bell', color: this.colors.sky, title: this.t('sellPage.t2'), text: this.t('sellPage.p2') },
    { icon: 'truck', color: this.colors.coral, title: this.t('sellPage.t3'), text: this.t('sellPage.p3') },
  ] as const;
}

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
  protected readonly subjects = [this.t('help.s1'), this.t('help.s2'), this.t('help.s3'), this.t('help.s4')].map((s) => ({ value: s, label: s }));
  protected readonly questions = [
    [this.t('help.q1'), this.t('help.a1')],
    [this.t('help.q2'), this.t('help.a2', { list: this.market.config.paymentMethods.map((m) => m.label).join(', ') })],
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
      [this.t('terms.t2'), this.t('terms.p2')],
      [this.t('terms.t3'), this.t('terms.p3')],
    ] },
    privacy: { title: this.t('nav.privacy'), parts: [
      [this.t('privacy.t1'), this.t('privacy.p1')],
      [this.t('privacy.t2'), this.t('privacy.p2')],
      [this.t('privacy.t3'), this.t('privacy.p3')],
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
