import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import { Public } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { password, phone } from '../common/schemas';
import { LANG_COOKIE } from '../auth/auth.controller';
import { AllowTempPassword, CurrentParent, PARENT_COOKIE, ParentGuard, type ParentUser } from './parent.guard';
import { ParentService } from './parent.service';

const lang = z.enum(['en', 'hi']);
const LoginBody = z.object({ phone, password: z.string().min(1, 'Enter your password'), lang: lang.optional() });
const PasswordBody = z.object({ current: z.string().min(1, 'Enter your password'), next: password });
const secure = process.env.NODE_ENV === 'production';
const cookieOpts = { httpOnly: true, sameSite: 'lax' as const, secure, path: '/', maxAge: 30 * 24 * 60 * 60 * 1000 };
const langOpts = { httpOnly: false, sameSite: 'lax' as const, secure, path: '/', maxAge: 365 * 24 * 60 * 60 * 1000 };

// The parent app. @Public() skips the staff guard; ParentGuard checks the parent cookie instead.
@Public()
@Controller('parent')
export class ParentController {
  constructor(private parents: ParentService) {}

  @Post('login')
  @HttpCode(200)
  async login(@Body(new ZodPipe(LoginBody)) b: z.infer<typeof LoginBody>, @Res({ passthrough: true }) res: Response) {
    const r = await this.parents.login(b.phone, b.password, b.lang);
    res.cookie(PARENT_COOKIE, r.token, cookieOpts);
    res.cookie(LANG_COOKIE, r.lang, langOpts);
    return { mustChange: r.mustChange };
  }

  @Post('logout')
  @HttpCode(200)
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(PARENT_COOKIE, { path: '/' });
    return { ok: true };
  }

  @UseGuards(ParentGuard) @AllowTempPassword()
  @Get('me')
  me(@CurrentParent() p: ParentUser) { return this.parents.me(p); }

  @UseGuards(ParentGuard) @AllowTempPassword()
  @Post('password')
  @HttpCode(200)
  password(@CurrentParent() p: ParentUser, @Body(new ZodPipe(PasswordBody)) b: z.infer<typeof PasswordBody>) { return this.parents.changePassword(p, b.current, b.next); }

  @UseGuards(ParentGuard) @AllowTempPassword()
  @Patch('lang')
  async setLang(@CurrentParent() p: ParentUser, @Body(new ZodPipe(z.object({ lang }))) b: { lang: 'en' | 'hi' }, @Res({ passthrough: true }) res: Response) {
    await this.parents.setLang(p, b.lang);
    res.cookie(LANG_COOKIE, b.lang, langOpts);
    return { lang: b.lang };
  }

  @UseGuards(ParentGuard)
  @Get('children/:id')
  child(@CurrentParent() p: ParentUser, @Param('id') id: string, @Query('month') month?: string) { return this.parents.child(p, id, month); }

  @UseGuards(ParentGuard)
  @Get('receipts/:id')
  receipt(@CurrentParent() p: ParentUser, @Param('id') id: string) { return this.parents.receipt(p, id); }
}
