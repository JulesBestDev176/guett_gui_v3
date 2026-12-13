import { Controller, Get, HttpCode, ServiceUnavailableException } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from './core/policies';
import { PrismaService } from './core/prisma.service';

/** Sondes : `/health` (le processus vit), `/ready` (la base répond) — REL-11. */
@SkipThrottle()
@Controller()
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get('health')
  health() {
    // Version déployée (sha Git injecté au build de l'image) : le pipeline vérifie qu'elle est bien en ligne.
    return { status: 'ok', version: process.env['APP_VERSION'] ?? 'dev' };
  }

  @Public()
  @HttpCode(200)
  @Get('ready')
  async ready() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { status: 'ready' };
    } catch {
      throw new ServiceUnavailableException();
    }
  }
}
