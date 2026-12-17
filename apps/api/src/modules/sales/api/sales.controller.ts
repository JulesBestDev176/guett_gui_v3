import { pageResult, pageWindow } from '../../../core/pagination';
import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import {
  ageBracketInput, cancelOrderInput, customerInput, deliveryInput, orderInput, paymentInput, priceInput, quickSaleInput,
  type AgeBracketInput, type CustomerInput, type DeliveryInput, type OrderInput, type PaymentInput, type PriceInput, type QuickSaleInput,
} from '@guettgui/contracts';
import { z } from 'zod';
import { CheckPolicies } from '../../../core/policies';
import { ZodPipe } from '../../../core/zod.pipe';
import { SalesService } from '../application/sales.service';

/** Corps sans schéma partagé dans libs/contracts (forme du mode démo). */
const cancelPaymentInput = z.object({ reason: z.string().trim().max(500).optional() }).strict();
const customerPatch = customerInput.partial();

@Controller()
export class SalesController {
  constructor(private readonly svc: SalesService) {}

  // ---------------- Clients ----------------
  @CheckPolicies('read', 'Sales')
  @Get('customers')
  customers(@Query('q') q?: string, @Query('page') page?: string, @Query('pageSize') pageSize?: string) {
    const window = pageWindow(page, pageSize);
    return pageResult(this.svc.customers(q, window), window);
  }

  @CheckPolicies('read', 'Sales')
  @Get('customers/:id')
  customer(@Param('id', ParseUUIDPipe) id: string, @Query('includeOrders') includeOrders?: string) {
    return this.svc.customer(id, includeOrders !== 'false');
  }

  @CheckPolicies('read', 'Sales')
  @Get('customers/:id/orders')
  customerOrders(@Param('id', ParseUUIDPipe) id: string, @Query('page') page?: string, @Query('pageSize') pageSize?: string) {
    const window = pageWindow(page, pageSize);
    return pageResult(this.svc.customerOrders(id, window), window);
  }

  @CheckPolicies('create', 'Sales')
  @Post('customers')
  createCustomer(@Body(new ZodPipe(customerInput)) i: CustomerInput) {
    return this.svc.createCustomer(i);
  }

  @CheckPolicies('update', 'Sales')
  @Patch('customers/:id')
  updateCustomer(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(customerPatch)) i: Partial<CustomerInput>) {
    return this.svc.updateCustomer(id, i);
  }

  // Irréversible : réservé à l'administrateur, comme l'effacement de données personnelles (PRIV).
  @CheckPolicies('manage', 'Farm')
  @Post('customers/:id/anonymize')
  anonymize(@Param('id', ParseUUIDPipe) id: string) {
    return this.svc.anonymize(id);
  }

  // ---------------- Prix et disponibilités ----------------
  @CheckPolicies('read', 'Sales')
  @Get('age-brackets')
  brackets() {
    return this.svc.brackets();
  }

  @Post('age-brackets')
  @CheckPolicies('manage', 'Referential')
  createAgeBracket(@Body(new ZodPipe(ageBracketInput)) i: AgeBracketInput) {
    return this.svc.createAgeBracket(i);
  }

  @Delete('age-brackets/:id')
  @HttpCode(204)
  @CheckPolicies('manage', 'Referential')
  deleteAgeBracket(@Param('id', ParseUUIDPipe) id: string) {
    return this.svc.deleteAgeBracket(id);
  }

  @CheckPolicies('read', 'Sales')
  @Get('prices')
  prices() {
    return this.svc.prices();
  }

  @Delete('prices/:id')
  @HttpCode(204)
  @CheckPolicies('manage', 'Sales')
  deletePrice(@Param('id', ParseUUIDPipe) id: string) {
    return this.svc.deletePrice(id);
  }

  @CheckPolicies('create', 'Sales')
  @Post('prices')
  createPrice(@Body(new ZodPipe(priceInput)) i: PriceInput) {
    return this.svc.createPrice(i);
  }

  @CheckPolicies('read', 'Sales')
  @Get('availability')
  availability(@Query('breedId') breedId?: string, @Query('date') date?: string) {
    return this.svc.availability(breedId && z.string().uuid().safeParse(breedId).success ? breedId : undefined, date);
  }

  @CheckPolicies('read', 'Sales')
  @Get('price')
  price(@Query('breedId') breedId?: string, @Query('product') product?: string, @Query('ageBracketId') ageBracketId?: string, @Query('date') date?: string) {
    const uuid = (v?: string) => (v && z.string().uuid().safeParse(v).success ? v : undefined);
    return this.svc.price({ breedId: uuid(breedId), product, ageBracketId: uuid(ageBracketId), date });
  }

  // ---------------- Commandes ----------------
  @CheckPolicies('read', 'Sales')
  @Get('orders')
  orders(@Query('status') status?: string, @Query('page') page?: string, @Query('pageSize') pageSize?: string) {
    const window = pageWindow(page, pageSize);
    return pageResult(this.svc.orders(status, window), window);
  }

  @CheckPolicies('read', 'Sales')
  @Get('orders/:id')
  order(@Param('id', ParseUUIDPipe) id: string) {
    return this.svc.order(id);
  }

  @CheckPolicies('create', 'Sales')
  @Post('orders')
  createOrder(@Body(new ZodPipe(orderInput)) i: OrderInput) {
    return this.svc.createOrder(i);
  }

  @CheckPolicies('update', 'Sales')
  @Post('orders/:id/payments')
  addPayment(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(paymentInput)) i: PaymentInput) {
    return this.svc.addPayment(id, i);
  }

  @CheckPolicies('update', 'Sales')
  @Post('orders/:id/deliveries')
  deliver(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(deliveryInput)) i: DeliveryInput) {
    return this.svc.deliver(id, i);
  }

  @CheckPolicies('cancel', 'Sales')
  @Post('orders/:id/cancel')
  cancelOrder(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(cancelOrderInput)) i: z.infer<typeof cancelOrderInput>) {
    return this.svc.cancelOrder(id, i);
  }

  @CheckPolicies('cancel', 'Sales')
  @Post('payments/:id/cancel')
  cancelPayment(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(cancelPaymentInput)) i: { reason?: string }) {
    return this.svc.cancelPayment(id, i.reason || null);
  }

  @CheckPolicies('create', 'Sales')
  @Post('quick-sales')
  quickSale(@Body(new ZodPipe(quickSaleInput)) i: QuickSaleInput) {
    return this.svc.quickSale(i);
  }
}
