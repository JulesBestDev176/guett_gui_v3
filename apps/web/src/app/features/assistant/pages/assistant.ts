import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { QueryClient } from '@tanstack/angular-query-experimental';
import { Api, ApiError } from '../../../core/api/api';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Outbox } from '../../../core/offline/outbox';
import { Icon, type IconName } from '../../../shared/ui';
import { answer, type Answer } from '../data-access/answers';
import { Dialog, type Choice, type Ready, type Step } from '../data-access/dialog';
import { FarmReader } from '../data-access/farm-reader';
import type { SpokenLang } from '../data-access/phrases';
import { Speech } from '../data-access/speech';
import { understand } from '../data-access/understand';
import { NO, YES, numbers, plain } from '../data-access/words';
import type { GlobeMode } from '../ui/globe';
import { Globe } from '../ui/globe-view';
import { tr } from '../../../core/i18n/i18n';
import { LANGUAGE_NAMES } from '../../../core/i18n/language';

/** Ce que l'assistant montre sous le globe. */
type Shown =
  | ({ kind: 'answer' } & Answer)
  | { kind: 'ask'; question: string; choices: Choice[] }
  | { kind: 'confirm'; ready: Ready };

/** Temps minimal de réflexion à l'écran, pour voir que la demande a été prise. */
const THINK_MS = 450;
const STOP = /^(annule|annuler|stop|laisse|laisse tomber|bayyil|bayil|bayyi)\b/;

/** Assistant vocal en français, en wolof et en arabe : il répond avec les chiffres de l'élevage et fait les saisies, toujours après accord. */
@Component({
  selector: 'gg-assistant',
  imports: [Globe, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { position: fixed; inset: 0; z-index: 40; overflow: hidden; color: #fff; background: radial-gradient(110% 58% at 50% 45%, #0b5c3a 0%, #07442b 48%, #042e1d 100%); }
    button:focus-visible, input:focus-visible { outline: 3px solid #cdefd8; outline-offset: 2px; }
    .round { display: flex; align-items: center; justify-content: center; width: 46px; height: 46px; border: 0; border-radius: 50%; background: rgb(255 255 255 / 0.12); color: #fff; }
    .round:hover { background: rgb(255 255 255 / 0.2); }
    .langs { display: flex; gap: 2px; padding: 4px; border-radius: 999px; background: rgb(255 255 255 / 0.12); }
    .langs button { min-width: 62px; min-height: 40px; padding: 0 11px; border: 0; border-radius: 999px; background: transparent; color: #cdefd8; font-weight: 700; font-size: 15px; }
    .langs button[aria-pressed='true'] { background: #cdefd8; color: var(--color-deep); }
    .pick { display: inline-flex; align-items: center; min-height: 46px; padding: 0 18px; border: 0; border-radius: 999px; background: rgb(255 255 255 / 0.14); color: #fff; font-weight: 700; font-size: 15.5px; }
    .pick:hover { background: rgb(255 255 255 / 0.24); }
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
        <button type="button" class="round" [attr.aria-label]="tr('pages.assistant.close')" (click)="close()"><gg-icon name="close" [size]="21" [stroke]="2.1" /></button>
        <h1 class="sr-only">{{ tr('common.title') }}</h1>
        <div class="langs" role="group" [attr.aria-label]="tr('pages.assistant.language')">
          @for (l of langs; track l.value) { <button type="button" [attr.aria-pressed]="farm.lang() === l.value" (click)="setLang(l.value)">{{ l.label }}</button> }
        </div>
        <button type="button" class="round" [attr.aria-label]="tr('pages.assistant.readAloud')" [attr.aria-pressed]="!speech.muted()" (click)="speech.setMuted(!speech.muted())"><gg-icon [name]="speech.muted() ? 'mute' : 'sound'" [size]="22" /></button>
      </header>
      <div class="flex min-h-0 flex-1 items-center justify-center"><gg-globe class="-mx-5 h-full max-h-[390px] max-w-[390px]" [mode]="mode()" [speaking]="speech.speaking()" /></div>
      <div class="flex min-h-[150px] shrink-0 flex-col items-center justify-start text-center" aria-live="polite">
        @if (mode() === 'listen') { <p class="text-balance text-[23px] font-bold leading-snug">{{ heard() || farm.say('listenHint') }}</p> }
        @else if (mode() !== 'think' && shown(); as x) {
          <div class="rise w-full">
            @switch (x.kind) {
              @case ('confirm') {
                <div class="rounded-[24px] bg-white/12 p-4 text-start">
                  <p class="text-[20px] font-bold leading-snug">{{ x.ready.title }}</p>
                  @for (line of x.ready.lines; track $index) { <p class="mt-0.5 text-[14.5px] text-[#bfe8cf]">{{ line }}</p> }
                  <div class="mt-3 flex gap-2.5">
                    <button type="button" class="min-h-12 flex-1 rounded-full border-0 bg-[#cdefd8] font-bold text-deep hover:bg-white" [disabled]="busy()" (click)="save()">{{ farm.say('save') }}</button>
                    <button type="button" class="min-h-12 rounded-full border-0 bg-transparent px-5 font-bold text-[#cdefd8] hover:bg-white/10" [disabled]="busy()" (click)="drop()">{{ farm.say('cancel') }}</button>
                  </div>
                </div>
              }
              @case ('ask') {
                <p class="text-balance text-[23px] font-bold leading-snug">{{ x.question }}</p>
                @if (x.choices.length) {
                  <div class="mt-3 flex max-h-[168px] flex-wrap justify-center gap-2 overflow-y-auto pb-1">
                    @for (c of x.choices; track c.value) { <button type="button" class="pick" [disabled]="busy()" (click)="choose(c.value)">{{ c.label }}</button> }
                  </div>
                }
              }
              @case ('answer') {
                <p class="text-balance font-bold leading-tight tracking-[-0.03em] text-[#cdefd8]" [class]="x.value.length > 16 ? 'text-[24px]' : 'text-[36px]'">{{ x.value }}</p>
                @if (x.legend) { <p class="mt-1 text-[#bfe8cf]">{{ x.legend }}</p> }
                @for (line of x.lines ?? []; track $index) { <p class="mt-1 text-[15.5px] font-semibold first-of-type:mt-3">{{ line }}</p> }
              }
            }
          </div>
        }
      </div>
      <form class="relative z-10 mt-3 flex shrink-0 items-center gap-3" (submit)="$event.preventDefault(); send()">
        <input #box class="write" [attr.aria-label]="tr('pages.assistant.writeTo')" [placeholder]="farm.say('write')" autocomplete="off" enterkeyhint="send" [value]="text()" (input)="text.set(box.value)" (focus)="stopListening()" />
        @if (mode() === 'listen') {
          <button type="button" class="mic on" [attr.aria-label]="tr('pages.assistant.doneTalking')" (click)="speech.finish()"><span class="size-[22px] rounded-md bg-deep"></span></button>
        } @else if (text().trim() || !speech.canListen()) {
          <button type="submit" class="mic" [attr.aria-label]="tr('pages.assistant.send')" [disabled]="busy()"><gg-icon [name]="sendIcon" [size]="27" [stroke]="2.2" /></button>
        } @else {
          <button type="button" class="mic" [attr.aria-label]="tr('pages.assistant.talkTo')" [disabled]="busy()" (click)="listen()"><gg-icon name="mic" [size]="30" [stroke]="2" /></button>
        }
      </form>
    </div>
  `,
})
export class AssistantPage {
  protected readonly tr = tr;
  protected readonly speech = inject(Speech);
  protected readonly farm = inject(FarmReader);
  private readonly fmt = inject(Format);
  private readonly api = inject(Api);
  private readonly outbox = inject(Outbox);
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly qc = inject(QueryClient);
  protected readonly sendIcon: IconName = 'send';
  protected readonly langs: Array<{ value: SpokenLang; label: string }> = [{ value: 'fr', label: LANGUAGE_NAMES.fr }, { value: 'wo', label: 'Wolof' }, { value: 'ar', label: LANGUAGE_NAMES.ar }];

  protected readonly mode = signal<GlobeMode>('rest');
  protected readonly heard = signal('');
  protected readonly text = signal('');
  protected readonly shown = signal<Shown | null>(null);
  protected readonly busy = computed(() => this.mode() === 'think' || this.mode() === 'act');
  /** Saisie en cours : ses questions, puis sa confirmation. */
  private dialog: Dialog | null = null;
  /** La demande est venue de la voix : l'assistant réécoute après sa question. */
  private byVoice = false;
  private alive = true;

  constructor() {
    this.speech.lang.set(this.farm.lang());
    void this.speech.connect();
    this.farm.keep();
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

  protected setLang(lang: SpokenLang) {
    if (lang === this.farm.lang()) return;
    this.speech.cancel();
    this.speech.hush();
    this.farm.setLang(lang);
    this.speech.lang.set(lang);
    this.dialog = null;
    this.shown.set(null);
    this.mode.set('rest');
  }

  protected async listen() {
    this.heard.set('');
    this.byVoice = true;
    this.mode.set('listen');
    const { text, error } = await this.speech.listen(this.voice(), (t) => this.heard.set(t), () => this.mode.set('think'));
    if (!this.alive || (this.mode() !== 'listen' && this.mode() !== 'think')) return;
    if (text) return this.handle(text);
    this.byVoice = false;
    if (error) return this.tell({ value: this.farm.say(error === 'denied' ? 'micBlocked' : 'noVoice') });
    this.mode.set(this.shown() ? 'answer' : 'rest');
  }

  protected stopListening() {
    if (this.mode() !== 'listen') return;
    this.speech.cancel();
    this.mode.set(this.shown() ? 'answer' : 'rest');
  }

  protected send() {
    const t = this.text().trim();
    if (!t || this.busy()) return;
    this.text.set('');
    this.byVoice = false;
    void this.handle(t);
  }

  private async handle(said: string) {
    this.speech.hush();
    const s = plain(said);
    const current = this.shown();
    if (current?.kind === 'confirm') {
      if (YES.test(s)) return this.save();
      if (NO.test(s) && !numbers(s.split(' ')).length) return this.drop();
    }
    if (this.dialog && STOP.test(s)) return this.drop();
    this.mode.set('think');
    try {
      const [step] = await Promise.all([this.follow(said, current), new Promise((r) => setTimeout(r, THINK_MS))]);
      if (this.alive && step) this.show(step);
    } catch (e) {
      this.dialog = null;
      this.tell({ value: this.reason(e) });
    }
  }

  /** Suite de la saisie en cours, ou nouvelle demande. */
  private async follow(said: string, current: Shown | null): Promise<Step | null> {
    const intent = understand(said);
    if (this.dialog && current?.kind === 'confirm') {
      const changed = await this.dialog.amend(said);
      if (changed && (intent.kind !== 'do' || intent.action === this.dialog.action)) return changed;
    } else if (this.dialog && current?.kind === 'ask') {
      const step = await this.dialog.hear(said);
      // Une réponse qui ne répond pas est peut-être une autre demande.
      if (step.kind !== 'ask' || step.question !== current.question || step.choices.length !== current.choices.length || intent.kind === 'unknown') return step;
    }
    this.dialog = null;
    switch (intent.kind) {
      case 'do':
        if (!this.session.canWrite()) return { kind: 'stop', text: this.farm.say('readOnly') };
        this.dialog = new Dialog(intent.action, this.farm.farm());
        return this.dialog.hear(said);
      case 'ask':
        this.tell(await answer(intent.topic, said, this.farm.farm()));
        return null;
      case 'open':
        void this.router.navigateByUrl(intent.route, { replaceUrl: true });
        return null;
      default:
        this.tell({ value: this.farm.say('unknown'), legend: this.farm.say('unknownHint') });
        return null;
    }
  }

  protected async choose(value: string) {
    if (!this.dialog || this.busy()) return;
    this.speech.cancel();
    this.speech.hush();
    this.mode.set('think');
    try {
      this.show(await this.dialog.choose(value));
    } catch (e) {
      this.dialog = null;
      this.tell({ value: this.reason(e) });
    }
  }

  private show(step: Step) {
    if (step.kind === 'stop') {
      this.dialog = null;
      return this.tell({ value: step.text });
    }
    this.shown.set(step);
    this.mode.set('answer');
    const spoken = step.kind === 'ask' ? step.question : `${step.ready.title}. ${step.ready.lines.join('. ')}. ${this.farm.say('confirm')}`;
    void this.speak(spoken).then((said) => {
      // Conversation à la voix : la réponse se dit sans retoucher le micro.
      if (said && this.byVoice && this.alive && this.mode() === 'answer' && this.shown() === step) void this.listen();
    });
  }

  private tell(a: Answer) {
    if (!this.alive) return;
    this.shown.set({ kind: 'answer', ...a });
    this.mode.set('answer');
    void this.speak([`${a.value} ${a.legend ?? ''}`, ...(a.lines ?? [])].join('. '));
  }

  private speak(text: string) {
    return this.speech.say(text.replace(/ · /g, ', ').replace(/ × /g, this.farm.lang() === 'fr' ? ' fois ' : ', ').slice(0, 400), this.voice());
  }

  /** Les téléphones nomment leur voix arabe « ar-SA », quel que soit le pays. */
  private voice(): string {
    return this.farm.lang() === 'ar' ? 'ar-SA' : this.fmt.locale();
  }

  private reason(e: unknown): string {
    if (!(e instanceof ApiError)) return this.farm.say('failed');
    return e.offline ? this.farm.say('offline') : e.message;
  }

  protected drop() {
    this.dialog = null;
    this.tell({ value: this.farm.say('canceled') });
  }

  protected async save() {
    const x = this.shown();
    if (x?.kind !== 'confirm' || this.busy()) return;
    this.speech.cancel();
    this.speech.hush();
    this.mode.set('act');
    const { path, body, offline, done } = x.ready;
    try {
      const queued = offline ? (await this.outbox.send(path, body, offline)).queued : (await this.api.post(path, body), false);
      void this.qc.invalidateQueries();
      this.tell({ value: done, legend: queued ? this.farm.say('queued') : undefined });
    } catch (e) {
      this.tell({ value: this.reason(e) });
    }
    this.dialog = null;
  }
}
