import { ChangeDetectionStrategy, Component, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { AdInput, MyAd, MyAdResult, MyAdsPage, PhotoInput, UpdateAdInput } from '@guettgui/contracts';
import { Advertiser } from '../core/advertiser';
import { ApiError, photoUrl } from '../core/api';
import { Local } from '../core/local';
import { Load, Page } from '../core/page';
import { shrinkPhoto } from '../core/photos';
import { PhoneCode, PhoneGate } from '../ui/code';
import { Field, Problem } from '../ui/form';
import { ArtImage, Icon } from '../ui/icon';
import { Wait } from '../ui/parts';
import { Offers, PayGuide } from '../ui/pay';
import { AuditMeta } from '../ui/space';

const OnPush = ChangeDetectionStrategy.OnPush;

/** Photo choisie : elle part au serveur au moment de publier, une fois le numéro connu. */
interface Shot {
  key: string;
  url: string;
  raw?: PhotoInput;
  /** Identifiant reçu, valable pour ce seul numéro. */
  sent?: { id: string; phone: string };
}
type Words = Record<'firstName' | 'lastName' | 'title' | 'about' | 'price' | 'region' | 'city' | 'phone' | 'months', string>;
interface Draft {
  words: Partial<Words>;
  category: string;
  /** Rejoue le même envoi après une coupure, sans créer une deuxième annonce. */
  key: string;
}
const EMPTY = (): Draft => ({ words: {}, category: '', key: crypto.randomUUID() });

/** Écrire ou modifier une annonce. Le brouillon reste sur l'appareil : ouvrir WhatsApp pour lire le code peut fermer la page. */
@Component({
  selector: 'gm-editor',
  imports: [RouterLink, ArtImage, AuditMeta, Field, Icon, Offers, PayGuide, PhoneCode, PhoneGate, Problem, Wait],
  changeDetection: OnPush,
  template: `<div class="wrap stack" style="--gap:26px;padding-block:20px 90px">
    @if (done(); as d) { <div class="detail"><div class="stack" style="--gap:26px"><h1>{{ d.ad.state === 'ONLINE' ? t('done.online') : t('done.waiting') }}</h1>
        @if (d.ad.pending?.amountMinor) { <div class="card"><gm-pay-guide [item]="d.ad" [guide]="d.guide" /></div> }
        @if (advertiser.access()?.verified === false) { <p>{{ t('done.call') }}</p> }
        <div class="row">@if (d.ad.state === 'ONLINE') { <a class="btn" [routerLink]="['/annonces', d.ad.id]">{{ t('done.see') }}</a> }<a class="btn outline" routerLink="/mes-annonces">{{ t('nav.mine') }}</a><button type="button" class="btn soft" (click)="done.set(null)">{{ t('done.another') }}</button></div></div>
      <div class="showcase" [style.--c]="colors.lemon"><gm-art name="rooster" kind="photo" /></div></div> }
    @else if (checking()) { <h1>{{ t('code.title') }}</h1><div class="card stack" style="max-width:560px"><gm-phone-code (opened)="finish()" /><gm-problem [text]="problem()" /></div> }
    @else if (id() && !advertiser.access()?.verified) { <h1>{{ t('editor.edit') }}</h1><gm-phone-gate /> }
    @else { @if (id()) { <a class="link" style="align-self:flex-start" routerLink="/mes-annonces"><gm-icon name="back" />{{ t('nav.mine') }}</a> }<h1>{{ id() ? t('editor.edit') : t('publish.title') }}</h1><gm-wait [of]="load" />
      @if (load.data(); as d) { <form class="columns" (submit)="save($event)" (input)="keep($event)" (change)="keep($event)"><div class="stack" style="--gap:28px">
        <section class="stack" style="--gap:12px"><div class="row between"><h2 style="font-size:28px">{{ t('editor.photos') }}</h2><span class="muted">{{ shots().length ? t('editor.photoCount', { count: shots().length, max: market.config.photosMax }) : t('editor.noPhoto') }}</span></div><div class="drop">@for (p of shots(); track p.key) { <div><img [src]="p.url" [alt]="t('listing.photo', { n: $index + 1 })" />@if ($first) { <em>{{ t('editor.main') }}</em> } @else { <button type="button" class="btn mini light" style="position:absolute;inset-inline-start:6px;bottom:6px;min-height:34px;padding:0 10px;font-size:13px" (click)="first(p)">{{ t('editor.first') }}</button> }<button type="button" class="round" [attr.aria-label]="t('editor.removePhoto', { n: $index + 1 })" (click)="drop(p)"><gm-icon name="close" [size]="16" /></button></div> }
          @if (shots().length < market.config.photosMax) { <label><gm-icon name="photo" [size]="26" />{{ reading() ? t('editor.reading') : t('common.add') }}<input type="file" accept="image/*" multiple [disabled]="reading()" [attr.aria-label]="t('editor.addPhotos')" (change)="choose($event)" /></label> }</div></section>
        <fieldset><legend class="small strong" style="margin-bottom:10px">{{ t('editor.category') }}</legend><div class="row" style="--gap:8px">@for (c of market.config.categories; track c.code) { <button type="button" class="chip" [attr.aria-pressed]="c.code === category()" (click)="pick(c.code)">{{ c.label }}</button> }</div></fieldset>
        <gm-field name="title" [label]="t('editor.name')" [hint]="t('editor.nameHint')" [min]="3" [max]="80" [required]="true" [value]="d.title ?? ''" />
        <gm-field name="price" type="money" [label]="t('editor.price', { currency: market.config.currency.displaySymbol })" [required]="true" [value]="d.price ?? ''" />
        <div class="two"><gm-field name="region" [label]="t('common.region')" [options]="regions" [value]="d.region ?? regions[0]!.value" /><gm-field name="city" [label]="t('editor.city')" [required]="true" [value]="d.city ?? ''" /></div>
        <gm-field name="about" [label]="t('editor.about')" [hint]="t('editor.aboutHint')" [long]="true" [max]="1000" [value]="d.about ?? ''" />
        <div class="stack" style="--gap:8px"><div class="two"><gm-field name="firstName" autocomplete="given-name" [label]="t('field.firstName')" [min]="2" [max]="60" [required]="true" [value]="d.firstName ?? ''" /><gm-field name="lastName" autocomplete="family-name" [label]="t('field.lastName')" [min]="2" [max]="60" [required]="true" [value]="d.lastName ?? ''" /></div><small class="muted">{{ t('editor.nameShown') }}</small></div>
        @if (id()) { <gm-problem [text]="problem()" /><button class="btn" [disabled]="busy() || reading()">{{ t('common.save') }}</button>@if (saved(); as s) { <gm-audit-meta [meta]="s.meta" /> } }</div>
        @if (!id()) { <aside class="card stack sticky" style="--gap:22px"><gm-offers [legend]="t('editor.offer')" [value]="d.months ? +d.months : null" /><gm-field name="phone" type="tel" [label]="t('field.whatsapp')" [help]="t('editor.phoneHelp')" [required]="true" [value]="d.phone ?? ''" />
          <label class="row small" style="flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" name="terms" required style="width:22px;height:22px;flex:none" /><span>{{ t('editor.accept') }} <a routerLink="/conditions" target="_blank">{{ t('editor.terms') }}</a> {{ t('editor.and') }} <a routerLink="/vie-privee" target="_blank">{{ t('editor.privacy') }}</a>.</span></label>
          <gm-problem [text]="problem()" /><button class="btn" [disabled]="busy() || reading()">{{ busy() ? t('editor.reading') : t('nav.publish') }}</button></aside> }</form> } }</div>`,
})
export class EditorPage extends Page {
  /** Absent : nouvelle annonce. */
  readonly id = input<string>();
  protected readonly advertiser = inject(Advertiser);
  private readonly local = inject(Local);
  private draft: Draft = this.local.read('draft', EMPTY(), 'sessionStorage');
  protected readonly shots = signal<Shot[]>([]);
  protected readonly category = signal('');
  protected readonly reading = signal(false);
  protected readonly saved = signal<MyAd | null>(null);
  protected readonly done = signal<MyAdResult | null>(null);
  /** Attend le code du numéro ; survit à une fermeture de la page. */
  protected readonly checking = signal(false);
  protected readonly regions = this.market.regions;

  protected readonly load = new Load(async (): Promise<Partial<Words>> => {
    const id = this.id();
    if (!id) {
      this.saved.set(null);
      this.category.set(this.draft.category);
      this.shots.set(this.local.read<Shot[]>('shots', [], 'sessionStorage'));
      return this.draft.words;
    }
    const { ads } = await this.advertiser.send<MyAdsPage>('GET', '');
    const ad = ads.find((a) => a.id === id);
    if (!ad) throw new ApiError(404, { detail: this.t('editor.lost') } as ApiError['problem']);
    this.saved.set(ad);
    this.category.set(ad.categoryCode);
    this.shots.set(ad.photos.map((p) => ({ key: p, url: photoUrl(p), sent: { id: p, phone: this.advertiser.access()?.phone ?? '' } })));
    return { firstName: ad.firstName, lastName: ad.lastName, title: ad.title, about: ad.about, price: this.market.toMajor(ad.priceMinor), region: ad.region, city: ad.city };
  }, false);

  constructor() {
    super();
    effect(() => {
      const id = this.id();
      const open = !!this.advertiser.access()?.verified;
      untracked(() => {
        if (!id) this.checking.set(!!this.advertiser.asked() && !!this.draft.words.title);
        if (id ? open && this.saved()?.id !== id : !this.load.data() || this.saved()) void this.load.run();
      });
    });
    // « Changer de numéro » ramène au formulaire.
    effect(() => { if (!this.advertiser.asked()) this.checking.set(false); });
  }

  protected keep(e: Event) {
    if (this.id()) return;
    const f = Object.fromEntries([...new FormData(e.currentTarget as HTMLFormElement)].filter(([k, v]) => k !== 'terms' && typeof v === 'string'));
    this.draft = { ...this.draft, words: f as Partial<Words> };
    this.store();
  }
  private store() {
    this.local.write('draft', this.draft, 'sessionStorage');
  }
  protected pick(code: string) {
    this.category.set(code);
    if (this.id()) return;
    this.draft = { ...this.draft, category: code };
    this.store();
  }

  protected first(shot: Shot) {
    this.change((l) => [shot, ...l.filter((p) => p !== shot)]);
  }
  protected drop(shot: Shot) {
    this.change((l) => l.filter((p) => p !== shot));
  }
  private change(next: (l: Shot[]) => Shot[]) {
    this.shots.update(next);
    if (!this.id()) this.local.write('shots', this.shots(), 'sessionStorage');
  }
  protected async choose(e: Event) {
    const box = e.target as HTMLInputElement;
    const files = [...(box.files ?? [])].slice(0, this.market.config.photosMax - this.shots().length);
    this.reading.set(true);
    for (const file of files) {
      const raw = await shrinkPhoto(file);
      if (raw) this.change((l) => [...l, { key: crypto.randomUUID(), url: `data:${raw.mime};base64,${raw.data}`, raw }]);
      else this.toast.show(this.t('editor.badPhoto'));
    }
    box.value = '';
    this.reading.set(false);
  }

  /** Envoie les photos pas encore reçues pour ce numéro et rend leurs identifiants dans l'ordre. */
  private async sendPhotos(): Promise<string[]> {
    const phone = this.advertiser.access()?.phone ?? '';
    const ids: string[] = [];
    for (const shot of this.shots()) {
      let id = shot.sent?.phone === phone ? shot.sent.id : null;
      if (!id && shot.raw) {
        id = (await this.advertiser.send<{ id: string }>('POST', '/photos', shot.raw)).id;
        const sent = { id, phone };
        this.change((l) => l.map((p) => (p.key === shot.key ? { ...p, sent } : p)));
      }
      if (id) ids.push(id);
    }
    return ids;
  }

  protected save(e: Event) {
    const f = this.fields(e);
    if (!this.category()) {
      this.problem.set(this.t('editor.noCategory'));
      return;
    }
    if (Number.isNaN(this.market.toMinor(f['price'] ?? ''))) {
      this.problem.set(this.t('editor.badPrice'));
      return;
    }
    const saved = this.saved();
    if (saved) {
      void this.act(async () => {
        const body: UpdateAdInput = { ...this.content(f), photos: await this.sendPhotos() };
        await this.advertiser.send('PATCH', `/${saved.id}`, body, { 'If-Match': `"${saved.meta.version}"` });
        this.toast.show(this.t('common.saved'));
        await this.router.navigateByUrl('/mes-annonces');
      }, true);
      return;
    }
    delete f['terms'];
    this.draft = { ...this.draft, words: f as Partial<Words> };
    this.store();
    const phone = f['phone'] ?? '';
    void this.act(async () => {
      if (!this.advertiser.covers(phone)) await this.advertiser.ask(phone);
      if (this.advertiser.asked()) this.checking.set(true);
      else await this.publish();
    }, true).then((ok) => { if (ok) scrollTo({ top: 0 }); });
  }
  /** Le code est juste : l'annonce part aussitôt. */
  protected finish() {
    this.checking.set(false);
    void this.act(() => this.publish(), true);
  }

  private content(f: Partial<Words>) {
    return { firstName: f.firstName ?? '', lastName: f.lastName ?? '', title: f.title ?? '', about: f.about ?? '', categoryCode: this.category(), priceMinor: this.market.toMinor(f.price ?? ''), region: f.region ?? '', city: f.city ?? '' };
  }
  private async publish() {
    const { words, key } = this.draft;
    const offer = this.market.config.offers.find((o) => o.months === Number(words.months)) ?? this.market.config.offers[0];
    if (!offer) return;
    const body: AdInput = { ...this.content(words), photos: await this.sendPhotos(), months: offer.months, expectedAmountMinor: offer.amountMinor, acceptTerms: true };
    try {
      this.done.set(await this.advertiser.send<MyAdResult>('POST', '', body, { 'Idempotency-Key': key }));
    } catch (e) {
      // Le prix a pu changer pendant la saisie : la page montre le nouveau avant un autre essai.
      if (e instanceof ApiError && e.status === 409) await this.market.load();
      throw e;
    }
    // Le nom, le numéro et le lieu servent encore pour l'annonce suivante.
    this.draft = { ...EMPTY(), words: { firstName: words.firstName, lastName: words.lastName, phone: words.phone, region: words.region, city: words.city } };
    this.store();
    this.shots.set([]);
    this.category.set('');
    this.local.write('shots', [], 'sessionStorage');
    this.load.data.set(this.draft.words);
    scrollTo({ top: 0 });
  }
}
