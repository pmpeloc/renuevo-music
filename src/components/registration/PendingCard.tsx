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
  const done = steps.filter((step) => step.done).length;

  return (
    <Link
      href='/perfil'
      className='flex items-center gap-3 rounded-[20px] border border-tint-border bg-tint p-4 transition-[filter] hover:brightness-110 lg:p-5'>
      <div className='flex min-w-0 flex-1 flex-col gap-1'>
        <div className='flex items-baseline justify-between gap-3'>
          <h2 className='font-display text-lg font-semibold text-text'>Lo que te falta</h2>
          <p className='shrink-0 text-sm text-accent-soft'>
            {done} de {steps.length}
          </p>
        </div>
        <p className='text-[15px] text-accent-soft'>{next}</p>
      </div>
      <ChevronRight size={22} aria-hidden='true' className='shrink-0 text-accent-soft' />
    </Link>
  );
}
