import { Injectable } from '@nestjs/common';
import type { MoneySummary } from '@guettgui/contracts';
import { FarmTime } from '../../../core/farm-time.service';
import { MetaService } from '../../../core/meta.service';
import { PrismaService } from '../../../core/prisma.service';
import { FinanceFacade } from '../../finance/facade';
import { IdentityFacade } from '../../identity/facade';
import { lastDayOf } from '../../sales/application/month';
import { SalesFacade } from '../../sales/facade';

/** Synthèse « Argent » du mois : encaissé (ventes) − dépensé (finances), restes à encaisser, par membre. */
@Injectable()
export class MoneyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly time: FarmTime,
    private readonly meta: MetaService,
    private readonly finance: FinanceFacade,
    private readonly sales: SalesFacade,
    private readonly identity: IdentityFacade,
  ) {}

  async summary(monthParam: string | undefined): Promise<MoneySummary> {
    await this.meta.load();
    const today = await this.time.today();
    const month = monthParam && /^\d{4}-(0[1-9]|1[0-2])$/.test(monthParam) ? monthParam : today.slice(0, 7);
    // Génère les dépenses récurrentes du mois à confirmer (idempotent).
    await this.prisma.tx((db) => this.finance.generatePendingRecurring(db, today, month));
    const [pays, totals, pendingRecurring, receivables, members] = await Promise.all([
      this.sales.paymentsInMonth(month),
      this.finance.expenseTotals(`${month}-01`, lastDayOf(month)),
      this.finance.pendingConfirmation(),
      this.sales.receivables(),
      this.identity.memberUserIds(),
    ]);
    const receivedMinor = pays.reduce((a, p) => a + p.amountMinor, 0);
    const byMember = members
      .map((userId) => ({
        member: this.meta.actor(userId),
        receivedMinor: pays.filter((p) => p.receivedBy === userId).reduce((a, p) => a + p.amountMinor, 0),
        paidMinor: totals.byPayer.filter((p) => p.userId === userId).reduce((a, p) => a + p.amountMinor, 0),
      }))
      .filter((x) => x.receivedMinor || x.paidMinor);
    return {
      month, receivedMinor, spentMinor: totals.spentMinor, balanceMinor: receivedMinor - totals.spentMinor,
      pendingRecurring, receivables, byCategory: totals.byCategory, byMember,
    };
  }
}
