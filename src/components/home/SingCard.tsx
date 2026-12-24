import Link from 'next/link';
import { ChevronRight } from 'lucide-react';

export default function SingCard() {
  return (
    <Link
      href='/cantar'
      className='flex items-center gap-3 rounded-[20px] border border-border bg-surface p-4 transition-colors hover:bg-surface-2 lg:p-5'>
      <div className='flex min-w-0 flex-1 flex-col gap-1'>
        <div className='flex flex-wrap items-center gap-x-2 gap-y-1'>
          <h2 className='font-display text-lg font-semibold text-text'>Cantar con el piano</h2>
          <span className='rounded-lg border border-border-strong px-2 text-[13px] leading-[22px] font-semibold text-muted'>
            En prueba
          </span>
        </div>
        <p className='text-[15px] text-muted'>Elegí una canción y encontrá tu tono</p>
      </div>
      <ChevronRight size={22} aria-hidden='true' className='shrink-0 text-muted' />
    </Link>
  );
}
