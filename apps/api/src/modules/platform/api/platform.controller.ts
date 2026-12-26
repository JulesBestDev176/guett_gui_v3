import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import {
  changeSeatsInput, offerInput, platformSettingsInput, renewInput, resumeInput, subscriptionReasonInput,
  type ChangeSeatsInput, type OfferInput, type PlatformSettingsInput, type RenewInput, type ResumeInput, type SubscriptionReasonInput,
} from '@guettgui/contracts';
import { Stateless } from '../../../core/idempotency.interceptor';
import { CheckPolicies } from '../../../core/policies';
import { ZodPipe } from '../../../core/zod.pipe';
import { PlatformService } from '../application/platform.service';

/** Réservé aux comptes de PLATFORM_ADMINS. Ne donne accès à aucune donnée métier des élevages. */
@Controller('platform')
export class PlatformController {
  constructor(private readonly platform: PlatformService) {}

  @CheckPolicies('read', 'Platform')
  @Get('overview')
  overview() {
    return this.platform.overview();
  }

  @CheckPolicies('read', 'Platform')
  @Get('farms')
  farms(@Query('q') q?: string, @Query('state') state?: string, @Query('page') page?: string) {
    return this.platform.farms({ q, state, page });
  }

  @CheckPolicies('read', 'Platform')
  @Get('farms/:id')
  farm(@Param('id', ParseUUIDPipe) id: string) {
    return this.platform.farm(id);
  }

  @CheckPolicies('manage', 'Platform')
  @HttpCode(200)
  @Post('farms/:id/renewals')
  renew(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(renewInput)) input: RenewInput) {
    return this.platform.renew(id, input);
  }

  @CheckPolicies('manage', 'Platform')
  @HttpCode(200)
  @Post('farms/:id/seats')
  seats(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(changeSeatsInput)) input: ChangeSeatsInput) {
    return this.platform.changeSeats(id, input);
  }

  @CheckPolicies('manage', 'Platform')
  @HttpCode(200)
  @Post('farms/:id/offer')
  offer(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(offerInput)) input: OfferInput) {
    return this.platform.offer(id, input);
  }

  @CheckPolicies('manage', 'Platform')
  @HttpCode(200)
  @Post('farms/:id/suspend')
  suspend(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(subscriptionReasonInput)) input: SubscriptionReasonInput) {
    return this.platform.suspend(id, input);
  }

  @CheckPolicies('manage', 'Platform')
  @HttpCode(200)
  @Post('farms/:id/resume')
  resume(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(resumeInput)) input: ResumeInput) {
    return this.platform.resume(id, input);
  }

  @CheckPolicies('manage', 'Platform')
  @HttpCode(200)
  @Post('farms/:id/events/:eventId/cancel')
  cancel(@Param('id', ParseUUIDPipe) id: string, @Param('eventId', ParseUUIDPipe) eventId: string, @Body(new ZodPipe(subscriptionReasonInput)) input: SubscriptionReasonInput) {
    return this.platform.cancel(id, eventId, input);
  }

  @CheckPolicies('manage', 'Platform')
  @Stateless()
  @Post('farms/:id/members/:userId/password-link')
  passwordLink(@Param('id', ParseUUIDPipe) id: string, @Param('userId', ParseUUIDPipe) userId: string) {
    return this.platform.passwordLink(id, userId);
  }

  @CheckPolicies('read', 'Platform')
  @Get('settings')
  settings() {
    return this.platform.settings();
  }

  @CheckPolicies('manage', 'Platform')
  @Put('settings')
  saveSettings(@Body(new ZodPipe(platformSettingsInput)) input: PlatformSettingsInput) {
    return this.platform.saveSettings(input);
  }
}

@Controller('subscription')
export class FarmSubscriptionController {
  constructor(private readonly platform: PlatformService) {}

  @CheckPolicies('read', 'Farm')
  @Get()
  page() {
    return this.platform.farmPage();
  }
}
