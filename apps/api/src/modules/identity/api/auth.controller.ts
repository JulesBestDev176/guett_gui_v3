import { Body, Controller, Get, Headers, HttpCode, Param, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { acceptInvitationInput, forgotPasswordInput, loginInput, marketRegisterInput, phoneCodeInput, phoneResetInput, registerInput, resetPasswordInput, type AcceptInvitationInput, type ForgotPasswordInput, type LoginInput, type MarketRegisterInput, type PhoneCodeInput, type PhoneResetInput, type RegisterInput, type ResetPasswordInput } from '@guettgui/contracts';
import type { Request, Response } from 'express';
import { loadConfig } from '../../../config';
import { Public } from '../../../core/policies';
import { DomainError } from '../../../core/errors';
import { ZodPipe } from '../../../core/zod.pipe';
import { PhoneCodeService } from '../application/phone-code.service';
import { AuthService, type Session } from '../application/auth.service';

const COOKIE = 'gg_rt';

/** Le jeton de rafraîchissement ne quitte jamais le cookie httpOnly (SEC-3) ; le corps ne porte que le jeton d'accès. */

/** Limite par minute et par IP, ajustable pour les tests (AUTH_THROTTLE_FACTOR). */
export const authLimit = (n: number) => () => n * loadConfig().AUTH_THROTTLE_FACTOR;
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService, private readonly codes: PhoneCodeService) {}

  @Public()
  @Throttle({ auth: { limit: authLimit(10), ttl: 60_000 } })
  @Post('register')
  async register(@Body(new ZodPipe(registerInput)) input: RegisterInput, @Res({ passthrough: true }) res: Response) {
    return this.respond(res, await this.auth.register(input));
  }

  @Public()
  @Throttle({ auth: { limit: authLimit(10), ttl: 60_000 } })
  @HttpCode(200)
  @Post('login')
  async login(@Body(new ZodPipe(loginInput)) input: LoginInput, @Res({ passthrough: true }) res: Response) {
    return this.respond(res, await this.auth.login(input));
  }

  @Public()
  @HttpCode(200)
  @Post('refresh')
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(res, await this.auth.refresh(req.cookies?.[COOKIE] as string | undefined));
  }

  // Boutique en ligne (ADR 0015) : mêmes comptes et même cookie, un élevage n'est pas nécessaire.

  @Public()
  @Throttle({ auth: { limit: authLimit(10), ttl: 60_000 } })
  @Post('market/register')
  async marketRegister(@Body(new ZodPipe(marketRegisterInput)) input: MarketRegisterInput, @Res({ passthrough: true }) res: Response) {
    return this.respond(res, await this.auth.registerBuyer(input));
  }

  @Public()
  @Throttle({ auth: { limit: authLimit(10), ttl: 60_000 } })
  @HttpCode(200)
  @Post('market/login')
  async marketLogin(@Body(new ZodPipe(loginInput)) input: LoginInput, @Res({ passthrough: true }) res: Response) {
    return this.respond(res, await this.auth.marketLogin(input));
  }

  @Public()
  @Throttle({ auth: { limit: authLimit(5), ttl: 60_000 } })
  @HttpCode(200)
  @Post('market/phone-code')
  phoneCode(@Body(new ZodPipe(phoneCodeInput)) input: PhoneCodeInput) {
    return this.codes.send(input);
  }

  @Public()
  @Throttle({ auth: { limit: authLimit(10), ttl: 60_000 } })
  @HttpCode(200)
  @Post('market/reset-password')
  async phoneReset(@Body(new ZodPipe(phoneResetInput)) input: PhoneResetInput, @Res({ passthrough: true }) res: Response) {
    return this.respond(res, await this.auth.resetByPhone(input));
  }

  @Public()
  @HttpCode(200)
  @Post('market/refresh')
  async marketRefresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(res, await this.auth.refresh(req.cookies?.[COOKIE] as string | undefined, true));
  }

  @Public()
  @HttpCode(200)
  @Post('logout')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(req.cookies?.[COOKIE] as string | undefined);
    res.clearCookie(COOKIE, { path: '/api/v1/auth' });
    return null;
  }

  @Public()
  @Throttle({ auth: { limit: authLimit(5), ttl: 60_000 } })
  @HttpCode(200)
  @Post('forgot-password')
  forgot(@Body(new ZodPipe(forgotPasswordInput)) input: ForgotPasswordInput) {
    return this.auth.requestPasswordReset(input.email);
  }

  @Public()
  @Throttle({ auth: { limit: authLimit(5), ttl: 60_000 } })
  @HttpCode(200)
  @Post('reset-password')
  resetPassword(
    @Body(new ZodPipe(resetPasswordInput)) input: ResetPasswordInput,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    if (!idempotencyKey || idempotencyKey.length > 100) {
      throw new DomainError(400, 'VALIDATION_FAILED', 'En-tête Idempotency-Key manquant ou invalide');
    }
    return this.auth.resetPassword(input, idempotencyKey);
  }

  private respond(res: Response, s: Session): { accessToken: string } {
    return setSession(res, s);
  }
}

/** Lien d'invitation : consultable et acceptable sans session. */
@Controller('invitations')
export class InvitationLinkController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Get(':token')
  invitation(@Param('token') token: string) {
    return this.auth.invitationInfo(token);
  }

  @Public()
  @Throttle({ auth: { limit: authLimit(10), ttl: 60_000 } })
  @Post('accept')
  async accept(@Body(new ZodPipe(acceptInvitationInput)) input: AcceptInvitationInput, @Res({ passthrough: true }) res: Response) {
    return this.respond(res, await this.auth.acceptInvitation(input));
  }

  private respond(res: Response, s: Session): { accessToken: string } {
    return setSession(res, s);
  }
}

export function setSession(res: Response, s: Session): { accessToken: string } {
  res.cookie(COOKIE, s.refreshToken, { httpOnly: true, secure: loadConfig().NODE_ENV === 'production', sameSite: 'strict', path: '/api/v1/auth', expires: s.refreshExpiresAt });
  return { accessToken: s.accessToken };
}
