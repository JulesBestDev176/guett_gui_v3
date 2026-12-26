import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { buyerInput, listingInput, listingStatusInput, listingStockInput, moveOrderInput, openShopInput, photoInput, updateListingInput, updateShopInput, zoneInput, type BuyerInput, type ListingInput, type ListingStatusInput, type ListingStockInput, type MoveOrderInput, type OpenShopInput, type PhotoInput, type UpdateListingInput, type UpdateShopInput, type ZoneInput } from '@guettgui/contracts';
import { Throttle } from '@nestjs/throttler';
import { CheckPolicies } from '../../../core/policies';
import { ZodPipe } from '../../../core/zod.pipe';
import { authLimit } from '../../identity/api/auth.controller';
import { BuyerService } from '../application/buyer.service';
import { MarketOrdersService } from '../application/market-orders.service';
import { SellerService } from '../application/seller.service';

/** Personne connectée, avec ou sans élevage. */
@Controller('market')
export class MarketAccountController {
  constructor(private readonly buyer: BuyerService, private readonly seller: SellerService) {}

  @CheckPolicies('read', 'Account')
  @Get('session')
  session() {
    return this.seller.session();
  }

  @CheckPolicies('read', 'Account')
  @Get('me')
  page() {
    return this.buyer.page();
  }

  @CheckPolicies('update', 'Account')
  @Patch('me')
  update(@Body(new ZodPipe(buyerInput)) input: BuyerInput) {
    return this.buyer.update(input);
  }

  @CheckPolicies('create', 'Account')
  @Post('shop')
  open(@Body(new ZodPipe(openShopInput)) input: OpenShopInput) {
    return this.seller.open(input);
  }
}

/** Boutique de l'élevage connecté. */
@Controller('market/shop')
export class MarketSellerController {
  constructor(private readonly seller: SellerService, private readonly orders: MarketOrdersService) {}

  @CheckPolicies('read', 'Market')
  @Get()
  shop() {
    return this.seller.shop();
  }

  @CheckPolicies('update', 'Market')
  @Patch()
  update(@Body(new ZodPipe(updateShopInput)) input: UpdateShopInput) {
    return this.seller.update(input);
  }

  @CheckPolicies('update', 'Market')
  @Post('zones')
  addZone(@Body(new ZodPipe(zoneInput)) input: ZoneInput) {
    return this.seller.addZone(input);
  }

  @CheckPolicies('update', 'Market')
  @HttpCode(200)
  @Post('zones/:id/remove')
  removeZone(@Param('id', ParseUUIDPipe) id: string) {
    return this.seller.removeZone(id);
  }

  @CheckPolicies('read', 'Market')
  @Get('listings')
  listings() {
    return this.seller.listings();
  }

  @CheckPolicies('create', 'Market')
  @Post('listings')
  createListing(@Body(new ZodPipe(listingInput)) input: ListingInput) {
    return this.seller.createListing(input);
  }

  @CheckPolicies('update', 'Market')
  @Patch('listings/:id')
  updateListing(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(updateListingInput)) input: UpdateListingInput) {
    return this.seller.updateListing(id, input);
  }

  @CheckPolicies('update', 'Market')
  @HttpCode(200)
  @Post('listings/:id/stock')
  stock(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(listingStockInput)) input: ListingStockInput) {
    return this.seller.moveStock(id, input.delta);
  }

  @CheckPolicies('update', 'Market')
  @HttpCode(200)
  @Post('listings/:id/status')
  status(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(listingStatusInput)) input: ListingStatusInput) {
    return this.seller.setStatus(id, input.status);
  }

  @CheckPolicies('create', 'Market')
  @Throttle({ auth: { limit: authLimit(40), ttl: 60_000 } })
  @Post('photos')
  photo(@Body(new ZodPipe(photoInput)) input: PhotoInput) {
    return this.seller.addPhoto(input);
  }

  @CheckPolicies('read', 'Market')
  @Get('suggestions')
  suggestions() {
    return this.seller.suggestions();
  }

  @CheckPolicies('read', 'Market')
  @Get('orders')
  list() {
    return this.orders.ofSeller();
  }

  @CheckPolicies('update', 'Market')
  @HttpCode(200)
  @Post('orders/:id/status')
  move(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(moveOrderInput)) input: MoveOrderInput) {
    return this.orders.move(id, input);
  }

  @CheckPolicies('read', 'Market')
  @Get('stats')
  stats() {
    return this.seller.stats();
  }

  @CheckPolicies('read', 'Market')
  @Get('customers')
  customers() {
    return this.seller.customers();
  }

  @CheckPolicies('read', 'Market')
  @Get('reviews')
  reviews() {
    return this.seller.reviews();
  }
}
