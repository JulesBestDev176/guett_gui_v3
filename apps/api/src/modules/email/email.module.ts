import { Module } from '@nestjs/common';
import { Resend } from 'resend';
import { loadConfig } from '../../config';
import { Clock } from '../../core/clock';
import { EMAIL_PROVIDER } from './domain/email-provider';
import { EmailOutboxService } from './application/email-outbox.service';
import { EmailOutboxWorker } from './application/email-outbox.worker';
import { ResendEmailProvider } from './infrastructure/resend-email.provider';

@Module({
  providers: [
    {
      provide: EMAIL_PROVIDER,
      useFactory: () => {
        const config = loadConfig();
        return new ResendEmailProvider(new Resend(config.RESEND_API_KEY), config.EMAIL_FROM);
      },
    },
    {
      provide: EmailOutboxService,
      useFactory: (clock: Clock) => new EmailOutboxService(loadConfig().EMAIL_OUTBOX_ENCRYPTION_KEY, clock),
      inject: [Clock],
    },
    EmailOutboxWorker,
  ],
  exports: [EmailOutboxService],
})
export class EmailModule {}
