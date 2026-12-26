import { Module } from '@nestjs/common';
import { AuthController, InvitationLinkController } from './api/auth.controller';
import { FarmController } from './api/farm.controller';
import { AuthService } from './application/auth.service';
import { FarmFactory } from './application/farm-factory';
import { FarmService } from './application/farm.service';
import { FarmView } from './application/farm-view';
import { IdentityFacade } from './facade';
import { EmailModule } from '../email/email.module';
import { WhatsAppModule } from '../whatsapp/whatsapp.module';
import { PhoneCodeService } from './application/phone-code.service';
import { SubscriptionModule } from '../subscription/subscription.module';

@Module({
  imports: [EmailModule, WhatsAppModule, SubscriptionModule],
  controllers: [AuthController, InvitationLinkController, FarmController],
  providers: [AuthService, PhoneCodeService, FarmFactory, FarmService, FarmView, IdentityFacade],
  exports: [FarmView, IdentityFacade],
})
export class IdentityModule {}
