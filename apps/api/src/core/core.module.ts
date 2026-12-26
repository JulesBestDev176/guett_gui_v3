import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { loadConfig } from '../config';
import { AuditService } from './audit.service';
import { CleanupService } from './cleanup.service';
import { Clock } from './clock';
import { FarmTime } from './farm-time.service';
import { MetaService } from './meta.service';
import { PrismaService } from './prisma.service';
import { SequenceService } from './sequence.service';
import { DomainEvents } from './domain-events';

@Global()
@Module({
  imports: [JwtModule.registerAsync({ global: true, useFactory: () => ({ secret: loadConfig().JWT_SECRET, signOptions: { expiresIn: loadConfig().ACCESS_TOKEN_TTL_SECONDS } }) })],
  providers: [PrismaService, Clock, AuditService, MetaService, SequenceService, FarmTime, DomainEvents, CleanupService],
  exports: [PrismaService, Clock, AuditService, MetaService, SequenceService, FarmTime, DomainEvents],
})
export class CoreModule {}
