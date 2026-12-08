import { Body, Controller, Get, HttpCode, Param, Post, Put, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import { SITE_ICONS, SITE_THEMES, type SiteContent } from '@vidya/db';
import { ClientIp, CurrentUser, Public, Roles, type AuthUser } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { EnquirySchema as Enquiry, TcQuerySchema as TcQuery } from '@vidya/db/site-server';
import { SiteService } from './site.service';

const t = (max: number) => z.string().trim().max(max);
const img = z.string().max(40).nullable();
const Content = z.object({
  theme: z.enum(Object.keys(SITE_THEMES) as [keyof typeof SITE_THEMES]),
  logo: img,
  tagline: t(140),
  intro: t(600),
  heroImage: img,
  established: t(10),
  stats: z.array(z.object({ value: t(20), label: t(40) })).max(4),
  highlights: z.array(z.object({ icon: z.enum(SITE_ICONS), title: t(60), text: t(300) })).max(9),
  principal: z.object({ name: t(80), role: t(60), message: t(1500), photo: img }),
  about: z.object({ story: t(3000), vision: t(400), mission: t(600), image: img }),
  facilities: z.array(z.object({ title: t(60), text: t(300), image: img })).max(12),
  achievements: z.array(z.object({ year: t(10), title: t(100), text: t(300) })).max(20),
  admissions: z.object({ open: z.boolean(), session: t(20), classes: t(80), note: t(400), steps: z.array(t(160)).max(8), documents: z.array(t(160)).max(12), showFees: z.boolean() }),
  notices: z.array(z.object({ id: t(40), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date for every notice'), title: t(140).min(2, 'Every notice needs a title'), body: t(2000), important: z.boolean() })).max(50),
  gallery: z.array(z.object({ image: z.string().max(40), caption: t(120) })).max(120),
  contact: z.object({ phone: t(20), phone2: t(20), email: t(120), whatsapp: t(20), address: t(300), mapLink: z.union([z.literal(''), z.url().max(500).refine((u) => /^https:\/\//.test(u), 'Use an https:// link')]), timings: t(200) }),
  social: z.object({ facebook: z.union([z.literal(''), z.url().max(300)]), instagram: z.union([z.literal(''), z.url().max(300)]), youtube: z.union([z.literal(''), z.url().max(300)]) }),
});
const Upload = z.object({ dataUrl: z.string().max(2_100_000), width: z.number().int().min(1).max(4000), height: z.number().int().min(1).max(4000) });

// Public website: no login. Only what the school chose to show.
@Public()
@Controller('site')
export class SitePublicController {
  constructor(private site: SiteService) {}

  @Get() get() { return this.site.publicSite(); }

  @Get('img/:id')
  async image(@Param('id') id: string, @Res() res: Response) {
    const i = await this.site.image(id);
    res.setHeader('Content-Type', i.mime);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(Buffer.from(i.data));
  }

  @Post('enquiry') @HttpCode(200)
  enquiry(@ClientIp() ip: string | undefined, @Body(new ZodPipe(Enquiry)) b: z.infer<typeof Enquiry>) {
    return this.site.enquiry(ip ?? '?', b);
  }

  @Get('tc')
  tc(@ClientIp() ip: string | undefined, @Query(new ZodPipe(TcQuery)) q: z.infer<typeof TcQuery>) {
    return this.site.verifyTc(ip ?? '?', q.no, q.name);
  }
}

@Roles('ADMIN')
@Controller('site/admin')
export class SiteAdminController {
  constructor(private site: SiteService) {}

  @Get() get(@CurrentUser() me: AuthUser) { return this.site.adminGet(me); }
  @Put() save(@CurrentUser() me: AuthUser, @Body(new ZodPipe(z.object({ content: Content }))) b: { content: SiteContent }) { return this.site.adminSave(me, b.content); }
  @Post('images') upload(@CurrentUser() me: AuthUser, @Body(new ZodPipe(Upload)) b: z.infer<typeof Upload>) { return this.site.upload(me, b); }
}
