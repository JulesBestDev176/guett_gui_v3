import { estimateHatchDate, type PurchaseAgeUnit } from '../data-access/purchase-age';
import { addDays, diffDays } from '@guettgui/domain';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Breed, BreederPool, BreederPoolEventDto, LayingDay } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Art, AuditMeta, Chips, DateField, Icon, PageHeader, SelectField, Sheet, StateView, Stepper, TextField, type Option } from '../../../shared/ui';
import { tr } from '../../../core/i18n/i18n';
import { serverText } from '../../../core/i18n/server-text';

type ExitSex = 'MALE' | 'FEMALE' | 'MIXED';
type ExitType = 'DEATH' | 'SALE' | 'CULLED';

@Component({
  selector: 'gg-pool',
  imports: [Art, AuditMeta, Chips, DateField, Icon, PageHeader, RouterLink, SelectField, Sheet, StateView, Stepper, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="breedName()" backTo="/reproducteurs" />
    <div class="page">
      @if (q.data(); as p) {
        <section class="hero">
          @if (p.noMale) { <span class="hero-tag hero-tag-soon">{{ tr('common.noRooster') }}</span> }
          @else if (p.ratioStatus && p.ratioStatus !== 'OK') { <span class="hero-tag hero-tag-soon">{{ ratioLabel(p) }}</span> }
          <gg-art name="hens" [size]="84" class="hero-art" />
          <p class="hero-value">{{ p.total }} <small>{{ tr('common.birdsWord', { count: p.total }) }}</small></p>
          <p class="hero-sub">{{ tr('common.both', { males: tr('count.rooster', { count: p.males }), females: tr('count.hen', { count: p.females }) }) }}</p>
        </section>
        @if (session.canWrite()) {
          <div class="actions">
            <a routerLink="/oeufs/ponte" [queryParams]="{ groupe: p.id }" class="action"><span class="tile"><gg-icon name="egg" [size]="21" /></span>{{ tr('common.laying') }}</a>
            <button type="button" class="action" (click)="openAdd()"><span class="tile"><gg-icon name="plus" [size]="21" /></span>{{ tr('common.add') }}</button>
            <button type="button" class="action" (click)="openExit()"><span class="tile"><gg-icon name="minus" [size]="21" /></span>{{ tr('pages.pool.exit') }}</button>
            <a routerLink="/sante/episodes/nouveau" [queryParams]="{ groupe: p.id }" class="action"><span class="tile"><gg-icon name="heart" [size]="21" /></span>{{ tr('common.problem') }}</a>
          </div>
        }
        @if (p.noMale) { <p class="alert alert-info mt-3"><gg-icon name="info" [size]="20" />{{ tr('pages.pool.noRooster') }}</p> }

        <h2 class="section-title">{{ tr('common.weekLaying') }}</h2>
        <div class="card !px-0 !pb-0">
          <ul class="week">
            @for (d of week(); track d.date) {
              <li [class.on]="d.today"><b>{{ d.count ?? '?' }}</b><i [style.height.px]="d.height"></i><span aria-hidden="true">{{ d.letter }}</span><span class="sr-only">{{ fmt.day(d.date, { relative: false }) }}</span></li>
            }
          </ul>
        </div>

        @if (p.males) {
          <h2 class="section-title">{{ tr('pages.pool.balance') }}</h2>
          <dl class="facts !mt-0">
            <div><dt>{{ tr('common.hensPerRooster') }}</dt><dd>{{ fmt.number(p.females / p.males, 1) }}</dd></div>
            @if (ratioLabel(p); as r) { <div><dt>{{ tr('pages.pool.advice') }}</dt><dd>{{ r }}</dd></div> }
          </dl>
        }

        <h2 class="section-title">{{ tr('common.history') }}</h2>
        <div class="card-flush">
          @for (e of p.events; track e.id) {
            <button type="button" class="row w-full text-start" [disabled]="!session.canWrite()" (click)="openEdit(e)">
              <span class="tile"><gg-icon [name]="['DEATH', 'SALE', 'CULLED'].includes(e.type) ? 'minus' : 'hen'" [size]="21" /></span>
              <span class="row-main">
                <span class="row-title block">{{ eventLabel(e.type) }}{{ e.sex !== 'MIXED' ? ', ' + (e.sex === 'MALE' ? tr('common.roostersWord') : tr('common.hensWord')) : '' }}{{ e.subGroup ? ', ' + e.subGroup : '' }}{{ e.reason ? ', ' + serverText(e.reason) : '' }}</span>
                <span class="row-sub block">{{ tr('common.dateBy', { date: fmt.day(e.date), name: e.by.name }) }}</span>
                @if (e.hatchedOn; as birth) {
                  <span class="row-sub block">{{ e.type === 'PURCHASE' ? tr('pages.pool.estimatedAge') : tr('common.age') }} : {{ ageLabel(birth) }}</span>
                } @else if (e.type === 'PURCHASE' || e.type === 'BORN') {
                  <span class="row-sub block">{{ tr('pages.pool.unknownAge') }}</span>
                }
              </span>
              <b class="tnum" [class.text-bad]="['DEATH', 'SALE', 'CULLED'].includes(e.type)" [class.text-good]="['PURCHASE', 'BORN'].includes(e.type)">
                {{ ['DEATH', 'SALE', 'CULLED'].includes(e.type) ? '−' : '+' }}{{ e.quantity }}
              </b>
              <gg-icon name="edit" [size]="16" color="var(--color-dash)" class="ms-1 shrink-0" />
            </button>
          }
          @empty { <p class="p-4 text-detail">{{ tr('pages.pool.noEvent') }}</p> }
        </div>
        <gg-audit-meta [meta]="p.meta" />
      } @else { <gg-state kind="loading" /> }
    </div>

    <gg-sheet [(open)]="addOpen" [title]="tr('common.addBreeders')">
      <gg-chips [options]="origins" [value]="addType" (valueChange)="addType = $event ?? addType" [label]="tr('common.origin')" />
      <gg-date-field class="mt-3" [label]="addType === 'PURCHASE' ? tr('common.boughtOn') : tr('common.hatchedOn')" [(value)]="addDate" [max]="fmt.today()" />
      @if (addType === 'PURCHASE') {
        <div class="mt-3 grid grid-cols-[minmax(0,1fr)_minmax(0,8rem)] gap-2">
          <gg-text-field [label]="tr('common.ageAtPurchase')" inputmode="numeric" [value]="purchaseAge === null ? '' : '' + purchaseAge" (valueChange)="purchaseAge = $event.trim() === '' ? null : +$event" [error]="estimatedHatchDate() === null ? tr('common.wholeNumber') : null" [hint]="purchaseAge === null ? tr('common.optional') : null" />
          <gg-select-field [label]="tr('common.unit')" [options]="ageUnits" [value]="purchaseAgeUnit" (valueChange)="purchaseAgeUnit = $any($event)" />
        </div>
      }
      <div class="card-flush mt-3">
        <div class="row"><span class="row-main row-title">{{ tr('common.roosters') }}</span><gg-stepper [(value)]="malesToAdd" [label]="tr('common.roosters')" /></div>
        <div class="row"><span class="row-main row-title">{{ tr('common.hens') }}</span><gg-stepper [(value)]="femalesToAdd" [label]="tr('common.hens')" /></div>
      </div>
      <button class="btn btn-primary mt-4" [disabled]="malesToAdd() + femalesToAdd() < 1 || !addDate || addDate > fmt.today() || (addType === 'PURCHASE' && estimatedHatchDate() === null) || addCmd.isPending()" (click)="add()">
        {{ addCmd.isPending() ? tr('common.saving') : tr('common.add') }}
      </button>
    </gg-sheet>

    <gg-sheet [(open)]="exitOpen" [title]="tr('pages.pool.recordExit')">
      <gg-chips [options]="exitTypes" [value]="exitType" (valueChange)="exitType = $event ?? exitType" [label]="tr('pages.pool.exitType')" />
      <div class="card-flush mt-3">
        <div class="row"><span class="row-main row-title">{{ tr('pages.pool.count') }}</span><gg-stepper [(value)]="exitQty" [min]="1" [label]="tr('pages.pool.count')" /></div>
      </div>
      <gg-select-field class="mt-3" [label]="tr('common.sex')" [options]="sexes" [value]="exitSex" (valueChange)="exitSex = $any($event)" />
      <gg-date-field class="mt-3" [label]="tr('common.date')" [(value)]="exitDate" [max]="fmt.today()" />
      <gg-text-field class="mt-3" [label]="tr('common.reason')" [hint]="tr('pages.pool.reasonExample')" [maxlength]="500" [(value)]="exitReason" />
      <button class="btn btn-primary mt-4" [disabled]="!exitDate || exitCmd.isPending()" (click)="exit()">
        {{ exitCmd.isPending() ? tr('common.saving') : tr('common.save') }}
      </button>
    </gg-sheet>

    <gg-sheet [(open)]="editOpen" [title]="tr('pages.pool.correctTitle', { type: eventLabel(editEvent()?.type ?? '') })">
      @if (editEvent(); as e) {
        <p class="hint mb-3">{{ tr('pages.pool.initially', { quantity: e.quantity, sex: e.sex === 'MALE' ? tr('common.roostersWord') : e.sex === 'FEMALE' ? tr('common.hensWord') : tr('common.birds'), date: fmt.day(e.date), reason: e.reason ? ', ' + serverText(e.reason) : '' }) }}</p>
        <gg-date-field [label]="tr('common.date')" [(value)]="editDate" [max]="fmt.today()" />
        <gg-text-field class="mt-3" [label]="tr('pages.pool.count')" inputmode="numeric" [value]="'' + editQty" (valueChange)="editQty = +$event" />
        <gg-select-field class="mt-3" [label]="tr('common.sex')" [options]="['DEATH', 'SALE', 'CULLED'].includes(e.type) ? sexes : sexes.slice(0, 2)" [value]="editSex" (valueChange)="editSex = $any($event)" />
        <gg-text-field class="mt-3" [label]="tr('pages.pool.correctionReason')" [hint]="tr('common.optional')" [maxlength]="500" [(value)]="editReason" />
        <button class="btn btn-primary mt-4" [disabled]="!canSaveEdit() || editCmd.isPending()" (click)="saveEdit()">
          {{ editCmd.isPending() ? tr('common.saving') : tr('common.correct') }}
        </button>
      }
    </gg-sheet>
  `,
})
export class PoolPage {
  protected readonly tr = tr;
  protected readonly serverText = serverText;
  protected readonly session = inject(Session);
  protected readonly fmt = inject(Format);
  readonly id = input.required<string>();
  protected readonly q = query<BreederPool>(() => ['breeder-pool', this.id()], () => `/breeder-pools/${this.id()}`);
  private readonly breedsQ = query<Breed[]>(() => ['breeds'], () => '/breeds');
  protected readonly origins: Option<'PURCHASE' | 'BORN'>[] = [{ value: 'PURCHASE', label: tr('common.purchase') }, { value: 'BORN', label: tr('common.bornHere') }];
  protected readonly ageUnits = [{ value: 'days', label: tr('common.days') }, { value: 'months', label: tr('common.months') }];
  protected readonly exitTypes: Option<ExitType>[] = [{ value: 'DEATH', label: tr('common.death') }, { value: 'SALE', label: tr('pages.pool.sale') }, { value: 'CULLED', label: tr('pages.pool.cull') }];
  protected readonly sexes = [{ value: 'MALE', label: tr('common.roosters') }, { value: 'FEMALE', label: tr('common.hens') }, { value: 'MIXED', label: tr('pages.pool.both') }];
  private readonly laying = query<LayingDay[]>(() => ['eggs', 'laying', 7], () => '/eggs/laying', () => ({ days: 7 }));
  /** Sept derniers jours pour la race du groupe ; un jour sans saisie n'est pas un zéro. */
  protected readonly week = computed(() => {
    const breedId = this.q.data()?.breedId;
    const today = this.fmt.today();
    const rows = (this.laying.data() ?? []).filter((d) => d.breedId === breedId);
    const max = Math.max(1, ...rows.map((d) => d.collected));
    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(today, i - 6);
      const count = rows.find((d) => d.date === date)?.collected ?? null;
      const letter = new Intl.DateTimeFormat(this.fmt.dateLocale(), { weekday: 'narrow', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));
      return { date, count, letter, today: date === today, height: count === null ? 2 : Math.max(4, Math.round((count / max) * 62)) };
    });
  });
  protected readonly addOpen = signal(false);
  protected readonly exitOpen = signal(false);
  protected readonly malesToAdd = signal(0);
  protected readonly femalesToAdd = signal(0);
  protected addType: 'PURCHASE' | 'BORN' = 'PURCHASE';
  protected purchaseAge: number | null = null;
  protected purchaseAgeUnit: PurchaseAgeUnit = 'days';
  protected addDate = this.fmt.today();
  protected readonly exitQty = signal(1);
  protected exitSex: ExitSex = 'FEMALE';
  protected exitType: ExitType = 'DEATH';
  protected exitDate = this.fmt.today();
  protected exitReason = '';
  protected readonly editOpen = signal(false);
  protected readonly editEvent = signal<BreederPoolEventDto | null>(null);
  protected editQty = 1;
  protected editDate = this.fmt.today();
  protected editSex: ExitSex = 'FEMALE';
  protected editReason = '';

  protected readonly addCmd = command(
    (api, body: object) => api.post(`/breeder-pools/${this.id()}/add`, body),
    { success: () => tr('common.added') },
  );
  protected readonly exitCmd = command(
    (api, body: object) => api.post(`/breeder-pools/${this.id()}/exits`, body),
    { success: () => tr('pages.pool.exitSaved') },
  );
  protected readonly editCmd = command(
    (api, body: object) => api.patch(`/breeder-pools/${this.id()}/events/${this.editEvent()?.id}`, body),
    { success: () => tr('pages.pool.eventCorrected') },
  );

  ratioLabel(p: BreederPool): string {
    if (p.ratioStatus === null) return '';
    if (p.ratioStatus === 'TOO_MANY_MALES') return tr('common.tooManyRoosters');
    if (p.ratioStatus === 'TOO_FEW_MALES') return tr('common.fewRoosters');
    return tr('common.good');
  }

  breedName(): string {
    const p = this.q.data();
    if (!p) return tr('common.breeders');
    return this.breedsQ.data()?.find((b) => b.id === p.breedId)?.name ?? tr('common.breeders');
  }

  eventLabel(type: string): string {
    const labels: Record<string, string> = { PURCHASE: tr('common.purchase'), BORN: tr('common.bornHere'), DEATH: tr('common.death'), SALE: tr('pages.pool.sale'), CULLED: tr('pages.pool.cull') };
    return labels[type] ?? type;
  }

  openAdd() { this.purchaseAge = null; this.purchaseAgeUnit = 'days'; this.malesToAdd.set(0); this.femalesToAdd.set(0); this.addDate = this.fmt.today(); this.addOpen.set(true); }
  openExit() { this.exitQty.set(1); this.exitDate = this.fmt.today(); this.exitReason = ''; this.exitOpen.set(true); }
  openEdit(e: BreederPoolEventDto) {
    this.editEvent.set(e);
    this.editQty = e.quantity;
    this.editDate = e.date;
    this.editSex = e.sex;
    this.editReason = e.reason ?? '';
    this.editOpen.set(true);
  }

  protected ageLabel(birth: string) {
    const days = diffDays(this.fmt.today(), birth);
    if (days <= 30) return tr('age.days', { n: days });
    if (days <= 360) return tr('age.months', { n: Math.floor(days / 30) });
    const years = Math.floor(days / 360);
    return tr('age.years', { count: years });
  }

  protected estimatedHatchDate() {
    return estimateHatchDate(this.addDate, this.purchaseAge, this.purchaseAgeUnit);
  }

  add() {
    if (!this.addDate || this.addDate > this.fmt.today() || (this.addType === 'PURCHASE' && this.estimatedHatchDate() === null)) return;
    this.addCmd.mutate(
      { date: this.addDate, type: this.addType, males: this.malesToAdd(), females: this.femalesToAdd(), hatchedOn: this.addType === 'PURCHASE' ? this.estimatedHatchDate() ?? undefined : undefined },
      { onSuccess: () => this.addOpen.set(false) },
    );
  }

  exit() {
    this.exitCmd.mutate(
      { date: this.exitDate, type: this.exitType, sex: this.exitSex, quantity: this.exitQty(), reason: this.exitReason || null },
      { onSuccess: () => this.exitOpen.set(false) },
    );
  }

  protected canSaveEdit(): boolean {
    return this.session.canWrite() && !!this.editEvent() && Number.isInteger(this.editQty)
      && this.editQty >= 1 && this.editQty <= 999999 && !!this.editDate && this.editDate <= this.fmt.today();
  }

  saveEdit() {
    if (!this.canSaveEdit() || this.editCmd.isPending()) return;
    this.editCmd.mutate(
      { quantity: this.editQty, date: this.editDate, sex: this.editSex, reason: this.editReason || null },
      { onSuccess: () => this.editOpen.set(false) },
    );
  }
}
