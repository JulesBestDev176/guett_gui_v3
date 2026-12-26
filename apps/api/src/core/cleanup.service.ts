import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { loadConfig } from '../config';
import { Clock } from './clock';
import { PrismaService } from './prisma.service';

const DAY = 86_400_000;
const EVERY = DAY / 4;
/** Au-delà, une saisie hors ligne n'est plus rejouée (docs/architecture/02). */
const REPLAY_DAYS = 30;
/** Temps laissé pour comprendre un problème de connexion après la fin d'un code, d'un lien ou d'une session. */
const EXPIRED_DAYS = 7;

/** Efface les lignes techniques périmées : jamais une donnée de l'élevage ni une annonce. */
@Injectable()
export class CleanupService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('Cleanup');
  private timer: NodeJS.Timeout | undefined;

  constructor(private readonly prisma: PrismaService, private readonly clock: Clock) {}

  onModuleInit(): void {
    if (loadConfig().NODE_ENV === 'test') return;
    const run = () => void this.run().catch((e: unknown) => this.log.error(`Nettoyage interrompu : ${e instanceof Error ? e.message : 'erreur'}`));
    run();
    this.timer = setInterval(run, EVERY);
  }
  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  async run(): Promise<void> {
    const ago = (days: number) => new Date(this.clock.now().getTime() - days * DAY);
    const expired = { where: { expiresAt: { lt: ago(EXPIRED_DAYS) } } };
    const removed = [
      await this.prisma.idempotencyKey.deleteMany({ where: { createdAt: { lt: ago(REPLAY_DAYS) } } }),
      await this.prisma.phoneCode.deleteMany(expired),
      await this.prisma.passwordReset.deleteMany(expired),
      await this.prisma.refreshToken.deleteMany(expired),
    ].reduce((sum, { count }) => sum + count, 0);
    if (removed) this.log.log(`${removed} lignes techniques périmées effacées`);
  }
}
