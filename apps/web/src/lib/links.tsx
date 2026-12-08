import Link from 'next/link';
import type { ComponentProps } from 'react';

/** A link that looks like a button. Use for navigation; use <Button> for actions. */
export function LinkButton({ variant = 'secondary', className = '', ...p }: ComponentProps<typeof Link> & { variant?: 'primary' | 'secondary' }) {
  const v =
    variant === 'primary'
      ? 'bg-brand text-on-brand hover:bg-brand-hover hover:text-on-brand'
      : 'bg-raised text-brand border border-border-strong hover:bg-brand-soft';
  return <Link {...p} className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-md px-5 text-[15px] font-semibold no-underline ${v} ${className}`} />;
}
