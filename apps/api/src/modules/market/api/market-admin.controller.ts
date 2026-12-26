import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { adSettingsInput, blockAdInput, blockPhoneInput, categoryInput, categoryOrderInput, confirmAdPaymentInput, refuseAdPaymentInput, unblockPhoneInput, type AdSettingsInput, type BlockAdInput, type BlockPhoneInput, type CategoryInput, type CategoryOrderInput, type RefuseAdPaymentInput, type UnblockPhoneInput } from '@guettgui/contracts';
import { CheckPolicies } from '../../../core/policies';
import { ZodPipe } from '../../../core/zod.pipe';
import { AdSettingsService } from '../application/ad-settings.service';
import { MarketAdminService } from '../application/market-admin.service';
import { MarketStatsService } from '../application/market-stats.service';

@Controller('market')
export class MarketSessionController {
  constructor(private readonly admin: MarketAdminService) {}

  @CheckPolicies('read', 'Account')
  @Get('session')
  session() {
    return this.admin.session();
  }
}

/** Réservé aux comptes de PLATFORM_ADMINS (R-PA-9). */
@Controller('market/admin')
export class MarketAdminController {
  constructor(private readonly admin: MarketAdminService, private readonly settings: AdSettingsService, private readonly stats: MarketStatsService) {}

  @CheckPolicies('read', 'Platform')
  @Get('overview')
  overview(@Query('period') period?: string) {
    return this.stats.overview(period);
  }

  @CheckPolicies('read', 'Platform')
  @Get('sellers')
  sellers(@Query('q') q?: string, @Query('sort') sort?: string, @Query('page') page?: string) {
    return this.stats.sellers(q, sort, page);
  }

  @CheckPolicies('read', 'Platform')
  @Get('payments/history')
  history(@Query('q') q?: string, @Query('status') status?: string, @Query('page') page?: string) {
    return this.stats.history(q, status, page);
  }

  @CheckPolicies('read', 'Platform')
  @Get('payments')
  payments() {
    return this.admin.payments();
  }

  @CheckPolicies('manage', 'Platform')
  @HttpCode(200)
  @Post('payments/:id/confirm')
  confirm(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(confirmAdPaymentInput)) input: { phoneChecked: boolean }) {
    return this.admin.confirm(id, input.phoneChecked);
  }

  @CheckPolicies('manage', 'Platform')
  @HttpCode(200)
  @Post('payments/:id/refuse')
  refuse(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(refuseAdPaymentInput)) input: RefuseAdPaymentInput) {
    return this.admin.refuse(id, input.reason);
  }

  @CheckPolicies('read', 'Platform')
  @Get('listings')
  list(@Query('q') q?: string, @Query('state') state?: string, @Query('page') page?: string) {
    return this.admin.list(q, state, page);
  }

  @CheckPolicies('manage', 'Platform')
  @HttpCode(200)
  @Post('listings/:id/block')
  block(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(blockAdInput)) input: BlockAdInput) {
    return this.admin.block(id, input);
  }

  @CheckPolicies('read', 'Platform')
  @Get('phones')
  phones() {
    return this.admin.blockedPhones();
  }

  @CheckPolicies('manage', 'Platform')
  @HttpCode(200)
  @Post('phones/block')
  blockPhone(@Body(new ZodPipe(blockPhoneInput)) input: BlockPhoneInput) {
    return this.admin.blockPhone(input);
  }

  @CheckPolicies('manage', 'Platform')
  @HttpCode(200)
  @Post('phones/unblock')
  unblockPhone(@Body(new ZodPipe(unblockPhoneInput)) input: UnblockPhoneInput) {
    return this.admin.unblockPhone(input.phone);
  }

  @CheckPolicies('read', 'Platform')
  @Get('reports')
  reports() {
    return this.admin.reports();
  }

  @CheckPolicies('manage', 'Platform')
  @HttpCode(200)
  @Post('reports/:id/handle')
  handleReport(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.handleReport(id);
  }

  @CheckPolicies('read', 'Platform')
  @Get('messages')
  inbox() {
    return this.admin.inbox();
  }

  @CheckPolicies('manage', 'Platform')
  @HttpCode(200)
  @Post('messages/:id/handle')
  handleMessage(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.handleMessage(id);
  }

  @CheckPolicies('read', 'Platform')
  @Get('settings')
  readSettings() {
    return this.settings.view();
  }

  @CheckPolicies('manage', 'Platform')
  @Patch('settings')
  saveSettings(@Body(new ZodPipe(adSettingsInput)) input: AdSettingsInput) {
    return this.settings.save(input);
  }

  @CheckPolicies('read', 'Platform')
  @Get('categories')
  categories() {
    return this.settings.categories();
  }

  @CheckPolicies('manage', 'Platform')
  @HttpCode(200)
  @Post('categories/order')
  orderCategories(@Body(new ZodPipe(categoryOrderInput)) input: CategoryOrderInput) {
    return this.settings.orderCategories(input);
  }

  @CheckPolicies('manage', 'Platform')
  @HttpCode(200)
  @Post('categories')
  saveCategory(@Body(new ZodPipe(categoryInput)) input: CategoryInput) {
    return this.settings.saveCategory(input);
  }
}
