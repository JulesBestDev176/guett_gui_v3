import { Module } from '@nestjs/common';
import { FileStorage } from '../../core/file-storage';
import { VirusScanner } from '../../core/virus-scanner';
import { IdentityModule } from '../identity/identity.module';
import { WhatsAppModule } from '../whatsapp/whatsapp.module';
import { AdvertiserController } from './api/advertiser.controller';
import { MarketAdminController, MarketSessionController } from './api/market-admin.controller';
import { MarketPublicController } from './api/public.controller';
import { AdAccessService } from './application/ad-access.service';
import { AdMessagesService } from './application/ad-messages.service';
import { AdPhotosService } from './application/ad-photos.service';
import { AdSettingsService } from './application/ad-settings.service';
import { AdView } from './application/ad.view';
import { AdsService } from './application/ads.service';
import { CatalogService } from './application/catalog.service';
import { MarketAdminService } from './application/market-admin.service';
import { MarketStatsService } from './application/market-stats.service';

/** Site d'annonces payantes, sans compte vendeur (ADR 0016). */
@Module({
  imports: [IdentityModule, WhatsAppModule],
  controllers: [MarketPublicController, AdvertiserController, MarketSessionController, MarketAdminController],
  providers: [AdSettingsService, AdView, AdAccessService, AdMessagesService, FileStorage, VirusScanner, AdPhotosService, AdsService, CatalogService, MarketAdminService, MarketStatsService],
})
export class MarketModule {}
