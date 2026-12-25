'use client';
import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { RotateCw, Send } from 'lucide-react';
import AppShell from '@/components/AppShell';
import CategoryPicker from '@/components/CategoryPicker';
import AudioRecorder from '@/components/listen/AudioRecorder';
import Button from '@/components/ui/Button';
import Choice from '@/components/ui/Choice';
import PageHeader from '@/components/ui/PageHeader';
import { lightAudio, listenLink, listenStatus, loadListens, retryListen, sendListen, type ListenJob } from '@/lib/listen';
import { getActiveProfileId } from '@/lib/utils';
import type { SongCategory } from '@/types';

type Way = 'record' | 'file' | 'link';
const WAYS = [
  ['record', 'Grabar'],
  ['file', 'Subir audio o video'],
  ['link', 'Link de YouTube'],
] as const;
/** Los que dicen que se puede: en los demás el audio no sirve y ya se borró. */
const RETRY = /reintentar|más tarde/;
const FIELD =
  'input-ring h-12 w-full rounded-xl border border-field-border bg-bg px-3.5 text-text placeholder:text-muted disabled:opacity-50';
const LABEL = 'mb-1.5 block text-sm font-semibold text-text';
const ACTION =
  'inline-flex h-11 items-center justify-center rounded-xl border border-border-strong px-4 text-[15px] font-semibold text-text hover:bg-surface-2';

export default function EscucharPage() {
  return (
    <AppShell>
      <EscucharScreen />
    </AppShell>
  );
}

function EscucharScreen() {
  const titleId = useId();
  const fromId = useId();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<SongCategory | null>(null);
  const [way, setWay] = useState<Way>('record');
  const [audio, setAudio] = useState<Blob | null>(null);
  const [link, setLink] = useState('');
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  const [round, setRound] = useState(0);
  const [jobs, setJobs] = useState<ListenJob[] | null>(null);
  const [now, setNow] = useState(0);
  const preview = useMemo(() => (way === 'record' && audio ? URL.createObjectURL(audio) : null), [way, audio]);
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  // Se relee cada tanto mientras la pantalla está a la vista: el trabajo tarda minutos.
  useEffect(() => {
    let cancelled = false;
    async function read() {
      if (document.visibilityState === 'hidden') return;
      const read = await loadListens();
      if (cancelled) return;
      if (read) setJobs(read);
      setNow(Date.now());
    }
    void read();
    const timer = setInterval(read, 8000);
    document.addEventListener('visibilitychange', read);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', read);
    };
  }, [round]);

  async function retry(id: string) {
    if (await retryListen(id).catch(() => false)) setRound((n) => n + 1);
    else setMessage({ text: 'No se pudo reintentar. Revisá la conexión.', bad: true });
  }

  function pick(next: Way) {
    setWay(next);
    setAudio(null);
    setMessage(null);
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    const missing = !title.trim()
      ? 'Ponele un nombre a la canción.'
      : !category
        ? 'Elegí si es alabanza o adoración.'
        : way === 'link'
          ? !listenLink(link) && 'Ese link no es de un video de YouTube.'
          : !audio && (way === 'record' ? 'Primero grabá la canción.' : 'Elegí el audio o el video.');
    if (missing || !category) {
      setMessage({ text: missing || '', bad: true });
      return;
    }
    setSending(true);
    setMessage(null);
    let from: Blob | string;
    try {
      from = way === 'link' ? listenLink(link)! : await lightAudio(audio!);
    } catch {
      setSending(false);
      setMessage({ text: 'El archivo es muy pesado para este celular. Probá con uno más corto o con solo el audio.', bad: true });
      return;
    }
    const sent = await sendListen({ title, category, from, profileId: getActiveProfileId() }).catch(() => false);
    setSending(false);
    if (!sent) {
      setMessage({ text: 'No se pudo enviar. Lo que cargaste sigue acá: revisá la conexión y probá de nuevo.', bad: true });
      return;
    }
    setTitle('');
    setCategory(null);
    setAudio(null);
    setLink('');
    setMessage({ text: 'Enviada. Podés cerrar la app: va a aparecer acá abajo cuando esté.', bad: false });
    setRound((n) => n + 1);
  }

  return (
    <div className='h-full overflow-y-auto'>
      <div className='mx-auto flex max-w-[640px] flex-col gap-5 px-4 pt-4 pb-8 lg:pt-8'>
        <PageHeader
          back={{ href: '/canciones', label: 'Canciones' }}
          title='Modo Escucha'
          subtitle='Para canciones nuevas del equipo: saca el tono, la letra y los acordes de un audio.'
        />

        <form onSubmit={send} className='flex flex-col gap-5 rounded-[18px] border border-border bg-surface p-4 lg:p-5'>
          <div>
            <label htmlFor={titleId} className={LABEL}>
              Nombre de la canción
            </label>
            <input id={titleId} type='text' maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} className={`${FIELD} text-base`} />
          </div>
          <div>
            <p className={LABEL}>Categoría</p>
            <CategoryPicker value={category} onChange={setCategory} />
          </div>
          <div className='flex flex-col gap-3'>
            <p className={`${LABEL} mb-0`}>De dónde la escucha</p>
            <Choice options={WAYS} value={way} onPick={pick} />
            {way === 'record' && <AudioRecorder onRecorded={setAudio} />}
            {preview && <audio controls src={preview} aria-label='Lo que grabaste' className='w-full' />}
            {way === 'file' && (
              <div>
                <label htmlFor={fromId} className='sr-only'>
                  Audio o video
                </label>
                <input
                  id={fromId}
                  type='file'
                  accept='audio/*,video/*,.m4a,.mp3,.ogg,.opus,.wav'
                  onChange={(e) => setAudio(e.target.files?.[0] ?? null)}
                  className='block w-full text-base text-text file:mr-3 file:h-11 file:rounded-xl file:border-0 file:bg-surface-2 file:px-4 file:font-semibold file:text-text'
                />
                <p className='mt-2 text-[13px] text-muted'>Sirve un audio de WhatsApp o un video del ensayo, de hasta 12 minutos.</p>
              </div>
            )}
            {way === 'link' && (
              <div>
                <label htmlFor={fromId} className='sr-only'>
                  Link de YouTube
                </label>
                <input
                  id={fromId}
                  type='url'
                  inputMode='url'
                  value={link}
                  onChange={(e) => setLink(e.target.value)}
                  placeholder='https://youtu.be/…'
                  className={`${FIELD} text-base`}
                />
              </div>
            )}
          </div>
          <Button type='submit' variant='primary' size='lg' icon={Send} loading={sending}>
            {sending ? 'Enviando…' : 'Escuchar la canción'}
          </Button>
          {message && (
            <p role={message.bad ? 'alert' : 'status'} className={`text-[15px] ${message.bad ? 'text-warning' : 'text-text'}`}>
              {message.text}
            </p>
          )}
        </form>

        {!!jobs?.length && (
          <section aria-labelledby='pedidos' className='flex flex-col gap-3'>
            <h2 id='pedidos' className='text-lg font-semibold text-text'>
              Enviadas
            </h2>
            <ul className='flex flex-col gap-2'>
              {jobs.map((job) => (
                <li key={job.id} className='flex flex-col gap-3 rounded-[14px] border border-border bg-surface p-4'>
                  <div>
                    <p className='font-semibold break-words text-text'>{job.title}</p>
                    <p className={`text-[15px] ${job.status === 'failed' ? 'text-warning' : 'text-muted'}`}>
                      {job.status === 'done' && !job.song_id ? 'La canción se borró del catálogo.' : listenStatus(job, now)}
                    </p>
                  </div>
                  {job.status === 'failed' && RETRY.test(job.step ?? '') && (
                    <Button variant='secondary' icon={RotateCw} className='w-fit' onClick={() => retry(job.id)}>
                      Reintentar
                    </Button>
                  )}
                  {job.status === 'done' && job.song_id && (
                    <div className='flex flex-wrap gap-2'>
                      <Link href={`/acordes?cancion=${job.song_id}`} className={ACTION}>
                        Corregir letra y acordes
                      </Link>
                      <Link href={`/cantar?cancion=${job.song_id}`} className={ACTION}>
                        Cantar
                      </Link>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
