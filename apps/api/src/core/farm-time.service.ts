import { Injectable } from '@nestjs/common';
import { localDateOf, type LocalDate } from '@guettgui/domain';
import { Clock } from './clock';
import { Context } from './context';
import { PrismaService } from './prisma.service';

/** Le « jour » métier est celui du fuseau de l'élevage (ADR 0012), jamais celui du serveur. */
@Injectable()
export class FarmTime {
  private readonly zones = new Map<string, { tz: string; at: number }>();
  constructor(private readonly prisma: PrismaService, private readonly clock: Clock) {}

  now(): Date {
    return this.clock.now();
  }

  async timezone(farmId: string = Context.farmId()): Promise<string> {
    const hit = this.zones.get(farmId);
    if (hit && Date.now() - hit.at < 60_000) return hit.tz;
    const f = await this.prisma.farm.findUniqueOrThrow({ where: { id: farmId }, select: { timezone: true } });
    this.zones.set(farmId, { tz: f.timezone, at: Date.now() });
    return f.timezone;
  }

  forget(farmId: string): void {
    this.zones.delete(farmId);
  }

  async today(farmId: string = Context.farmId()): Promise<LocalDate> {
    return localDateOf(this.clock.now(), await this.timezone(farmId));
  }
}
