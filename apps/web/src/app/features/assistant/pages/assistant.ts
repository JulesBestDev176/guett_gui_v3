import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { QueryClient } from '@tanstack/angular-query-experimental';
import type { Breed, BreederPool, CashSummary, EggCollection, TodaySummary } from '@guettgui/contracts';
import { ApiError } from '../../../core/api/api';
import { query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Outbox } from '../../../core/offline/outbox';
import { Icon, type IconName } from '../../../shared/ui';
import { Speech } from '../data-access/speech';
import { understand, type Named, type Topic } from '../data-access/understand';
import type { GlobeMode } from '../ui/globe';
import { Globe } from '../ui/globe-view';

/** Ce que l'assistant montre sous le globe : une phrase, ou un grand chiffre et sa légende. */
interface Reply {
  text?: string;
  value?: string;
  legend?: string;
  /** Ce qui est lu à voix haute. */
  spoken: string;
}

/** Une ponte comprise, à confirmer avant d'écrire quoi que ce soit. */
interface Draft {
  poolId: string;
  name: string;
  count: number;
  damaged: number;
  replaces: number | null;
}

/** Temps minimal de réflexion à l'écran, pour voir que la question a été prise. */
const THINK_MS = 500;

/** Assistant vocal : il écoute, répond avec les chiffres de l'élevage, note une ponte ou ouvre le bon formulaire. */
@Component({
  selector: 'gg-assistant',
  imports: [Globe, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { position: fixed; inset: 0; z-index: 40; overflow: hidden; color: #fff; background: radial-gradient(110% 58% at 50% 45%, #0b5c3a 0%, #07442b 48%, #042e1d 100%); }
    button:focus-visible, input:focus-visible { outline: 3px solid #cdefd8; outline-offset: 2px; }
    .round { display: flex; align-items: center; justify-content: center; width: 46px; height: 46px; border: 0; border-radius: 50%; background: rgb(255 255 255 / 0.12); color: #fff; }
    .round:hover { background: rgb(255 255 255 / 0.2); }
    .rise { animation: rise 400ms ease-out; }
    @keyframes rise { from { opacity: 0; transform: translateY(12px); } }
    .write { flex: 1; min-width: 0; height: 60px; padding: 0 22px; border: 1.5px solid #6fb592; border-radius: 30px; background: rgb(4 40 25 / 0.45); color: #fff; font: inherit; font-size: 16px; font-weight: 500; }
    .write::placeholder { color: #bfe8cf; opacity: 1; }
    .mic { position: relative; flex: none; display: flex; align-items: center; justify-content: center; width: 68px; height: 68px; border: 0; border-radius: 50%; background: #cdefd8; color: var(--color-deep); }
    .mic:hover, .mic.on { background: #fff; }
    .mic.on::before { content: ''; position: absolute; inset: 0; border-radius: 50%; border: 2px solid #cdefd8; animation: ping 1.5s ease-out infinite; }
    @keyframes ping { to { transform: scale(1.5); opacity: 0; } }
    @media (prefers-reduced-motion: reduce) { .rise, .mic.on::before { animation: none; } }
  `,
  template: `
    <div class="mx-auto flex h-full max-w-[560px] flex-col px-5 pb-[max(28px,env(safe-area-inset-bottom))] pt-[max(34px,env(safe-area-inset-top))]">
      <header class="relative z-10 flex items-center justify-between">
        <button type="button" class="round" aria-label="Fermer l’assistant" (click)="close()"><gg-icon name="close" [size]="21" [stroke]="2.1" /></button>
        <h1 class="sr-only">Assistant</h1>
        <button type="button" class="round" aria-label="Lire les réponses à voix haute" [attr.aria-pressed]="!speech.muted()" (click)="speech.setMuted(!speech.muted())"><gg-icon [name]="speech.muted() ? 'mute' : 'sound'" [size]="22" /></button>
      </header>
      <div class="flex min-h-0 flex-1 items-center justify-center"><gg-globe class="-mx-5 h-full max-h-[390px] max-w-[390px]" [mode]="mode()" [speaking]="speech.speaking()" /></div>
      <div class="flex min-h-[150px] shrink-0 flex-col items-center justify-start text-center" aria-live="polite">
        @if (mode() === 'listen') { <p class="text-balance text-[23px] font-bold leading-snug">{{ heard() }}</p> }
        @else if (draft(); as d) {
          <div class="rise w-full rounded-[24px] bg-white/12 p-4 text-left">
            <p class="text-[20px] font-bold">{{ d.count }} œuf{{ d.count > 1 ? 's' : '' }} · {{ d.name }}</p>
            <p class="mt-0.5 text-[14.5px] text-[#bfe8cf]">{{ d.replaces === null ? 'Ponte d’aujourd’hui' : 'Remplace les ' + d.replaces + ' déjà notés aujourd’hui' }}</p>
            <div class="mt-3 flex gap-2.5">
              <button type="button" class="min-h-12 flex-1 rounded-full border-0 bg-[#cdefd8] font-bold text-deep hover:bg-white" [disabled]="busy()" (click)="save()">Enregistrer</button>
              <button type="button" class="min-h-12 rounded-full border-0 bg-transparent px-5 font-bold text-[#cdefd8] hover:bg-white/10" [disabled]="busy()" (click)="drop()">Annuler</button>
            </div>
          </div>
        } @else if (reply(); as r) {
          <div class="rise">
            @if (r.value) { <p class="text-balance text-[36px] font-bold leading-tight tracking-[-0.03em] text-[#cdefd8]">{{ r.value }}</p> }
            @if (r.legend) { <p class="mt-1 text-[#bfe8cf]">{{ r.legend }}</p> }
            @if (r.text) { <p class="text-balance text-[21px] font-bold leading-snug">{{ r.text }}</p> }
          </div>
        }
      </div>
      <form class="relative z-10 mt-3 flex shrink-0 items-center gap-3" (submit)="$event.preventDefault(); send()">
        <input #box class="write" aria-label="Écrire à l’assistant" placeholder="Écrire" autocomplete="off" enterkeyhint="send" [value]="text()" (input)="text.set(box.value)" (focus)="stopListening()" />
        @if (mode() === 'listen') {
          <button type="button" class="mic on" aria-label="J’ai fini de parler" (click)="speech.finish()"><span class="size-[22px] rounded-md bg-deep"></span></button>
        } @else if (text().trim() || !speech.canListen) {
          <button type="submit" class="mic" aria-label="Envoyer" [disabled]="busy()"><gg-icon [name]="sendIcon" [size]="27" [stroke]="2.2" /></button>
        } @else {
          <button type="button" class="mic" aria-label="Parler à l’assistant" [disabled]="busy()" (click)="listen()"><gg-icon name="mic" [size]="30" [stroke]="2" /></button>
        }
      </form>
    </div>
  `,
})
export class AssistantPage {
  protected readonly speech = inject(Speech);
  private readonly fmt = inject(Format);
  private readonly outbox = inject(Outbox);
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly qc = inject(QueryClient);
  protected readonly sendIcon: IconName = 'send';

  private readonly from = computed(() => this.fmt.today());
  private readonly today = query<TodaySummary>(() => ['today', this.from()], () => '/today', () => ({ from: this.from() }));
  private readonly cash = query<CashSummary>(() => ['cash'], () => '/money/cash', () => ({ page: 1 }));
  private readonly pools = query<BreederPool[]>(() => ['breeder-pools'], () => '/breeder-pools');
  private readonly breeds = query<Breed[]>(() => ['breeds'], () => '/breeds');
  private readonly laid = query<EggCollection[]>(() => ['egg-collections', this.fmt.today()], () => '/egg-collections', () => ({ date: this.fmt.today() }));
  private readonly groups = computed<Named[]>(() => (this.pools.data() ?? []).map((p) => ({ id: p.id, name: this.breeds.data()?.find((b) => b.id === p.breedId)?.name ?? '' })).filter((g) => g.name));

  protected readonly mode = signal<GlobeMode>('rest');
  protected readonly heard = signal('');
  protected readonly text = signal('');
  protected readonly reply = signal<Reply | null>(null);
  protected readonly draft = signal<Draft | null>(null);
  protected readonly busy = computed(() => this.mode() === 'think' || this.mode() === 'act');
  private alive = true;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.alive = false;
      this.speech.cancel();
      this.speech.hush();
    });
  }

  protected close() {
    if (this.router.lastSuccessfulNavigation()?.previousNavigation) this.location.back();
    else void this.router.navigateByUrl('/');
  }

  protected listen() {
    this.heard.set('');
    this.mode.set('listen');
    this.speech.listen(this.fmt.locale(), (t) => this.heard.set(t), (t, error) => {
      if (t) return void this.handle(t);
      if (error === 'denied') return this.answer({ text: 'Le micro est bloqué. Écrivez, ou autorisez-le dans le navigateur.', spoken: '' });
      if (error === 'failed') return this.answer({ text: 'Je n’entends pas. Écrivez votre demande.', spoken: '' });
      this.mode.set(this.reply() || this.draft() ? 'answer' : 'rest');
    });
  }

  protected stopListening() {
    if (this.mode() !== 'listen') return;
    this.speech.cancel();
    this.mode.set('rest');
  }

  protected send() {
    const t = this.text().trim();
    if (!t || this.busy()) return;
    this.text.set('');
    void this.handle(t);
  }

  private async handle(said: string) {
    this.speech.hush();
    const intent = understand(said, this.groups());
    if (this.draft() && intent.kind === 'yes') return this.save();
    if (this.draft() && intent.kind === 'no') return this.drop();
    this.draft.set(null);
    this.reply.set(null);
    this.mode.set('think');
    await new Promise((r) => setTimeout(r, THINK_MS));
    if (!this.alive) return;
    switch (intent.kind) {
      case 'ask':
        return this.answer(await this.lookUp(intent.topic));
      case 'open':
        return this.open(intent.route);
      case 'laying': {
        if (!this.session.canWrite()) return this.answer({ text: 'Votre accès est en lecture seule.', spoken: 'Votre accès est en lecture seule.' });
        const { group, count } = intent;
        if (!group) return this.open(`/oeufs/ponte?oeufs=${count}`);
        await this.fresh(this.laid);
        const before = this.laid.data()?.find((c) => c.poolId === group.id);
        this.draft.set({ poolId: group.id, name: group.name, count, damaged: Math.min(before?.damaged ?? 0, count), replaces: before?.collected ?? null });
        this.mode.set('answer');
        return this.speech.say(`${count} œufs pour ${group.name}. J’enregistre ?`, this.fmt.locale());
      }
      default:
        return this.answer({ text: 'Je n’ai pas compris', legend: 'Essayez « Combien d’œufs en stock ? »', spoken: 'Je n’ai pas compris.' });
    }
  }

  private open(url: string) {
    void this.router.navigateByUrl(url, { replaceUrl: true });
  }

  private answer(reply: Reply) {
    if (!this.alive) return;
    this.reply.set(reply);
    this.mode.set('answer');
    if (reply.spoken) this.speech.say(reply.spoken, this.fmt.locale());
  }

  /** Chiffres à jour ; sans réseau, on garde les derniers connus. */
  private async fresh(q: { refetch(): Promise<unknown> }) {
    if (this.outbox.online()) await q.refetch();
  }

  private async lookUp(topic: Topic): Promise<Reply> {
    await this.fresh(topic === 'cash' ? this.cash : this.today);
    const missing: Reply = { text: 'Je n’ai pas ce chiffre pour le moment', spoken: 'Je n’ai pas ce chiffre pour le moment.' };
    if (topic === 'cash') {
      const balance = this.cash.data()?.balanceMinor;
      if (balance == null) return missing;
      return { value: this.fmt.money(balance), legend: 'dans la caisse', spoken: `${this.fmt.money(balance)} dans la caisse.` };
    }
    const today = this.today.data();
    if (!today) return missing;
    if (topic === 'tasks') {
      const first = today.tasks[0];
      if (!first) return { value: 'Tout est fait', spoken: 'Tout est fait pour aujourd’hui.' };
      const n = today.tasks.length;
      return { value: `${n} chose${n > 1 ? 's' : ''} à faire`, legend: first.label, spoken: `${n} chose${n > 1 ? 's' : ''} à faire. D’abord : ${first.label}.` };
    }
    const { eggsInStock, freePlaces, chicks, toCollectMinor } = today.kpis;
    const figure = {
      eggs: { value: this.fmt.number(eggsInStock), legend: eggsInStock > 1 ? 'œufs en stock' : 'œuf en stock' },
      places: { value: this.fmt.number(freePlaces), legend: freePlaces > 1 ? 'places libres en couveuse' : 'place libre en couveuse' },
      chicks: { value: this.fmt.number(chicks), legend: chicks > 1 ? 'poussins' : 'poussin' },
      toCollect: { value: this.fmt.money(toCollectMinor), legend: 'à encaisser' },
    }[topic];
    return { ...figure, spoken: `${figure.value} ${figure.legend}.` };
  }

  protected drop() {
    this.draft.set(null);
    this.answer({ text: 'Rien n’est enregistré', spoken: 'D’accord, je n’enregistre rien.' });
  }

  protected async save() {
    const d = this.draft();
    if (!d || this.busy()) return;
    this.mode.set('act');
    try {
      const r = await this.outbox.send('/egg-collections', { date: this.fmt.today(), poolId: d.poolId, collected: d.count, damaged: d.damaged }, `Ponte ${d.name} : ${d.count} œufs`);
      void this.qc.invalidateQueries();
      this.draft.set(null);
      this.answer({ value: `${d.count} œufs`, legend: r.queued ? `${d.name}, gardé sur le téléphone jusqu’au retour du réseau` : `enregistrés pour ${d.name}`, spoken: 'C’est noté.' });
    } catch (e) {
      this.draft.set(null);
      this.answer({ text: e instanceof ApiError ? e.message : 'L’enregistrement a échoué. Réessayez.', spoken: 'L’enregistrement a échoué.' });
    }
  }
}
