'use client';
import { useRef, useState, type ReactNode } from 'react';
import { SITE_ICONS, SITE_THEMES, type SiteContent } from '@vidya/db/site';
import { api, ApiError } from '@/lib/api';
import { useT } from '@/lib/i18n/client';
import { Banner, Button, Card, Field, Input, Select } from '@/components/ui';

type C = SiteContent;

// i18n-keys
const TABS = [
  { key: 'look', label: 'Look and home' },
  { key: 'about', label: 'About' },
  { key: 'admissions', label: 'Admissions' },
  { key: 'notices', label: 'Notices' },
  { key: 'gallery', label: 'Photos' },
  { key: 'contact', label: 'Contact' },
] as const;

type Tab = (typeof TABS)[number]['key'];

const ICON_LABEL: Record<string, string> = {
  book: 'Book', lab: 'Science lab', computer: 'Computer', sports: 'Sports', bus: 'Bus', music: 'Music',
  art: 'Art', library: 'Library', shield: 'Safety', star: 'Star', heart: 'Care', globe: 'World',
}; // i18n-keys


const area = 'min-h-24 w-full rounded-md border border-border-strong bg-raised px-3 py-2 text-[16px] text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand-soft';

/** Shrink a photo in the browser (max 1600 px, JPEG) so uploads stay small on school internet. */
async function shrink(file: File, max: number, keepPng: boolean): Promise<{ dataUrl: string; width: number; height: number }> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const width = Math.round(bmp.width * k), height = Math.round(bmp.height * k);
  const cv = document.createElement('canvas');
  cv.width = width; cv.height = height;
  const ctx = cv.getContext('2d')!;
  const png = keepPng && file.type === 'image/png';
  if (!png) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, width, height); }
  ctx.drawImage(bmp, 0, 0, width, height);
  let q = 0.85, dataUrl = cv.toDataURL(png ? 'image/png' : 'image/jpeg', q);
  while (!png && dataUrl.length > 1_900_000 && q > 0.4) { q -= 0.15; dataUrl = cv.toDataURL('image/jpeg', q); }
  return { dataUrl, width, height };
}

function useUpload() {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function upload(file: File, max = 1600, keepPng = false): Promise<string | null> {
    setErr(null);
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { setErr(t('Pick a JPG, PNG or WEBP photo.')); return null; }
    setBusy(true);
    try {
      const r = await api<{ id: string }>('/site/admin/images', { body: await shrink(file, max, keepPng) });
      return r.id;
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t('Could not upload the photo. Try again.'));
      return null;
    } finally { setBusy(false); }
  }
  return { upload, busy, err };
}

function PhotoPick({ label, value, onChange, max = 1600, keepPng = false, hint }: { label: string; value: string | null; onChange: (id: string | null) => void; max?: number; keepPng?: boolean; hint?: string }) {
  const t = useT();
  const ref = useRef<HTMLInputElement>(null);
  const { upload, busy, err } = useUpload();
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[14px] font-semibold">{label}</span>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex size-24 items-center justify-center overflow-hidden rounded-md border border-border bg-sunken">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {value ? <img src={`/api/site/img/${value}`} alt="" className="size-full object-cover" /> : <span className="text-[12px] text-muted">{t('No photo')}</span>}
        </div>
        <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { const id = await upload(f, max, keepPng); if (id) onChange(id); } }} />
        <Button type="button" variant="secondary" disabled={busy} onClick={() => ref.current?.click()}>{busy ? t('Uploading…') : value ? t('Change photo') : t('Upload photo')}</Button>
        {value && <Button type="button" variant="ghost" onClick={() => onChange(null)}>{t('Remove')}</Button>}
      </div>
      {hint && <span className="text-[13px] text-muted">{hint}</span>}
      {err && <span role="alert" className="text-[13px] font-semibold text-danger">! {err}</span>}
    </div>
  );
}

function Text({ label, value, onChange, max, hint, long, type }: { label: string; value: string; onChange: (v: string) => void; max: number; hint?: string; long?: boolean; type?: string }) {
  return (
    <Field label={label} hint={hint}>
      {long ? <textarea value={value} maxLength={max} rows={4} onChange={(e) => onChange(e.target.value)} className={area} />
        : <Input value={value} type={type} maxLength={max} onChange={(e) => onChange(e.target.value)} />}
    </Field>
  );
}

/** Add / remove / move rows of a list. */
function List<X>({ items, onChange, max, blank, add, render, title }: { items: X[]; onChange: (x: X[]) => void; max: number; blank: () => X; add: string; title: (x: X, i: number) => string; render: (x: X, set: (x: X) => void) => ReactNode }) {
  const t = useT();
  const move = (i: number, d: number) => { const a = [...items]; [a[i], a[i + d]] = [a[i + d], a[i]]; onChange(a); };
  return (
    <div className="flex flex-col gap-3">
      {items.map((x, i) => (
        <div key={i} className="rounded-md border border-border bg-surface p-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <b className="flex-1 truncate">{title(x, i)}</b>
            <Button type="button" variant="ghost" className="min-h-10 px-3" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t('Move up')}>↑</Button>
            <Button type="button" variant="ghost" className="min-h-10 px-3" disabled={i === items.length - 1} onClick={() => move(i, 1)} aria-label={t('Move down')}>↓</Button>
            <Button type="button" variant="danger" className="min-h-10 px-3" onClick={() => onChange(items.filter((_, j) => j !== i))}>{t('Remove')}</Button>
          </div>
          <div className="grid gap-3 md:grid-cols-2">{render(x, (nx) => onChange(items.map((y, j) => (j === i ? nx : y))))}</div>
        </div>
      ))}
      {items.length < max && <Button type="button" variant="secondary" className="self-start" onClick={() => onChange([...items, blank()])}>+ {add}</Button>}
    </div>
  );
}

const lines = (a: string[]) => a.join('\n');
const unlines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);

export function WebsiteEditor({ initial, saved, isSite }: { initial: C; saved: boolean; isSite: boolean }) {
  const t = useT();
  const [c, setC] = useState<C>(initial);
  const [tab, setTab] = useState<Tab>('look');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const [dirty, setDirty] = useState(false);
  const [isSaved, setSaved] = useState(saved);
  const gallery = useUpload();
  const galleryRef = useRef<HTMLInputElement>(null);

  const set = <K extends keyof C>(k: K, v: C[K]) => { setC((o) => ({ ...o, [k]: v })); setDirty(true); setMsg(null); };
  const sub = <K extends 'principal' | 'about' | 'admissions' | 'contact' | 'social'>(k: K, patch: Partial<C[K]>) => set(k, { ...c[k], ...patch });

  async function save() {
    setBusy(true); setMsg(null);
    try {
      await api('/site/admin', { method: 'PUT', body: { content: c } });
      setDirty(false); setSaved(true);
      setMsg({ tone: 'success', text: '✓ ' + t('Saved. The website now shows these changes.') });
    } catch (e) {
      const f = e instanceof ApiError ? e.fields[0] : undefined;
      setMsg({ tone: 'danger', text: '! ' + (f ? `${f.message} (${f.field})` : e instanceof Error ? e.message : t('Could not save. Try again.')) });
    } finally { setBusy(false); }
  }

  async function addPhotos(files: FileList) {
    const add: C['gallery'] = [];
    for (const f of [...files].slice(0, Math.max(0, 120 - c.gallery.length))) {
      const id = await gallery.upload(f);
      if (id) add.push({ image: id, caption: '' });
    }
    if (add.length) set('gallery', [...c.gallery, ...add]);
  }

  return (
    <div className="flex flex-col gap-4 pb-24">
      {!isSite && <Banner tone="warning">{t('This school is not the one shown on the public website. Set SITE_SCHOOL_ID on the server to show it.')}</Banner>}
      {!isSaved && <Banner tone="warning"><b>{t('This is sample text.')}</b> {t('Read every line and change it to match your school before telling parents about the website.')}</Banner>}

      <nav aria-label={t('Website sections')} className="flex gap-2 overflow-x-auto pb-1">
        {TABS.map((x) => (
          <button key={x.key} type="button" onClick={() => setTab(x.key)} aria-current={tab === x.key ? 'page' : undefined}
            className={`min-h-12 shrink-0 rounded-md border px-4 text-[15px] font-semibold ${tab === x.key ? 'border-brand bg-brand text-on-brand' : 'border-border-strong bg-raised text-ink hover:bg-sunken'}`}>{t(x.label)}</button>
        ))}
      </nav>

      {tab === 'look' && (
        <>
          <Card>
            <h2 className="m-0 mb-3 font-display text-[20px] font-semibold">{t('Colour')}</h2>
            <div className="flex flex-wrap gap-3" role="radiogroup" aria-label={t('Colour')}>
              {(Object.keys(SITE_THEMES) as (keyof typeof SITE_THEMES)[]).map((k) => (
                <button key={k} type="button" role="radio" aria-checked={c.theme === k} onClick={() => set('theme', k)}
                  className={`flex min-h-12 items-center gap-2 rounded-md border-2 bg-raised px-3 font-semibold ${c.theme === k ? 'border-ink' : 'border-border'}`}>
                  <span className="size-6 rounded-full" style={{ background: SITE_THEMES[k].brand }} />{t(SITE_THEMES[k].label)}{c.theme === k && ' ✓'}
                </button>
              ))}
            </div>
          </Card>
          <Card className="grid gap-4 md:grid-cols-2">
            <PhotoPick label={t('Logo')} value={c.logo} onChange={(v) => set('logo', v)} max={512} keepPng hint={t('Square, PNG works best.')} />
            <PhotoPick label={t('Main photo (top of home page)')} value={c.heroImage} onChange={(v) => set('heroImage', v)} hint={t('A wide photo of the building or students.')} />
            <Text label={t('Big heading')} value={c.tagline} max={140} onChange={(v) => set('tagline', v)} />
            <Text label={t('Year founded')} value={c.established} max={10} onChange={(v) => set('established', v)} hint={t('For example 1998. Leave empty to hide.')} />
            <div className="md:col-span-2"><Text long label={t('Short introduction')} value={c.intro} max={600} onChange={(v) => set('intro', v)} /></div>
          </Card>
          <Card>
            <h2 className="m-0 font-display text-[20px] font-semibold">{t('Numbers strip')}</h2>
            <p className="mt-1 text-[14px] text-muted">{t('Leave empty and the website shows classes, board and admission session from Vidya. Add only numbers you can prove.')}</p>
            <List items={c.stats} onChange={(v) => set('stats', v)} max={4} add={t('Add a number')} blank={() => ({ value: '', label: '' })} title={(x, i) => x.value || t('Number {n}', { n: i + 1 })}
              render={(x, s) => <><Text label={t('Number')} value={x.value} max={20} onChange={(v) => s({ ...x, value: v })} /><Text label={t('What it means')} value={x.label} max={40} onChange={(v) => s({ ...x, label: v })} /></>} />
          </Card>
          <Card>
            <h2 className="m-0 mb-3 font-display text-[20px] font-semibold">{t('Why parents choose us')}</h2>
            <List items={c.highlights} onChange={(v) => set('highlights', v)} max={9} add={t('Add a point')} blank={() => ({ icon: 'star' as const, title: '', text: '' })} title={(x, i) => x.title || t('Point {n}', { n: i + 1 })}
              render={(x, s) => <>
                <Text label={t('Title')} value={x.title} max={60} onChange={(v) => s({ ...x, title: v })} />
                <Field label={t('Icon')}><Select value={x.icon} onChange={(e) => s({ ...x, icon: e.target.value as typeof x.icon })}>{SITE_ICONS.map((i) => <option key={i} value={i}>{t(ICON_LABEL[i])}</option>)}</Select></Field>
                <div className="md:col-span-2"><Text long label={t('Text')} value={x.text} max={300} onChange={(v) => s({ ...x, text: v })} /></div>
              </>} />
          </Card>
          <Card>
            <h2 className="m-0 mb-3 font-display text-[20px] font-semibold">{t('Facilities')}</h2>
            <List items={c.facilities} onChange={(v) => set('facilities', v)} max={12} add={t('Add a facility')} blank={() => ({ title: '', text: '', image: null })} title={(x, i) => x.title || t('Facility {n}', { n: i + 1 })}
              render={(x, s) => <>
                <Text label={t('Title')} value={x.title} max={60} onChange={(v) => s({ ...x, title: v })} />
                <PhotoPick label={t('Photo')} value={x.image} onChange={(v) => s({ ...x, image: v })} />
                <div className="md:col-span-2"><Text long label={t('Text')} value={x.text} max={300} onChange={(v) => s({ ...x, text: v })} /></div>
              </>} />
          </Card>
          <Card>
            <h2 className="m-0 mb-3 font-display text-[20px] font-semibold">{t('Achievements')}</h2>
            <List items={c.achievements} onChange={(v) => set('achievements', v)} max={20} add={t('Add an achievement')} blank={() => ({ year: '', title: '', text: '' })} title={(x, i) => x.title || t('Achievement {n}', { n: i + 1 })}
              render={(x, s) => <>
                <Text label={t('Title')} value={x.title} max={100} onChange={(v) => s({ ...x, title: v })} />
                <Text label={t('Year')} value={x.year} max={10} onChange={(v) => s({ ...x, year: v })} />
                <div className="md:col-span-2"><Text long label={t('Text')} value={x.text} max={300} onChange={(v) => s({ ...x, text: v })} /></div>
              </>} />
          </Card>
        </>
      )}

      {tab === 'about' && (
        <>
          <Card className="grid gap-4 md:grid-cols-2">
            <div className="md:col-span-2"><Text long label={t('Our story')} value={c.about.story} max={3000} onChange={(v) => sub('about', { story: v })} hint={t('Leave an empty line between paragraphs.')} /></div>
            <Text long label={t('Vision')} value={c.about.vision} max={400} onChange={(v) => sub('about', { vision: v })} />
            <Text long label={t('Mission')} value={c.about.mission} max={600} onChange={(v) => sub('about', { mission: v })} />
            <PhotoPick label={t('Photo')} value={c.about.image} onChange={(v) => sub('about', { image: v })} />
          </Card>
          <Card className="grid gap-4 md:grid-cols-2">
            <h2 className="m-0 font-display text-[20px] font-semibold md:col-span-2">{t('Principal’s message')}</h2>
            <Text label={t('Name')} value={c.principal.name} max={80} onChange={(v) => sub('principal', { name: v })} />
            <Text label={t('Role')} value={c.principal.role} max={60} onChange={(v) => sub('principal', { role: v })} hint={t('For example Principal or Director')} />
            <div className="md:col-span-2"><Text long label={t('Message')} value={c.principal.message} max={1500} onChange={(v) => sub('principal', { message: v })} hint={t('Leave empty to hide this part.')} /></div>
            <PhotoPick label={t('Photo')} value={c.principal.photo} onChange={(v) => sub('principal', { photo: v })} />
          </Card>
        </>
      )}

      {tab === 'admissions' && (
        <Card className="grid gap-4 md:grid-cols-2">
          <label className="flex min-h-12 items-center gap-3 font-semibold md:col-span-2">
            <input type="checkbox" className="size-6" checked={c.admissions.open} onChange={(e) => sub('admissions', { open: e.target.checked })} />
            {t('Admissions are open (shows the top ribbon and the enquiry form)')}
          </label>
          <Text label={t('Session')} value={c.admissions.session} max={20} onChange={(v) => sub('admissions', { session: v })} hint={t('For example 2027-28')} />
          <Text label={t('Classes')} value={c.admissions.classes} max={80} onChange={(v) => sub('admissions', { classes: v })} hint={t('For example Nursery to Class 9')} />
          <div className="md:col-span-2"><Text long label={t('Note for parents')} value={c.admissions.note} max={400} onChange={(v) => sub('admissions', { note: v })} /></div>
          <Field label={t('Steps to apply')} hint={t('One step per line.')}><textarea className={area} rows={5} defaultValue={lines(c.admissions.steps)} onChange={(e) => sub('admissions', { steps: unlines(e.target.value).slice(0, 8) })} /></Field>
          <Field label={t('Documents to bring')} hint={t('One document per line.')}><textarea className={area} rows={5} defaultValue={lines(c.admissions.documents)} onChange={(e) => sub('admissions', { documents: unlines(e.target.value).slice(0, 12) })} /></Field>
          <label className="flex min-h-12 items-center gap-3 font-semibold md:col-span-2">
            <input type="checkbox" className="size-6" checked={c.admissions.showFees} onChange={(e) => sub('admissions', { showFees: e.target.checked })} />
            {t('Show the fee structure on the website (taken from Fees → Structure)')}
          </label>
          <p className="m-0 text-[14px] text-muted md:col-span-2">{t('Enquiries from the website arrive in Admissions with source “Website”.')}</p>
        </Card>
      )}

      {tab === 'notices' && (
        <Card>
          <p className="mt-0 text-[14px] text-muted">{t('Holidays, exam dates, meetings. Mark a notice important to keep it at the top.')}</p>
          <List items={c.notices} onChange={(v) => set('notices', v)} max={50} add={t('Add a notice')}
            blank={() => ({ id: Math.random().toString(36).slice(2, 10), date: new Date().toISOString().slice(0, 10), title: '', body: '', important: false })}
            title={(x, i) => x.title || t('Notice {n}', { n: i + 1 })}
            render={(x, s) => <>
              <Text label={t('Title')} value={x.title} max={140} onChange={(v) => s({ ...x, title: v })} />
              <Text label={t('Date')} type="date" value={x.date} max={10} onChange={(v) => s({ ...x, date: v })} />
              <div className="md:col-span-2"><Text long label={t('Details')} value={x.body} max={2000} onChange={(v) => s({ ...x, body: v })} /></div>
              <label className="flex min-h-12 items-center gap-3 font-semibold"><input type="checkbox" className="size-6" checked={x.important} onChange={(e) => s({ ...x, important: e.target.checked })} />{t('Important')}</label>
            </>} />
        </Card>
      )}

      {tab === 'gallery' && (
        <Card>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <input ref={galleryRef} type="file" multiple accept="image/jpeg,image/png,image/webp" hidden onChange={async (e) => { const f = e.target.files; if (f) await addPhotos(f); e.target.value = ''; }} />
            <Button type="button" disabled={gallery.busy || c.gallery.length >= 120} onClick={() => galleryRef.current?.click()}>{gallery.busy ? t('Uploading…') : t('+ Add photos')}</Button>
            <span className="text-[14px] text-muted">{t('{n} of 120 photos. Photos are made smaller before upload.', { n: c.gallery.length })}</span>
          </div>
          {gallery.err && <p role="alert" className="mt-0 font-semibold text-danger">! {gallery.err}</p>}
          <p className="mt-0 text-[14px] text-muted">{t('Use only photos the school has permission to share. Avoid close-up faces of children without their parents’ consent.')}</p>
          <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-3 lg:grid-cols-4">
            {c.gallery.map((g, i) => (
              <li key={g.image + i} className="overflow-hidden rounded-md border border-border bg-surface">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/site/img/${g.image}`} alt="" className="aspect-square w-full object-cover" />
                <div className="flex flex-col gap-2 p-2">
                  <Input aria-label={t('Caption')} placeholder={t('Caption')} value={g.caption} maxLength={120} onChange={(e) => set('gallery', c.gallery.map((y, j) => (j === i ? { ...y, caption: e.target.value } : y)))} />
                  <Button type="button" variant="danger" className="min-h-10" onClick={() => set('gallery', c.gallery.filter((_, j) => j !== i))}>{t('Remove')}</Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {tab === 'contact' && (
        <Card className="grid gap-4 md:grid-cols-2">
          <Text label={t('Phone')} value={c.contact.phone} max={20} onChange={(v) => sub('contact', { phone: v })} />
          <Text label={t('Other phone')} value={c.contact.phone2} max={20} onChange={(v) => sub('contact', { phone2: v })} />
          <Text label={t('WhatsApp number')} value={c.contact.whatsapp} max={20} onChange={(v) => sub('contact', { whatsapp: v })} hint={t('Leave empty to use the phone number.')} />
          <Text label={t('Email')} value={c.contact.email} max={120} onChange={(v) => sub('contact', { email: v })} />
          <div className="md:col-span-2"><Text long label={t('Address')} value={c.contact.address} max={300} onChange={(v) => sub('contact', { address: v })} /></div>
          <Text label={t('Office timings')} value={c.contact.timings} max={200} onChange={(v) => sub('contact', { timings: v })} />
          <Text label={t('Google Maps link')} value={c.contact.mapLink} max={500} onChange={(v) => sub('contact', { mapLink: v.trim() })} hint={t('In Google Maps tap Share and paste the link here.')} />
          <h2 className="m-0 mt-2 font-display text-[20px] font-semibold md:col-span-2">{t('Social media')}</h2>
          <Text label="Facebook" value={c.social.facebook} max={300} onChange={(v) => sub('social', { facebook: v.trim() })} />
          <Text label="Instagram" value={c.social.instagram} max={300} onChange={(v) => sub('social', { instagram: v.trim() })} />
          <Text label="YouTube" value={c.social.youtube} max={300} onChange={(v) => sub('social', { youtube: v.trim() })} />
        </Card>
      )}

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-raised/95 px-4 py-3 shadow-[0_-4px_16px_rgba(0,0,0,.08)] backdrop-blur lg:left-[240px]">
        <div className="mx-auto flex max-w-[1100px] flex-wrap items-center gap-3">
          <span className="flex-1 text-[14px]" role="status">
            {msg ? <span className={msg.tone === 'success' ? 'font-semibold text-success' : 'font-semibold text-danger'}>{msg.text}</span>
              : dirty ? <span className="text-muted">{t('You have changes that are not saved.')}</span> : null}
          </span>
          <Button type="button" onClick={save} disabled={busy || !dirty}>{busy ? t('Saving…') : t('Save website')}</Button>
        </div>
      </div>
    </div>
  );
}
