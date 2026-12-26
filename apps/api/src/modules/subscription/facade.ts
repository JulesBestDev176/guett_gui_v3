import { Injectable } from '@nestjs/common';
import type { SubscriptionView } from '@guettgui/contracts';
import type { LocalDate, SubscriptionStatus } from '@guettgui/domain';
import { FarmTime } from '../../core/farm-time.service';
import type { Db } from '../../core/prisma.service';
import { SubscriptionService } from './application/subscription.service';

/** Ce que l'identité et la plateforme peuvent demander aux abonnements. */
@Injectable()
export class SubscriptionFacade {
  constructor(readonly service: SubscriptionService, private readonly time: FarmTime) {}

  async status(farmId: string): Promise<SubscriptionStatus> {
    return this.service.status(farmId, await this.time.today(farmId));
  }

  view(farmId: string, today: LocalDate, seatsUsed: number): Promise<SubscriptionView> {
    return this.service.view(farmId, today, seatsUsed);
  }

  /** Ouvre l'essai gratuit d'un nouvel élevage, dans la transaction de l'inscription. */
  startTrial(db: Db, farm: { id: string; timezone: string }, userId: string): Promise<void> {
    return this.service.startTrial(db, farm, userId);
  }

  /** Refuse une personne de plus quand les places sont prises (R-AB-5). Verrouille l'abonnement jusqu'à la fin de la transaction. */
  takeSeat(db: Db, farmId: string, activeMembers: () => Promise<number>): Promise<void> {
    return this.service.takeSeat(db, farmId, activeMembers);
  }
}
