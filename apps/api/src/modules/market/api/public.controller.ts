import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Res } from '@nestjs/common';
import { adReportInput, contactInput, type AdReportData, type ContactInput } from '@guettgui/contracts';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { z } from 'zod';
import { Public } from '../../../core/policies';
import { ZodPipe } from '../../../core/zod.pipe';
import { authLimit } from '../../identity/api/auth.controller';
import { AdPhotosService } from '../application/ad-photos.service';
import { type AdQuery, CatalogService } from '../application/catalog.service';

const word = z.string().max(120).optional();
const adQuery = z.object({ q: word, category: word, region: word, max: word, sort: word, page: word });

/** Site d'annonces, sans compte (ADR 0016). Les chemins disent « listings » : un bloqueur de publicité coupe « /ads ». */
@Public()
@Controller('market')
export class MarketPublicController {
  constructor(private readonly catalog: CatalogService, private readonly photos: AdPhotosService) {}

  @Get('config')
  config() {
    return this.catalog.config();
  }

  @Get('listings')
  list(@Query(new ZodPipe(adQuery)) query: AdQuery) {
    return this.catalog.list(query);
  }

  @Get('listings/:id')
  one(@Param('id', ParseUUIDPipe) id: string) {
    return this.catalog.one(id);
  }

  @Throttle({ auth: { limit: authLimit(20), ttl: 60_000 } })
  @HttpCode(200)
  @Post('listings/:id/contact')
  contact(@Param('id', ParseUUIDPipe) id: string) {
    return this.catalog.contact(id);
  }

  @Throttle({ auth: { limit: authLimit(5), ttl: 60_000 } })
  @Post('listings/:id/report')
  report(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(adReportInput)) input: AdReportData) {
    return this.catalog.report(id, input);
  }

  @SkipThrottle({ default: true, auth: true })
  @Get('photos/:id')
  async photo(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response, @Query('size') size?: string) {
    const { mime, data } = await (size === 'small' ? this.photos.readSmall(id) : this.photos.read(id));
    // Une photo ne change jamais : une nouvelle version a un nouvel identifiant.
    res.set({ 'Content-Type': mime, 'Cache-Control': 'public, max-age=31536000, immutable' }).send(Buffer.from(data));
  }

  @Throttle({ auth: { limit: authLimit(5), ttl: 60_000 } })
  @Post('messages')
  message(@Body(new ZodPipe(contactInput)) input: ContactInput) {
    return this.catalog.message(input);
  }
}
