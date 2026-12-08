'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useT } from '@/lib/i18n/client';
import { Icon } from '../_c/icons';

type Item = { image: string; caption: string };

export function Gallery({ items }: { items: Item[] }) {
  const t = useT();
  const [open, setOpen] = useState<number | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);
  const go = useCallback((d: number) => setOpen((o) => (o === null ? o : (o + d + items.length) % items.length)), [items.length]);

  useEffect(() => {
    if (open === null) return;
    closeRef.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null);
      else if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
    };
    document.addEventListener('keydown', key);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = ''; };
  }, [open, go]);

  useEffect(() => {
    const m = /^#p(\d+)$/.exec(location.hash);
    if (m && +m[1] < items.length) setOpen(+m[1]);
  }, [items.length]);

  const close = () => { setOpen(null); lastFocus.current?.focus(); };
  const cur = open === null ? null : items[open];
  let touchX = 0;

  return (
    <>
      <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-3 lg:grid-cols-4">
        {items.map((g, i) => (
          <li key={i} id={`p${i}`}>
            <button type="button" onClick={(e) => { lastFocus.current = e.currentTarget; setOpen(i); }} className="group block w-full cursor-zoom-in overflow-hidden rounded-lg border-0 bg-sunken p-0 text-left">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/site/img/${g.image}`} alt={g.caption || t('School photo')} loading="lazy" decoding="async" className="aspect-square w-full object-cover transition-transform duration-300 group-hover:scale-105" />
              {g.caption && <span className="block truncate px-3 py-2 text-[14px] text-muted">{g.caption}</span>}
            </button>
          </li>
        ))}
      </ul>
      {cur && (
        <div role="dialog" aria-modal="true" aria-label={cur.caption || t('School photo')} className="fixed inset-0 z-50 flex flex-col bg-black/92 text-white"
          onClick={(e) => { if (e.target === e.currentTarget) close(); }}
          onTouchStart={(e) => { touchX = e.touches[0].clientX; }}
          onTouchEnd={(e) => { const dx = e.changedTouches[0].clientX - touchX; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); }}>
          <div className="flex items-center justify-between p-3">
            <span className="text-[15px] text-white/75">{t('{n} of {total}', { n: (open ?? 0) + 1, total: items.length })}</span>
            <button ref={closeRef} type="button" onClick={close} aria-label={t('Close')} className="flex size-12 cursor-pointer items-center justify-center rounded-full border-0 bg-white/10 text-white hover:bg-white/20"><Icon name="close" /></button>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center px-2" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/site/img/${cur.image}`} alt={cur.caption || t('School photo')} className="max-h-full max-w-full rounded-md object-contain" />
            {items.length > 1 && (
              <>
                <button type="button" onClick={() => go(-1)} aria-label={t('Previous photo')} className="absolute left-2 hidden size-12 rotate-180 cursor-pointer items-center justify-center rounded-full border-0 bg-white/10 text-white hover:bg-white/20 sm:flex"><Icon name="chev" /></button>
                <button type="button" onClick={() => go(1)} aria-label={t('Next photo')} className="absolute right-2 hidden size-12 cursor-pointer items-center justify-center rounded-full border-0 bg-white/10 text-white hover:bg-white/20 sm:flex"><Icon name="chev" /></button>
              </>
            )}
          </div>
          <p className="m-0 min-h-14 p-4 text-center text-[16px]">{cur.caption}</p>
        </div>
      )}
    </>
  );
}
