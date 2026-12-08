import { Fragment, type ReactNode } from 'react';

/** Puts JSX (bold names, links) into the {slots} of an already translated text. */
export function rich(text: string, slots: Record<string, ReactNode>): ReactNode {
  return text.split(/(\{\w+\})/).map((part, i) => {
    const k = /^\{(\w+)\}$/.exec(part)?.[1];
    return <Fragment key={i}>{k && k in slots ? slots[k] : part}</Fragment>;
  });
}
