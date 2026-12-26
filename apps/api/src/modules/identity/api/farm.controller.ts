import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { changeRoleInput, inviteInput, updateFarmInput, type ChangeRoleInput, type InviteInput, type UpdateFarmInput } from '@guettgui/contracts';
import { AllowWhenInactive, CheckPolicies, Public } from '../../../core/policies';
import { PrismaService } from '../../../core/prisma.service';
import { Context } from '../../../core/context';
import { ZodPipe } from '../../../core/zod.pipe';
import { FarmService } from '../application/farm.service';

@Controller()
export class FarmController {
  constructor(private readonly farm: FarmService, private readonly prisma: PrismaService) {}

  @CheckPolicies('read', 'Farm')
  @Get('me')
  me() {
    return this.farm.me();
  }

  @CheckPolicies('read', 'Farm')
  @Get('farm')
  get() {
    return this.farm.get();
  }

  @CheckPolicies('update', 'Farm')
  @Patch('farm')
  update(@Body(new ZodPipe(updateFarmInput)) input: UpdateFarmInput) {
    return this.farm.update(input);
  }

  @CheckPolicies('read', 'Membership')
  @Get('members')
  members() {
    return this.farm.members();
  }

  @CheckPolicies('manage', 'Membership')
  @Patch('members/:id')
  changeRole(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(changeRoleInput)) input: ChangeRoleInput) {
    return this.farm.changeRole(id, input);
  }

  @CheckPolicies('manage', 'Membership')
  @AllowWhenInactive()
  @Post('members/:id/disable')
  toggle(@Param('id', ParseUUIDPipe) id: string) {
    return this.farm.toggle(id);
  }

  @CheckPolicies('manage', 'Membership')
  @Get('invitations')
  invitations() {
    return this.farm.invitations();
  }

  @CheckPolicies('manage', 'Membership')
  @Post('invitations')
  invite(@Body(new ZodPipe(inviteInput)) input: InviteInput) {
    return this.farm.invite(input);
  }

  @CheckPolicies('read', 'Farm')
  @Get('payment-methods')
  async paymentMethods() {
    const rows = await this.prisma.paymentMethod.findMany({ where: { farmId: Context.farmId() }, orderBy: { sort: 'asc' } });
    return rows.map((p) => ({ id: p.id, code: p.code, label: p.label, requiresReference: p.requiresReference, active: p.active }));
  }

  @CheckPolicies('read', 'Farm')
  @Get('customer-channels')
  async channels() {
    const rows = await this.prisma.customerChannel.findMany({ where: { farmId: Context.farmId() }, orderBy: { createdAt: 'asc' } });
    return rows.map((c) => ({ id: c.id, code: c.code, label: c.label, active: c.active }));
  }

  /** Profils pays : pré-remplissent devise, fuseau, langue et paiements à l'inscription (ADR 0012). */
  @Public()
  @Get('countries')
  async countries() {
    const [rows, currencies] = await Promise.all([this.prisma.countryProfile.findMany({ orderBy: { name: 'asc' } }), this.prisma.currency.findMany()]);
    const byCode = new Map(currencies.map((c) => [c.code, c]));
    return rows.map((c) => {
      const cur = byCode.get(c.defaultCurrency);
      return { countryCode: c.countryCode, name: c.name, currency: { code: c.defaultCurrency, minorUnits: cur?.minorUnits ?? 2, displaySymbol: cur?.displaySymbol ?? c.defaultCurrency }, locale: c.defaultLocale, timezone: c.defaultTimezone, language: c.defaultLanguage, phoneExample: c.phoneExample };
    });
  }
}
