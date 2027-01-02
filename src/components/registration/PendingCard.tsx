'use client';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { useRegistration } from '@/hooks/useRegistration';
import { nextText } from '@/lib/registrationText';
import type { Profile } from '@/types';

/** En Inicio, hasta completarlo. Si no se pudo leer, no dice nada: la lista entera está en Perfil. */
export default function PendingCard({ profile }: { profile: Profile }) {
  const { steps } = useRegistration(profile);
  const next = steps && nextText(steps);
  if (!next) return null;

  return (
    <Link
      href='/perfil'
      className='flex min-h-11 items-center gap-2 rounded-xl border border-tint-border bg-tint pr-2.5 pl-3.5 text-[15px] text-accent-soft transition-[filter] hover:brightness-110'>
      <span className='min-w-0 flex-1 truncate'>{next}</span>
      <ChevronRight size={20} aria-hidden='true' className='shrink-0' />
    </Link>
  );
}
