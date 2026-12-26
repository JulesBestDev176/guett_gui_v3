import { Injectable } from '@nestjs/common';
import type { BuyerAddress, BuyerInput, BuyerPage } from '@guettgui/contracts';
import { Clock } from '../../../core/clock';
import { Context } from '../../../core/context';
import { PrismaService } from '../../../core/prisma.service';
import { IdentityFacade } from '../../identity/facade';
import { CatalogService } from './catalog.service';
import { MarketOrdersService } from './market-orders.service';

/** Espace de l'acheteur connecté : ses commandes, ses favoris, ses adresses. */
@Injectable()
export class BuyerService {
  constructor(private readonly prisma: PrismaService, private readonly identity: IdentityFacade, private readonly catalog: CatalogService, private readonly orders: MarketOrdersService, private readonly clock: Clock) {}

  async page(): Promise<BuyerPage> {
    const userId = Context.userId();
    const [profile, orders] = await Promise.all([this.prisma.buyerProfile.findUnique({ where: { userId } }), this.orders.ofBuyer(userId)]);
    return { favorites: await this.catalog.listingsById(profile?.favorites ?? []), addresses: (profile?.addresses ?? []) as unknown as BuyerAddress[], orders };
  }

  async update(input: BuyerInput): Promise<BuyerPage> {
    const userId = Context.userId();
    const data = { ...(input.favorites ? { favorites: [...new Set(input.favorites)] } : {}), ...(input.addresses ? { addresses: input.addresses } : {}), updatedAt: this.clock.now() };
    await this.prisma.tx(async (db) => {
      if (input.fullName) await this.identity.renameUser(db, userId, input.fullName);
      await db.buyerProfile.upsert({ where: { userId }, create: { userId, ...data }, update: data });
    });
    return this.page();
  }
}
