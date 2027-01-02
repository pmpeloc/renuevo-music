import Link from 'next/link';
import { Radio } from 'lucide-react';
import Button from '@/components/ui/Button';
import { multitrackHref } from '@/lib/chartLinks';
import type { Air } from '@/lib/live/air';
import { firstName } from '@/lib/utils';

/** En la lista del servicio: hay una transmisión, y cómo seguirla o terminarla. */
export default function AirNotice({ air: { live, mine }, onStop }: { air: Air; onStop: () => void }) {
  if (!live) return null;
  return (
    <div className='flex min-h-15 items-center justify-between gap-2 rounded-[18px] border border-tint-border bg-tint py-2 pr-2 pl-4'>
      <p role='status' className='flex min-w-0 items-center gap-2.5 text-[15px] leading-snug text-text'>
        <Radio size={20} aria-hidden='true' className='shrink-0 text-accent-text' />
        <span className='min-w-0'>{mine ? 'Estás transmitiendo a los demás' : `${firstName(live.name) || 'Alguien'} está transmitiendo «${live.title}»`}</span>
      </p>
      {mine ? (
        <Button variant='ghost' className='shrink-0' onClick={onStop}>
          Terminar
        </Button>
      ) : (
        <Link href={multitrackHref(live)} className='inline-flex h-11 shrink-0 items-center rounded-xl bg-button px-4 text-[15px] font-semibold text-white hover:brightness-110'>
          Seguir
        </Link>
      )}
    </div>
  );
}
