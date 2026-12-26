'use client';
import { useEffect, useState } from 'react';
import Chip from '@/components/ui/Chip';
import KeyChip from '@/components/ui/KeyChip';
import { clearAnswer, loadLimits, loadServiceAnswers, saveAnswer } from '@/lib/melodyStore';
import { keyName } from '@/lib/playView';
import { limitsText } from '@/lib/sing/congregationText';
import type { VoiceRange } from '@/lib/voice/advice';
import type { MusicalKey, ServiceSong, SongAnswer } from '@/types';

type Given = Pick<SongAnswer, 'key' | 'answer' | 'side'>;

const ANSWERS = [
  ['strong', 'Fuerte'],
  ['normal', 'Normal'],
  ['hard', 'Le costó'],
] as const;
const SIDES = [
  ['high', 'Quedó alta'],
  ['low', 'Quedó baja'],
] as const;

const latin = (key: MusicalKey) => keyName(key, 'latin');

/** Después del servicio: cómo cantó la gente cada canción. Es con lo que aprende la recomendación de tonos. Si no se puede leer, no aparece. */
export default function HowTheySang({ songs, profileId }: { songs: ServiceSong[]; profileId: string }) {
  const [answers, setAnswers] = useState<Map<string, Given> | null>(null);
  const [limits, setLimits] = useState<VoiceRange | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [learned, setLearned] = useState<string | null>(null);

  const ids = songs.map(({ id }) => id).join(',');
  useEffect(() => {
    if (!ids) return;
    let cancelled = false;
    Promise.all([loadServiceAnswers(ids.split(',')), loadLimits()]).then(
      ([answers, limits]) => {
        if (cancelled) return;
        setAnswers(answers);
        setLimits(limits);
      },
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, [ids]);

  if (!songs.length || !answers) return null;

  async function give(item: ServiceSong, next: Given | null) {
    const before = answers?.get(item.id);
    const put = (given: Given | null | undefined) =>
      setAnswers((answers) => {
        const changed = new Map(answers);
        if (given) changed.set(item.id, given);
        else changed.delete(item.id);
        return changed;
      });
    setSaving(item.id);
    setFailed(false);
    put(next);
    const done = await (next ? saveAnswer({ service_song_id: item.id, song_id: item.song_id, ...next }, profileId) : clearAnswer(item.id)).catch(() => false);
    setSaving(null);
    if (!done) {
      put(before);
      setFailed(true);
      return;
    }
    const now = await loadLimits().catch(() => null);
    if (!now) return;
    setLearned(limits && limitsText(limits, now, latin));
    setLimits(now);
  }

  return (
    <section aria-labelledby='como-canto-titulo' className='flex flex-col gap-1 rounded-[20px] border border-border bg-surface p-4'>
      <h2 id='como-canto-titulo' className='font-display text-base font-semibold text-text'>
        ¿Cómo cantó la gente?
      </h2>
      <p className='text-[13px] text-muted'>Contalo después del servicio: con esto la app aprende qué tonos le quedan mejor a la iglesia.</p>
      <ul>
        {songs.map((item) => {
          const title = item.song?.title ?? 'Canción';
          const key = item.key!;
          const found = answers.get(item.id);
          // Si después cambiaron el tono, lo que se contó era de otro.
          const given = found?.key === key ? found : null;
          return (
            <li key={item.id} className='flex flex-col gap-2.5 border-t border-border py-3 first:border-t-0 last:pb-0'>
              <div className='flex items-center gap-2'>
                <span className='min-w-0 flex-1 truncate text-[15px] font-medium text-text'>{title}</span>
                <KeyChip value={key} />
              </div>
              <div role='group' aria-label={`Cómo cantó la gente «${title}»`} className='flex flex-wrap gap-2'>
                {ANSWERS.map(([answer, label]) => (
                  <Chip
                    key={answer}
                    pressed={given?.answer === answer}
                    disabled={saving !== null}
                    onClick={() => void give(item, given?.answer === answer ? null : { key, answer, side: null })}>
                    {label}
                  </Chip>
                ))}
              </div>
              {given?.answer === 'hard' && (
                <div role='group' aria-label={`Por qué costó «${title}»`} className='flex flex-wrap items-center gap-2'>
                  {SIDES.map(([side, label]) => (
                    <Chip
                      key={side}
                      pressed={given.side === side}
                      disabled={saving !== null}
                      onClick={() => void give(item, { key, answer: 'hard', side: given.side === side ? null : side })}>
                      {label}
                    </Chip>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {failed && (
        <p role='alert' className='text-sm text-danger'>
          No se pudo guardar. Revisá la conexión y probá de nuevo.
        </p>
      )}
      <p role='status' className={learned ? 'mt-2 rounded-xl bg-tint p-3 text-[15px] text-accent-soft' : 'sr-only'}>
        {learned}
      </p>
    </section>
  );
}
