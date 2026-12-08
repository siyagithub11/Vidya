import { img } from '@/lib/site';
import { Icon, type IconName } from './icons';

/**
 * A school photo, or (until the school uploads one) a calm brand-coloured panel with an icon,
 * so the page never shows a broken or fake picture.
 */
export function Photo({ id, alt, icon = 'school', className = '', ratio = 'aspect-[4/3]', priority }: { id: string | null | undefined; alt: string; icon?: IconName; className?: string; ratio?: string; priority?: boolean }) {
  if (id) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={img(id)} alt={alt} loading={priority ? 'eager' : 'lazy'} decoding="async" className={`${ratio} w-full object-cover ${className}`} />;
  }
  return (
    <div role="img" aria-label={alt} className={`${ratio} relative flex w-full items-center justify-center overflow-hidden bg-brand ${className}`}
      style={{ backgroundImage: 'radial-gradient(circle at 20% 20%, rgba(255,255,255,.16) 0 2px, transparent 3px), radial-gradient(circle at 70% 60%, rgba(255,255,255,.10) 0 2px, transparent 3px), linear-gradient(135deg, var(--brand), var(--site-deep))', backgroundSize: '28px 28px, 36px 36px, cover' }}>
      <span className="flex size-20 items-center justify-center rounded-full bg-white/12 text-white/85 ring-1 ring-white/20">
        <Icon name={icon} size={40} />
      </span>
    </div>
  );
}
