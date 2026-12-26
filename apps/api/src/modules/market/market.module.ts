import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module';
import { SalesModule } from '../sales/sales.module';
import { MarketAdminController } from './api/market-admin.controller';
import { MarketPublicController } from './api/public.controller';
import { MarketAccountController, MarketSellerController } from './api/seller.controller';
import { BuyerService } from './application/buyer.service';
import { CatalogService } from './application/catalog.service';
import { MarketAdminService } from './application/market-admin.service';
import { MarketOrdersService } from './application/market-orders.service';
import { MarketView } from './application/market.view';
import { SellerService } from './application/seller.service';

/** Boutique en ligne : boutiques, annonces, commandes des acheteurs (ADR 0015). */
@Module({
  imports: [IdentityModule, SalesModule],
  controllers: [MarketPublicController, MarketAccountController, MarketAdminController, MarketSellerController],
  providers: [MarketView, CatalogService, MarketOrdersService, SellerService, BuyerService, MarketAdminService],
})
export class MarketModule {}
