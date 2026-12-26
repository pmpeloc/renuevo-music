'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { loadLearning, loadLimits, type Learning } from '@/lib/melodyStore';
import { keyName } from '@/lib/playView';
import { reachText } from '@/lib/sing/congregationText';
import type { VoiceRange } from '@/lib/voice/advice';
import type { MusicalKey } from '@/types';

/** Cuántas se ofrecen por vez: al guardar una, aparece la siguiente. */
const NEXT = 3;
const latin = (key: MusicalKey) => keyName(key, 'latin');

/** Qué sabe la app de cómo canta la congregación, y qué canciones conviene cantar primero. Si no se puede leer, no aparece. */
export default function ChurchVoice({ hrefFor }: { hrefFor: (songId: string) => string }) {
  const [known, setKnown] = useState<{ limits: VoiceRange; songs: Learning } | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([loadLimits(), loadLearning()]).then(
      ([limits, songs]) => {
        if (!cancelled) setKnown({ limits, songs });
      },
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, []);

  if (!known) return null;
  const { limits, songs } = known;

  return (
    <section aria-labelledby='voz-iglesia-titulo' className='flex flex-col gap-3 rounded-[18px] border border-border bg-surface p-4'>
      <h2 id='voz-iglesia-titulo' className='font-display text-lg font-semibold text-text'>
        La voz de la iglesia
      </h2>
      <p className='text-[15px] text-muted'>{reachText(limits, latin)}</p>
      {songs.most > 0 && (
        <p className='text-[15px] text-text'>
          {songs.missing.length
            ? `Conozco la melodía de ${songs.known} de las ${songs.most} canciones que más usan. Cantá estas y ya puedo recomendar un tono:`
            : `Ya conozco la melodía de las ${songs.most} canciones que más usan.`}
        </p>
      )}
      {songs.missing.length > 0 && (
        <ul className='overflow-hidden rounded-xl border border-border'>
          {songs.missing.slice(0, NEXT).map(({ id, title }) => (
            <li key={id} className='border-t border-border first:border-t-0'>
              <Link href={hrefFor(id)} className='flex min-h-12 items-center gap-3 px-3.5 py-2 transition-colors hover:bg-surface-2'>
                <span className='min-w-0 flex-1 truncate text-[15px] font-medium text-text'>{title}</span>
                <ChevronRight size={20} aria-hidden='true' className='shrink-0 text-muted' />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
