import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module';
import { WhatsAppModule } from '../whatsapp/whatsapp.module';
import { AdvertiserController } from './api/advertiser.controller';
import { MarketAdminController, MarketSessionController } from './api/market-admin.controller';
import { MarketPublicController } from './api/public.controller';
import { AdAccessService } from './application/ad-access.service';
import { AdMessagesService } from './application/ad-messages.service';
import { AdSettingsService } from './application/ad-settings.service';
import { AdView } from './application/ad.view';
import { AdsService } from './application/ads.service';
import { CatalogService } from './application/catalog.service';
import { MarketAdminService } from './application/market-admin.service';

/** Site d'annonces payantes, sans compte vendeur (ADR 0016). */
@Module({
  imports: [IdentityModule, WhatsAppModule],
  controllers: [MarketPublicController, AdvertiserController, MarketSessionController, MarketAdminController],
  providers: [AdSettingsService, AdView, AdAccessService, AdMessagesService, AdsService, CatalogService, MarketAdminService],
})
export class MarketModule {}
