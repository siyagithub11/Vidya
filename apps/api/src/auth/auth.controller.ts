import { Body, Controller, Get, HttpCode, Patch, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import { ClientIp, CurrentUser, Public, type AuthUser } from '../common/decorators';
import { COOKIE } from '../common/auth.guard';
import { ZodPipe } from '../common/zod.pipe';
import { password, phone } from '../common/schemas';
import { AuthService } from './auth.service';

const lang = z.enum(['en', 'hi']);
// `lang` = the language the login page was in; it becomes the person's saved choice.
const LoginBody = z.object({ phone, password: z.string().min(1, 'Enter your password'), lang: lang.optional() });
const LangBody = z.object({ lang });
const PasswordBody = z.object({ current: z.string().min(1), next: password });

const cookieOpts = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: 12 * 60 * 60 * 1000,
};
// Screen language. Not secret, readable by the page, kept after logout so the login page stays in it.
export const LANG_COOKIE = 'vidya_lang';
const langOpts = { httpOnly: false, sameSite: 'lax' as const, secure: cookieOpts.secure, path: '/', maxAge: 365 * 24 * 60 * 60 * 1000 };

@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(
    @Body(new ZodPipe(LoginBody)) body: z.infer<typeof LoginBody>,
    @ClientIp() ip: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { token, user } = await this.auth.login(body.phone, body.password, ip, body.lang);
    res.cookie(COOKIE, token, cookieOpts);
    res.cookie(LANG_COOKIE, user.lang, langOpts);
    return { user };
  }

  @Public()
  @Post('logout')
  @HttpCode(200)
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(COOKIE, { path: '/' });
    return { ok: true };
  }

  @Get('me')
  me(@CurrentUser() me: AuthUser) {
    return this.auth.me(me.id, me.schoolId);
  }

  @Patch('lang')
  async setLang(@CurrentUser() me: AuthUser, @Body(new ZodPipe(LangBody)) body: z.infer<typeof LangBody>, @Res({ passthrough: true }) res: Response) {
    await this.auth.setLang(me.id, body.lang);
    res.cookie(LANG_COOKIE, body.lang, langOpts);
    return { lang: body.lang };
  }

  @Post('password')
  @HttpCode(200)
  changePassword(@CurrentUser() me: AuthUser, @Body(new ZodPipe(PasswordBody)) body: z.infer<typeof PasswordBody>) {
    return this.auth.changePassword(me.id, me.schoolId, body.current, body.next);
  }
}
