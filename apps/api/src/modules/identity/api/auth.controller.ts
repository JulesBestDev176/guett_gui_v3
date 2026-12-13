import { Body, Controller, Get, HttpCode, Param, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { acceptInvitationInput, loginInput, registerInput, type AcceptInvitationInput, type LoginInput, type RegisterInput } from '@guettgui/contracts';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { loadConfig } from '../../../config';
import { Public } from '../../../core/policies';
import { ZodPipe } from '../../../core/zod.pipe';
import { AuthService, type Session } from '../application/auth.service';

const COOKIE = 'gg_rt';
const forgotInput = z.object({ identifier: z.string().trim().min(3).max(120) }).strict();

/** Le jeton de rafraîchissement ne quitte jamais le cookie httpOnly (SEC-3) ; le corps ne porte que le jeton d'accès. */

/** Limite par minute et par IP, ajustable pour les tests (AUTH_THROTTLE_FACTOR). */
const authLimit = (n: number) => () => n * loadConfig().AUTH_THROTTLE_FACTOR;
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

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
  forgot(@Body(new ZodPipe(forgotInput)) input: z.infer<typeof forgotInput>) {
    return this.auth.forgotPassword(input.identifier);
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
