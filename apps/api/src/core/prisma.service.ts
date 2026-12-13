import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { loadConfig } from '../config';
import { Prisma, PrismaClient } from '../generated/prisma/client';

export type Db = Prisma.TransactionClient;

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor() {
    super({ adapter: new PrismaPg({ connectionString: loadConfig().DATABASE_URL }) });
  }

  /** Un cas d'usage qui écrit s'exécute dans une seule transaction (C-A-7). */
  tx<T>(fn: (db: Db) => Promise<T>): Promise<T> {
    return this.$transaction(fn, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 15000 });
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
