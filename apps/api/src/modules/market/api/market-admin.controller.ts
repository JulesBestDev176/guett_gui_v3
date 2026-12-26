import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { blockListingInput, reviewShopInput, suspendShopInput, type BlockListingInput, type ReviewShopInput, type SuspendShopInput } from '@guettgui/contracts';
import { CheckPolicies } from '../../../core/policies';
import { ZodPipe } from '../../../core/zod.pipe';
import { MarketAdminService } from '../application/market-admin.service';

/** Réservé aux comptes de PLATFORM_ADMINS (R-BT-10). */
@Controller('market/admin')
export class MarketAdminController {
  constructor(private readonly admin: MarketAdminService) {}

  @CheckPolicies('read', 'Platform')
  @Get('overview')
  overview() {
    return this.admin.overview();
  }

  @CheckPolicies('read', 'Platform')
  @Get('shops')
  shops(@Query('q') q?: string, @Query('page') page?: string) {
    return this.admin.shops(q, page);
  }

  @CheckPolicies('manage', 'Platform')
  @HttpCode(200)
  @Post('shops/:id/review')
  review(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(reviewShopInput)) input: ReviewShopInput) {
    return this.admin.review(id, input.verified);
  }

  @CheckPolicies('manage', 'Platform')
  @HttpCode(200)
  @Post('shops/:id/suspend')
  suspend(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(suspendShopInput)) input: SuspendShopInput) {
    return this.admin.suspend(id, input.reason);
  }

  @CheckPolicies('manage', 'Platform')
  @HttpCode(200)
  @Post('shops/:id/resume')
  resume(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.resume(id);
  }

  @CheckPolicies('read', 'Platform')
  @Get('listings')
  listings(@Query('q') q?: string, @Query('page') page?: string) {
    return this.admin.listings(q, page);
  }

  @CheckPolicies('manage', 'Platform')
  @HttpCode(200)
  @Post('listings/:id/block')
  block(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(blockListingInput)) input: BlockListingInput) {
    return this.admin.block(id, input.blocked);
  }

  @CheckPolicies('read', 'Platform')
  @Get('orders')
  orders(@Query('q') q?: string, @Query('page') page?: string) {
    return this.admin.orders(q, page);
  }

  @CheckPolicies('read', 'Platform')
  @Get('buyers')
  buyers() {
    return this.admin.buyers();
  }

  @CheckPolicies('read', 'Platform')
  @Get('messages')
  messages() {
    return this.admin.messages();
  }

  @CheckPolicies('manage', 'Platform')
  @HttpCode(200)
  @Post('messages/:id/handle')
  handle(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.handle(id);
  }
}
