import { BadRequestException, HttpException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, siteContent, siteImageIds, type SiteContent } from '@vidya/db';
import { createEnquiry, getPublicSite, getSiteImage, SiteError, siteSchool, verifyTc, type Enquiry } from '@vidya/db/site-server';

const DAY = 86_400_000;

/** Shared website errors → Nest HTTP errors with the same message. */
async function wrap<T>(f: () => Promise<T>): Promise<T> {
  try { return await f(); } catch (e) {
    if (e instanceof SiteError) throw new HttpException({ statusCode: e.status, message: e.message }, e.status);
    throw e;
  }
}
import type { AuthUser } from '../common/decorators';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SiteService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  private async school() {
    const s = await siteSchool(this.prisma);
    if (!s) throw new NotFoundException('No school yet');
    return s;
  }

  private async session(schoolId: string) {
    return this.prisma.academicSession.findFirst({ where: { schoolId, isCurrent: true } });
  }

  private content(s: Awaited<ReturnType<SiteService['school']>>, sessionName?: string): SiteContent {
    return siteContent(s.website, s, sessionName);
  }

  // ───────────── public (same code as the website app, apps/site) ─────────────

  async publicSite() {
    const d = await getPublicSite(this.prisma);
    if (!d) throw new NotFoundException('No school yet');
    return d;
  }

  async image(id: string) {
    const img = await getSiteImage(this.prisma, id);
    if (!img) throw new NotFoundException('Photo not found');
    return img;
  }

  enquiry(ip: string, d: Enquiry) { return wrap(() => createEnquiry(this.prisma, ip, d)); }

  verifyTc(ip: string, no: string, name: string) { return wrap(() => verifyTc(this.prisma, ip, no, name)); }

  // ───────────── owner / office ─────────────

  async adminGet(me: AuthUser) {
    const s = await this.prisma.school.findUniqueOrThrow({ where: { id: me.schoolId } });
    const session = await this.session(s.id);
    const images = await this.prisma.siteImage.findMany({ where: { schoolId: s.id }, orderBy: { createdAt: 'desc' }, select: { id: true, width: true, height: true } });
    const isSite = (await this.school().catch(() => null))?.id === s.id;
    return { content: this.content(s, session?.name), school: { name: s.name }, images, isSite, saved: s.website != null };
  }

  async adminSave(me: AuthUser, c: SiteContent) {
    const ids = new Set(siteImageIds(c));
    const known = await this.prisma.siteImage.findMany({ where: { schoolId: me.schoolId, id: { in: [...ids] } }, select: { id: true } });
    if (known.length !== ids.size) throw new BadRequestException('A photo is missing. Upload it again.');
    await this.prisma.$transaction(async (tx) => {
      await tx.school.update({ where: { id: me.schoolId }, data: { website: c as unknown as Prisma.InputJsonValue } });
      // Photos nobody uses any more (older than a day, so a photo being added right now stays).
      await tx.siteImage.deleteMany({ where: { schoolId: me.schoolId, id: { notIn: [...ids] }, createdAt: { lt: new Date(Date.now() - DAY) } } });
      await this.audit.log({ schoolId: me.schoolId, actorId: me.id, action: 'website.save', entity: 'School', entityId: me.schoolId, summary: `${me.name} changed the school website` }, tx);
    });
    return { ok: true };
  }

  async upload(me: AuthUser, d: { dataUrl: string; width: number; height: number }) {
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(d.dataUrl);
    if (!m) throw new BadRequestException('Use a JPG, PNG or WebP photo');
    const data = Buffer.from(m[2], 'base64');
    if (data.length > 1_500_000) throw new BadRequestException('This photo is too big. Use one under 1.5 MB.');
    const okSig = (m[1] === 'image/jpeg' && data[0] === 0xff && data[1] === 0xd8) || (m[1] === 'image/png' && data[0] === 0x89 && data[1] === 0x50) || (m[1] === 'image/webp' && data.subarray(8, 12).toString() === 'WEBP');
    if (!okSig) throw new BadRequestException('Use a JPG, PNG or WebP photo');
    const count = await this.prisma.siteImage.count({ where: { schoolId: me.schoolId } });
    if (count >= 200) throw new BadRequestException('The website can keep 200 photos. Remove some from the gallery first.');
    const img = await this.prisma.siteImage.create({ data: { schoolId: me.schoolId, mime: m[1], data, width: d.width, height: d.height }, select: { id: true } });
    return { id: img.id };
  }
}
