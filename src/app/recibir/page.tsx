'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ExternalLink, RotateCw } from 'lucide-react';
import AppShell from '@/components/AppShell';
import ChartPreview from '@/components/chart/ChartPreview';
import KeyPicker from '@/components/songs/KeyPicker';
import SongSearch from '@/components/songs/SongSearch';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import PageHeader from '@/components/ui/PageHeader';
import Skeleton from '@/components/ui/Skeleton';
import { importChart } from '@/lib/chartImport';
import { editHref } from '@/lib/chartLinks';
import { searchLinks } from '@/lib/chartSources';
import { loadChart, loadCompletion, saveChart } from '@/lib/chartStore';
import { completionList } from '@/lib/completion';
import {
  decideIncoming,
  discardIncoming,
  expectSong,
  expectedSongId,
  forgetExpected,
  incomingProblem,
  readIncoming,
  takeIncoming,
  type Incoming,
  type RawIncoming,
} from '@/lib/incoming';
import { getActiveProfileId, searchSongs } from '@/lib/utils';
import type { MusicalKey, Song, SongChart } from '@/types';

type Catalog = Awaited<ReturnType<typeof loadCompletion>>;

const PRIMARY =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-button px-4 py-2 text-[15px] font-semibold text-white hover:brightness-110';
const SECONDARY =
  'inline-flex h-11 items-center justify-center rounded-xl border border-border-strong px-4 text-[15px] font-semibold text-text hover:bg-surface-2';
const CARD = 'rounded-[18px] border border-border bg-surface p-4 lg:p-5';
const NOT_SAVED = 'No se pudo guardar. Lo que llegó sigue acá: revisá la conexión y probá de nuevo.';
const SOURCES = { cifraclub: 'de Cifra Club', lacuerda: 'de La Cuerda', manual: 'cargados por el equipo' };

export default function RecibirPage() {
  return (
    <AppShell>
      <RecibirScreen />
    </AppShell>
  );
}

function RecibirScreen() {
  const [raw, setRaw] = useState<RawIncoming | 'none' | null>(null);

  useEffect(() => {
    function take() {
      const pending = takeIncoming(window.location.hash, { session: sessionStorage, caches: window.caches });
      // Que la canción no quede en la dirección ni en el historial.
      if (window.location.hash) window.history.replaceState(null, '', window.location.pathname);
      void pending.then((taken) =>
        setRaw((current) => taken ?? (current && current !== 'none' ? current : 'none')),
      );
    }
    take();
    window.addEventListener('hashchange', take);
    return () => window.removeEventListener('hashchange', take);
  }, []);

  const incoming = useMemo(() => (raw && raw !== 'none' ? readIncoming(raw) : null), [raw]);
  const problem = incoming && incomingProblem(incoming.text);

  return (
    <div className='h-full overflow-y-auto'>
      <div className='mx-auto flex max-w-[800px] flex-col gap-5 px-4 pt-4 pb-8 lg:px-8 lg:pt-8'>
        <PageHeader title='Acordes recibidos' back={{ href: '/completar', label: 'Completar acordes' }} />
        {!raw ? (
          <Loading />
        ) : !incoming ? (
          <EmptyState
            title='No hay nada para recibir'
            description='Abrí una canción en Cifra Club y mandala con «Enviar a Renuevo Music» o con «Compartir».'
            action={
              <Link href='/completar' className={PRIMARY}>
                Ver qué falta
              </Link>
            }
          />
        ) : problem ? (
          <EmptyState
            title='No se puede usar'
            description={problem}
            action={
              <Link href='/completar' onClick={() => discardIncoming()} className={PRIMARY}>
                Volver a la lista
              </Link>
            }
          />
        ) : (
          <Receive key={`${incoming.sourceUrl}\n${incoming.text}`} incoming={incoming} />
        )}
      </div>
    </div>
  );
}

type Target = { song: Song; current: SongChart | null };

/** Con lo recibido ya aceptado: decide si se guarda solo, se confirma o falta elegir la canción. */
function Receive({ incoming }: { incoming: Incoming }) {
  const { body, suggestedKey, issues } = useMemo(() => importChart(incoming.text), [incoming.text]);
  const [key, setKey] = useState<MusicalKey | null>(suggestedKey);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [failed, setFailed] = useState(false);
  const [target, setTarget] = useState<Target | null>(null);
  // Por qué no se guardó sola: el título no es el que se esperaba.
  const [doubt, setDoubt] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState<Song | null>(null);
  const started = useRef(false);

  async function save({ song, current }: Target, originalKey: MusicalKey) {
    setBusy(true);
    setError('');
    const result = await saveChart(
      {
        song_id: song.id,
        body,
        original_key: originalKey,
        source: incoming.source,
        source_url: incoming.sourceUrl,
        reviewed: false,
        updated_by: getActiveProfileId(),
      },
      current?.version ?? null,
    );
    if (result === 'saved') {
      discardIncoming();
      forgetExpected();
      setSaved(song);
    } else if (result === 'conflict') {
      try {
        setTarget({ song, current: await loadChart(song.id) });
        setError('Alguien guardó otros acordes recién. Fijate antes de reemplazarlos.');
      } catch {
        setError(NOT_SAVED);
      }
    } else {
      setError(NOT_SAVED);
    }
    setBusy(false);
  }

  async function choose(song: Song) {
    setBusy(true);
    setError('');
    try {
      setTarget({ song, current: await loadChart(song.id) });
      setDoubt(false);
    } catch {
      setError('No se pudo abrir la canción. Revisá la conexión y probá de nuevo.');
    }
    setBusy(false);
  }

  async function start() {
    try {
      const loaded = await loadCompletion();
      const expected = loaded.songs.find(({ id }) => id === expectedSongId()) ?? null;
      const current = expected && (await loadChart(expected.id));
      const decision = decideIncoming(expected, current, incoming.title);
      setCatalog(loaded);
      if (!expected) return;
      setTarget({ song: expected, current });
      setDoubt(decideIncoming(expected, null, incoming.title) === 'confirm');
      if (decision === 'save' && suggestedKey) await save({ song: expected, current }, suggestedKey);
    } catch {
      setFailed(true);
    }
  }

  useEffect(() => {
    if (started.current) return; // en desarrollo React lo corre dos veces, y se guardaría dos veces
    started.current = true;
    void start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (failed) {
    return (
      <EmptyState
        title='No se pudo cargar'
        description='Lo que mandaste sigue acá. Revisá la conexión y probá de nuevo.'
        action={
          <Button
            variant='primary'
            icon={RotateCw}
            onClick={() => {
              setFailed(false);
              void start();
            }}>
            Reintentar
          </Button>
        }
      />
    );
  }
  if (!catalog) return <Loading />;
  if (saved) return <Saved song={saved} incoming={incoming} catalog={catalog} />;

  const cancel = (
    <Link href='/completar' onClick={() => discardIncoming()} className={SECONDARY}>
      No guardar
    </Link>
  );
  const message = error && (
    <p role='alert' className='text-sm text-danger'>
      {error}
    </p>
  );

  return (
    <>
      {target ? (
        <section aria-labelledby='destino-title' className={`flex flex-col gap-4 ${CARD}`}>
          <div className='flex flex-col gap-1'>
            <h2 id='destino-title' className='font-display text-lg font-semibold text-text'>
              ¿Guardarlos en «{target.song.title}»?
            </h2>
            {target.song.artist && <p className='text-sm text-muted'>{target.song.artist}</p>}
          </div>
          {doubt && (
            <p className='text-[15px] text-warning'>
              {incoming.title
                ? `La página se llama «${incoming.title}». Fijate que sea la misma canción.`
                : 'No sabemos qué canción es la que llegó. Fijate que sea esta.'}
            </p>
          )}
          {target.current && (
            <p className='text-[15px] text-warning'>
              Ya tiene acordes {SOURCES[target.current.source]}
              {target.current.reviewed && ' y revisados'}. Si guardás estos, los reemplazan. Los de ahora quedan en
              «Versiones anteriores».
            </p>
          )}
          <KeyPicker label='Tono original' value={key} onChange={setKey} disabled={busy} />
          {message}
          <div className='flex flex-wrap gap-2'>
            <Button variant='primary' loading={busy} disabled={!key} onClick={() => key && save(target, key)}>
              {target.current ? 'Reemplazar' : 'Guardar'}
            </Button>
            <Button variant='secondary' disabled={busy} onClick={() => setTarget(null)}>
              Es otra canción
            </Button>
            {cancel}
          </div>
        </section>
      ) : (
        <section aria-labelledby='elegir-title' className={`flex flex-col gap-3 ${CARD}`}>
          <h2 id='elegir-title' className='font-display text-lg font-semibold text-text'>
            ¿De qué canción son?
          </h2>
          {incoming.title && <p className='text-sm text-muted'>La página se llama «{incoming.title}».</p>}
          <SongChoice songs={catalog.songs} title={incoming.title} busy={busy} onChoose={choose} />
          {message}
          <div className='flex flex-wrap gap-2'>{cancel}</div>
        </section>
      )}

      <section aria-labelledby='recibido-title' className={CARD}>
        <h2 id='recibido-title' className='mb-3 text-sm font-semibold text-text'>
          Lo que llegó
        </h2>
        {issues.length > 0 && (
          <p className='mb-3 text-[13px] text-warning'>
            {issues.length === 1 ? 'Hay 1 renglón' : `Hay ${issues.length} renglones`} para mirar después, en la pantalla de
            acordes.
          </p>
        )}
        <ChartPreview body={body} originalKey={key} />
      </section>
    </>
  );
}

type SongChoiceProps = { songs: Song[]; title: string | null; busy: boolean; onChoose: (song: Song) => void };

function SongChoice({ songs, title, busy, onChoose }: SongChoiceProps) {
  const [query, setQuery] = useState('');
  const shown = query.trim()
    ? searchSongs(songs, query).slice(0, 8)
    : songs.filter((song) => decideIncoming(song, null, title) === 'save'); // las que se llaman igual

  return (
    <>
      <SongSearch value={query} onChange={setQuery} />
      {shown.length > 0 ? (
        <ul className='flex flex-col'>
          {shown.map((song) => (
            <li key={song.id} className='border-b border-border last:border-b-0'>
              <button
                type='button'
                disabled={busy}
                onClick={() => onChoose(song)}
                className='flex min-h-[52px] w-full flex-col justify-center py-2 text-left hover:text-accent-soft disabled:opacity-50'>
                <span className='text-[15px] font-semibold text-text'>{song.title}</span>
                <span className='text-[13px] text-muted'>{song.artist || 'Sin artista'}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        query.trim() && (
          <p className='text-sm text-muted'>No está en el catálogo. Agregala desde Canciones y volvé a mandarla.</p>
        )
      )}
    </>
  );
}

function Saved({ song, incoming, catalog }: { song: Song; incoming: Incoming; catalog: Catalog }) {
  const charts = new Map(catalog.charts).set(song.id, { source: incoming.source, reviewed: false });
  const { rows, done } = completionList(catalog.songs, catalog.uses, charts);
  const next = rows.find((row) => !row.done && row.song.id !== song.id)?.song;

  return (
    <section className={`flex flex-col gap-4 ${CARD}`}>
      <div role='status' className='flex flex-col gap-1'>
        <h2 className='font-display text-lg font-semibold text-text'>Listo: {song.title}</h2>
        <p className='text-[15px] text-muted'>
          Queda «Sin revisar» hasta que alguien la mire. Van {done} de {rows.length}.
        </p>
      </div>
      <div className='flex flex-wrap gap-2'>
        {next && (
          <a
            href={searchLinks(next.title, next.artist)[0].url}
            onClick={() => expectSong(next.id)}
            className={PRIMARY}>
            Seguir con «{next.title}»
            <ExternalLink size={18} aria-hidden='true' className='shrink-0' />
          </a>
        )}
        <Link href={editHref({ songId: song.id })} className={SECONDARY}>
          Revisar
        </Link>
      </div>
      {next && <p className='text-[13px] text-muted'>Abre la búsqueda en Cifra Club, en esta misma pestaña.</p>}
    </section>
  );
}

function Loading() {
  return (
    <div role='status' aria-label='Cargando acordes' className='flex flex-col gap-3'>
      <Skeleton className='h-24 rounded-[14px]' />
      <Skeleton className='h-72 rounded-[14px]' />
    </div>
  );
}
