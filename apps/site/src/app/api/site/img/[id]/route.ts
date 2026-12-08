import { getSiteImage } from '@vidya/db/site-server';
import { db } from '@/lib/db';

// A school photo. Photo ids never change their picture, so browsers may keep them for a year.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const img = await getSiteImage(db, id);
  if (!img) return new Response('Photo not found', { status: 404 });
  return new Response(Buffer.from(img.data), {
    headers: { 'Content-Type': img.mime, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' },
  });
}
