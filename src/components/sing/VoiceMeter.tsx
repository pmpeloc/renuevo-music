'use client';
import { useEffect, useRef } from 'react';

const BARS = 17;

/** Las barras se mueven con la voz: la última es la de ahora. Es un adorno, lo que pasa se dice en palabras. */
export default function VoiceMeter({ level }: { level: number }) {
  const bars = useRef<HTMLDivElement>(null);

  // `level` llega unas 10 veces por segundo: se corren las alturas sin volver a dibujar.
  useEffect(() => {
    const all = [...(bars.current?.children ?? [])] as HTMLElement[];
    all.forEach((bar, i) => {
      bar.style.height = all[i + 1] ? all[i + 1].style.height : `${10 + level * 90}%`;
    });
  });

  return (
    <div ref={bars} aria-hidden='true' className='flex h-12 items-center justify-center gap-[5px]'>
      {Array.from({ length: BARS }, (_, i) => (
        <i key={i} className='w-1.5 rounded bg-brand transition-[height] duration-100 motion-reduce:transition-none' style={{ height: '10%' }} />
      ))}
    </div>
  );
}
