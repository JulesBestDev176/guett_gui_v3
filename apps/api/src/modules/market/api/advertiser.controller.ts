import { Body, Controller, Get, Headers, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { adAccessInput, adCodeInput, adDecisionInput, adInput, extendAdInput, photoInput, updateAdInput, type AdAccessInput, type AdCodeInput, type AdDecisionInput, type AdInput, type ExtendAdInput, type PhotoInput, type UpdateAdInput } from '@guettgui/contracts';
import { Throttle } from '@nestjs/throttler';
import { DomainError } from '../../../core/errors';
import { Public } from '../../../core/policies';
import { ZodPipe } from '../../../core/zod.pipe';
import { authLimit } from '../../identity/api/auth.controller';
import { AdAccessService } from '../application/ad-access.service';
import { AdsService } from '../application/ads.service';

const TOKEN = 'x-advertiser-token';
/** L'intercepteur global ne couvre que les comptes : ici la clé est gardée avec l'annonce (C-A-4). */
function requestKey(key: string | undefined): string {
  if (!key || key.length < 16 || key.length > 100) throw new DomainError(400, 'VALIDATION_FAILED', 'En-tête Idempotency-Key manquant ou invalide');
  return key;
}

/** Annonceur sans compte : `@Public` pour la session, mais chaque route exige le jeton obtenu avec son numéro (R-PA-1). */
@Public()
@Controller('market')
export class AdvertiserController {
  constructor(private readonly access: AdAccessService, private readonly ads: AdsService) {}

  @Throttle({ auth: { limit: authLimit(5), ttl: 60_000 } })
  @HttpCode(200)
  @Post('access/code')
  code(@Body(new ZodPipe(adCodeInput)) input: AdCodeInput) {
    return this.access.send(input.phone);
  }

  @Throttle({ auth: { limit: authLimit(10), ttl: 60_000 } })
  @HttpCode(200)
  @Post('access')
  open(@Body(new ZodPipe(adAccessInput)) input: AdAccessInput) {
    return this.access.open(input.phone, input.code);
  }

  @Get('my-listings')
  async mine(@Headers(TOKEN) token?: string) {
    return this.ads.mine(await this.access.read(token));
  }

  @Throttle({ auth: { limit: authLimit(20), ttl: 60_000 } })
  @Post('my-listings')
  async create(@Body(new ZodPipe(adInput)) input: AdInput, @Headers(TOKEN) token?: string, @Headers('idempotency-key') key?: string) {
    return this.ads.create(await this.access.read(token, false), input, requestKey(key));
  }

  @Throttle({ auth: { limit: authLimit(40), ttl: 60_000 } })
  @Post('my-listings/photos')
  async photo(@Body(new ZodPipe(photoInput)) input: PhotoInput, @Headers(TOKEN) token?: string) {
    return this.ads.addPhoto(await this.access.read(token, false), input);
  }

  @Patch('my-listings/:id')
  async update(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(updateAdInput)) input: UpdateAdInput, @Headers(TOKEN) token?: string) {
    return this.ads.update(await this.access.read(token), id, input);
  }

  @HttpCode(200)
  @Post('my-listings/:id/decision')
  async decide(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(adDecisionInput)) input: AdDecisionInput, @Headers(TOKEN) token?: string) {
    return this.ads.decide(await this.access.read(token), id, input);
  }

  @HttpCode(200)
  @Post('my-listings/:id/extend')
  async extend(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(extendAdInput)) input: ExtendAdInput, @Headers(TOKEN) token?: string, @Headers('idempotency-key') key?: string) {
    return this.ads.extend(await this.access.read(token), id, input, requestKey(key));
  }
}
