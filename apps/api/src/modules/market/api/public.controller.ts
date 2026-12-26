import { Body, Controller, Get, Headers, HttpCode, Param, ParseUUIDPipe, Post, Query, Res } from '@nestjs/common';
import { checkoutInput, contactInput, orderAccessInput, reviewInput, type CheckoutData, type ContactInput, type OrderAccessInput, type ReviewInput } from '@guettgui/contracts';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { z } from 'zod';
import { DomainError } from '../../../core/errors';
import { Public } from '../../../core/policies';
import { ZodPipe } from '../../../core/zod.pipe';
import { authLimit } from '../../identity/api/auth.controller';
import { CatalogService, type ListingQuery } from '../application/catalog.service';
import { MarketOrdersService } from '../application/market-orders.service';

const word = z.string().max(120).optional();
const listingQuery = z.object({ q: word, category: word, region: word, max: word, inStock: word, sort: word, page: word });
const shopQuery = z.object({ q: word, region: word, verified: word });
const idsInput = z.object({ ids: z.array(z.string().uuid()).max(200) }).strict();

/** Boutique en ligne, sans compte : catalogue, commande, suivi (ADR 0015). */
@Controller('market')
export class MarketPublicController {
  constructor(private readonly catalog: CatalogService, private readonly orders: MarketOrdersService) {}

  @Public()
  @Get('config')
  config() {
    return this.catalog.config();
  }

  @Public()
  @Get('listings')
  listings(@Query(new ZodPipe(listingQuery)) query: ListingQuery) {
    return this.catalog.listings(query);
  }

  @Public()
  @HttpCode(200)
  @Post('listings/by-id')
  byId(@Body(new ZodPipe(idsInput)) input: { ids: string[] }) {
    return this.catalog.listingsById(input.ids);
  }

  @Public()
  @Get('listings/:id')
  listing(@Param('id', ParseUUIDPipe) id: string) {
    return this.catalog.listing(id);
  }

  @Public()
  @Get('shops')
  shops(@Query(new ZodPipe(shopQuery)) query: { q?: string; region?: string; verified?: string }) {
    return this.catalog.shops(query);
  }

  @Public()
  @Get('shops/:slug')
  shop(@Param('slug') slug: string) {
    return this.catalog.shop(slug);
  }

  @Public()
  @SkipThrottle({ default: true, auth: true })
  @Get('photos/:id')
  async photo(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const { mime, data } = await this.catalog.photo(id);
    // Une photo ne change jamais : une nouvelle version a un nouvel identifiant.
    res.set({ 'Content-Type': mime, 'Cache-Control': 'public, max-age=31536000, immutable' }).send(Buffer.from(data));
  }

  @Public()
  @Throttle({ auth: { limit: authLimit(20), ttl: 60_000 } })
  @Post('orders')
  checkout(@Body(new ZodPipe(checkoutInput)) input: CheckoutData, @Headers('idempotency-key') key?: string) {
    if (!key || key.length < 16 || key.length > 100) throw new DomainError(400, 'VALIDATION_FAILED', 'En-tête Idempotency-Key manquant ou invalide');
    return this.orders.checkout(input, key);
  }

  @Public()
  @Throttle({ auth: { limit: authLimit(20), ttl: 60_000 } })
  @HttpCode(200)
  @Post('orders/lookup')
  lookup(@Body(new ZodPipe(orderAccessInput)) input: OrderAccessInput) {
    return this.orders.lookup(input);
  }

  @Public()
  @Throttle({ auth: { limit: authLimit(20), ttl: 60_000 } })
  @HttpCode(200)
  @Post('orders/cancel')
  cancel(@Body(new ZodPipe(orderAccessInput)) input: OrderAccessInput) {
    return this.orders.cancelByBuyer(input);
  }

  @Public()
  @Throttle({ auth: { limit: authLimit(20), ttl: 60_000 } })
  @HttpCode(200)
  @Post('orders/review')
  review(@Body(new ZodPipe(reviewInput)) input: ReviewInput) {
    return this.orders.review(input);
  }

  @Public()
  @Throttle({ auth: { limit: authLimit(5), ttl: 60_000 } })
  @Post('messages')
  contact(@Body(new ZodPipe(contactInput)) input: ContactInput) {
    return this.catalog.contact(input);
  }
}
