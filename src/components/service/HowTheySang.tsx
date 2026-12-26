'use client';
import { useEffect, useState } from 'react';
import KeyPicker from '@/components/songs/KeyPicker';
import Button from '@/components/ui/Button';
import Chip from '@/components/ui/Chip';
import KeyChip from '@/components/ui/KeyChip';
import Sheet from '@/components/ui/Sheet';
import { clearAnswer, loadLimits, loadServiceAnswers, saveAnswer } from '@/lib/melodyStore';
import { bothNames, keyName } from '@/lib/playView';
import { limitsText } from '@/lib/sing/congregationText';
import { heardIn, type Given } from '@/lib/sing/heard';
import type { VoiceRange } from '@/lib/voice/advice';
import type { MusicalKey, ServiceSong } from '@/types';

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

/**
 * Después del servicio: cómo cantó la gente cada canción. Es con lo que aprende la recomendación de tonos. Si no se puede leer, no aparece.
 * Sin tono en el servicio, se cuenta acá en cuál la cantaron: queda solo en la respuesta y el servicio no se toca.
 */
export default function HowTheySang({ songs, profileId }: { songs: ServiceSong[]; profileId: string }) {
  const [answers, setAnswers] = useState<Map<string, Given> | null>(null);
  // Elegidos en las que no tienen tono, todavía sin contestar: no se guardan.
  const [picked, setPicked] = useState<Map<string, MusicalKey>>(new Map());
  const [asking, setAsking] = useState<string | null>(null);
  const [limits, setLimits] = useState<VoiceRange | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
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

  const heard = (item: ServiceSong) => heardIn(item.key, answers.get(item.id), picked.get(item.id));
  // Si mientras tanto confirmaron el tono en el servicio, ya no hay qué preguntar.
  const open = songs.find(({ id, key }) => id === asking && !key);

  const remember = (item: ServiceSong, key: MusicalKey) => setPicked((picked) => new Map(picked).set(item.id, key));

  function pick(item: ServiceSong, key: MusicalKey) {
    setAsking(null);
    const { given } = heard(item);
    if (!given) remember(item, key);
    else if (given.key !== key) void give(item, { ...given, key });
  }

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
    setFailed(null);
    // Al borrar la respuesta, el tono queda a mano para contestar otra cosa.
    if (!next && before) remember(item, before.key);
    put(next);
    const done = await (next ? saveAnswer({ service_song_id: item.id, song_id: item.song_id, ...next }, profileId) : clearAnswer(item.id)).catch(() => false);
    setSaving(null);
    if (!done) {
      put(before);
      setFailed(item.id);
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
          const { key, given } = heard(item);
          const whyId = `sin-tono-${item.id}`;
          return (
            <li key={item.id} className='flex flex-col gap-2.5 border-t border-border py-3 first:border-t-0 last:pb-0'>
              <div className='flex flex-wrap items-center gap-x-2 gap-y-1'>
                <span className='min-w-0 flex-[1_1_10rem] truncate text-[15px] font-medium text-text'>{title}</span>
                {item.key ? (
                  <KeyChip value={item.key} />
                ) : (
                  <button
                    type='button'
                    onClick={() => setAsking(item.id)}
                    className='-mx-2 inline-flex min-h-11 max-w-full items-center gap-2 rounded-xl px-2 text-left text-[15px] font-medium text-accent-text transition-colors hover:bg-tint'>
                    {key ? (
                      <>
                        <KeyChip value={key} />
                        <span>
                          Cambiar<span className='sr-only'> el tono en que cantaron «{title}»</span>
                        </span>
                      </>
                    ) : (
                      <span>
                        ¿En qué tono la cantaron?<span className='sr-only'> «{title}»</span>
                      </span>
                    )}
                  </button>
                )}
              </div>
              <div role='group' aria-label={`Cómo cantó la gente «${title}»`} aria-describedby={key ? undefined : whyId} className='flex flex-wrap gap-2'>
                {ANSWERS.map(([answer, label]) => (
                  <Chip
                    key={answer}
                    pressed={given?.answer === answer}
                    disabled={!key || saving !== null}
                    onClick={() => key && void give(item, given?.answer === answer ? null : { key, answer, side: null })}>
                    {label}
                  </Chip>
                ))}
              </div>
              {!key && (
                <p id={whyId} className='text-[13px] text-muted'>
                  Primero elegí en qué tono la cantaron.
                </p>
              )}
              {given?.answer === 'hard' && (
                <div role='group' aria-label={`Por qué costó «${title}»`} className='flex flex-wrap items-center gap-2'>
                  {SIDES.map(([side, label]) => (
                    <Chip
                      key={side}
                      pressed={given.side === side}
                      disabled={saving !== null}
                      onClick={() => void give(item, { ...given, side: given.side === side ? null : side })}>
                      {label}
                    </Chip>
                  ))}
                </div>
              )}
              {/* En la canción que se tocó: al pie de una lista larga no se ve. */}
              {failed === item.id && (
                <p role='alert' className='text-sm text-danger'>
                  No se pudo guardar. Revisá la conexión y probá de nuevo.
                </p>
              )}
            </li>
          );
        })}
      </ul>
      <p role='status' className={learned ? 'mt-2 rounded-xl bg-tint p-3 text-[15px] text-accent-soft' : 'sr-only'}>
        {learned}
      </p>
      {open && (
        <HeardKeySheet
          title={open.song?.title ?? 'Canción'}
          value={heard(open).key}
          saving={saving !== null}
          onPick={(key) => pick(open, key)}
          onClose={() => setAsking(null)}
        />
      )}
    </section>
  );
}

type HeardKeySheetProps = {
  title: string;
  value: MusicalKey | null;
  saving: boolean;
  onPick: (key: MusicalKey) => void;
  onClose: () => void;
};

/** En qué tono la cantaron. No propone ninguno: si nadie lo sabe, no se contesta. */
function HeardKeySheet({ title, value, saving, onPick, onClose }: HeardKeySheetProps) {
  const [key, setKey] = useState<MusicalKey | null>(value);
  return (
    <Sheet
      open
      onClose={onClose}
      title={`¿En qué tono cantaron «${title}»?`}
      footer={
        <Button variant='primary' className='w-full' loading={saving} disabled={!key} onClick={() => key && onPick(key)}>
          {key ? `La cantaron en ${bothNames(key)}` : 'Elegí un tono'}
        </Button>
      }>
      <p className='mb-3 text-[15px] leading-relaxed text-muted'>Queda solo en esta respuesta: el tono del servicio no cambia. Si nadie se acuerda, dejala sin contestar.</p>
      <KeyPicker label='Tono' value={key} onChange={setKey} />
    </Sheet>
  );
}
