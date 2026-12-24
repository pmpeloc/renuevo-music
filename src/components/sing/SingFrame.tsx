import type { ReactNode } from 'react';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import Skeleton from '@/components/ui/Skeleton';

/** La pantalla entera, sin el menú. Con el celular acostado se desplaza toda. */
export default function SingFrame({ children }: { children: ReactNode }) {
  return (
    <div className='fixed inset-0 overflow-y-auto bg-bg'>
      <main className='mx-auto flex h-full max-w-[560px] flex-col gap-3 px-4 pt-[max(8px,env(safe-area-inset-top))] *:last:pb-[max(16px,env(safe-area-inset-bottom))]'>
        <Link
          href='/cantar'
          className='-mb-2 -ml-2 inline-flex h-11 w-fit shrink-0 items-center gap-1 rounded-xl pr-3 pl-1 text-[15px] font-medium text-accent-text hover:text-accent-soft'>
          <ChevronLeft size={20} aria-hidden='true' />
          Elegir otra
        </Link>
        {children}
      </main>
    </div>
  );
}

export function SingLoading() {
  return (
    <div role='status' aria-label='Cargando la canción' className='flex flex-col gap-3'>
      <Skeleton className='h-8 w-56' />
      <Skeleton className='h-72 rounded-[14px]' />
      <Skeleton className='h-13' />
    </div>
  );
}
