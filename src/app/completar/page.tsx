'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Copy, ExternalLink, RotateCw, Send } from 'lucide-react';
import AppShell from '@/components/AppShell';
import SongSearch from '@/components/songs/SongSearch';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import PageHeader from '@/components/ui/PageHeader';
import Skeleton from '@/components/ui/Skeleton';
import { bookmarkletCode } from '@/lib/bookmarklet';
import { editHref } from '@/lib/chartLinks';
import { searchLinks } from '@/lib/chartSources';
import { loadCompletion } from '@/lib/chartStore';
import { completionList, type ChartState, type CompletionRow } from '@/lib/completion';
import { expectSong } from '@/lib/incoming';
import { songSearchScore } from '@/lib/utils';

type Catalog = Awaited<ReturnType<typeof loadCompletion>>;

const STATES: Record<ChartState, { label: string; tone: string }> = {
  missing: { label: 'Falta', tone: 'text-warning' },
  unreviewed: { label: 'Sin revisar', tone: 'text-accent-text' },
  ready: { label: 'Lista', tone: 'text-muted' },
};

export default function CompletarPage() {
  return (
    <AppShell>
      <CompletarScreen />
    </AppShell>
  );
}

function CompletarScreen() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');

  useEffect(() => {
    let cancelled = false;
    loadCompletion().then(
      (loaded) => {
        if (cancelled) return;
        setCatalog(loaded);
        setFailed(false);
      },
      () => {
        if (!cancelled) setFailed(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  // Los acordes llegan en otra pestaña: al volver a esta, la lista se pone al día.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') setAttempt((n) => n + 1);
    };
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, []);

  const list = useMemo(() => catalog && completionList(catalog.songs, catalog.uses, catalog.charts), [catalog]);
  const visible = query.trim() ? list?.rows.filter(({ song }) => songSearchScore(song, query) > 0) : list?.rows;
  const total = list?.rows.length ?? 0;

  return (
    <div className='h-full overflow-y-auto'>
      <div className='mx-auto flex max-w-[1200px] flex-col gap-5 px-4 pt-4 pb-8 lg:px-8 lg:pt-8'>
        <PageHeader title='Completar acordes' back={{ href: '/canciones', label: 'Canciones' }} />

        {list && total > 0 && (
          <div className='flex flex-col gap-2'>
            <p className='text-[15px] text-text'>
              <strong className='font-semibold'>
                {list.done} de {total}
              </strong>{' '}
              <span className='text-muted'>con acordes de Cifra Club o revisados</span>
            </p>
            <div
              role='progressbar'
              aria-label='Canciones completas'
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={list.done}
              className='h-2 overflow-hidden rounded-full bg-surface-2'>
              <div className='h-full rounded-full bg-brand' style={{ width: `${(list.done / total) * 100}%` }} />
            </div>
          </div>
        )}

        <SendHelp />

        <section aria-labelledby='canciones-title' className='flex flex-col gap-3'>
          <div className='flex flex-col gap-1'>
            <h2 id='canciones-title' className='font-display text-lg font-semibold text-text'>
              Canciones
            </h2>
            <p className='text-sm text-muted'>Primero, las más usadas que faltan. Tocá una para buscarla en Cifra Club.</p>
          </div>
          <SongSearch value={query} onChange={setQuery} />
          {visible ? (
            visible.length > 0 ? (
              <ul className='flex flex-col'>
                {visible.map((row) => (
                  <SongRow key={row.song.id} row={row} />
                ))}
              </ul>
            ) : total === 0 ? (
              <EmptyState title='Todavía no hay canciones' description='Agregá la primera desde Canciones.' />
            ) : (
              <EmptyState title='No encontramos esa canción' description='Probá con otra parte del título o con el artista.' />
            )
          ) : failed ? (
            <EmptyState
              title='No pudimos cargar las canciones'
              description='Revisá la conexión y probá de nuevo.'
              action={
                <Button
                  variant='primary'
                  icon={RotateCw}
                  onClick={() => {
                    setFailed(false);
                    setAttempt((n) => n + 1);
                  }}>
                  Reintentar
                </Button>
              }
            />
          ) : (
            <div role='status' aria-label='Cargando canciones' className='flex flex-col gap-2'>
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className='h-[60px] rounded-[14px]' />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function SongRow({ row: { song, uses, state } }: { row: CompletionRow }) {
  const { label, tone } = STATES[state];
  return (
    <li className='flex items-center gap-1 border-b border-border last:border-b-0'>
      <a
        href={searchLinks(song.title, song.artist)[0].url}
        target='_blank'
        rel='noopener noreferrer'
        onClick={() => expectSong(song.id)}
        className='flex min-h-[60px] min-w-0 flex-1 items-center gap-3 rounded-xl py-2 hover:text-accent-soft'>
        <span className='flex min-w-0 flex-1 flex-col'>
          <span className='truncate text-[15px] font-semibold text-text'>{song.title}</span>
          <span className='truncate text-[13px] text-muted'>
            {song.artist || 'Sin artista'} · {uses} {uses === 1 ? 'vez' : 'veces'}
          </span>
        </span>
        <span className={`shrink-0 text-[13px] font-semibold ${tone}`}>{label}</span>
        <ExternalLink size={18} aria-hidden='true' className='shrink-0 text-muted' />
        <span className='sr-only'>Buscar en Cifra Club, en otra pestaña</span>
      </a>
      {state === 'unreviewed' && (
        <Link
          href={editHref({ songId: song.id })}
          aria-label={`Revisar «${song.title}»`}
          className='inline-flex h-11 shrink-0 items-center rounded-xl px-3 text-sm font-semibold text-accent-text hover:bg-tint hover:text-accent-soft'>
          Revisar
        </Link>
      )}
    </li>
  );
}

function SendHelp() {
  const [note, setNote] = useState('');

  async function copy() {
    try {
      await navigator.clipboard.writeText(bookmarkletCode(window.location.origin));
      setNote('Copiado. Guardá cualquier página en favoritos, editala y pegá esto como dirección.');
    } catch {
      setNote('No se pudo copiar. Probá desde una computadora, arrastrando el botón.');
    }
  }

  return (
    <section
      aria-labelledby='enviar-title'
      className='flex flex-col gap-4 rounded-[18px] border border-border bg-surface p-4 lg:p-5'>
      <h2 id='enviar-title' className='font-display text-lg font-semibold text-text'>
        Traer los acordes en un toque
      </h2>
      <div className='grid gap-5 lg:grid-cols-2'>
        <div className='flex flex-col gap-3'>
          <h3 className='text-sm font-semibold text-text'>En la computadora</h3>
          <ol className='flex list-decimal flex-col gap-1 pl-5 text-[15px] leading-relaxed text-muted'>
            <li>Arrastrá este botón a la barra de favoritos. Es una sola vez.</li>
            <li>Tocá una canción de la lista y abrila en Cifra Club.</li>
            <li>Con la canción abierta, tocá «Enviar a Renuevo Music» en tus favoritos.</li>
          </ol>
          <div className='flex flex-wrap items-center gap-2'>
            {/* React bloquea las direcciones javascript:, así que se pone a mano. Acá no hace nada: es para arrastrarlo. */}
            <a
              ref={(link) => link?.setAttribute('href', bookmarkletCode(window.location.origin))}
              onClick={(event) => {
                event.preventDefault();
                setNote('Acá no hace nada: arrastralo a la barra de favoritos.');
              }}
              className='inline-flex h-11 cursor-grab items-center gap-2 rounded-xl bg-button px-4 text-[15px] font-semibold text-white hover:brightness-110'>
              <Send size={18} aria-hidden='true' />
              Enviar a Renuevo Music
            </a>
            <Button variant='ghost' icon={Copy} onClick={copy}>
              Copiar el código
            </Button>
          </div>
          <p role='status' className='text-[13px] text-text empty:hidden'>
            {note}
          </p>
          <p className='text-[13px] text-muted'>
            Lee solo la canción que tenés abierta, cuando lo tocás.
          </p>
        </div>
        <div className='flex flex-col gap-3'>
          <h3 className='text-sm font-semibold text-text'>En un celular Android, con la app instalada</h3>
          <ol className='flex list-decimal flex-col gap-1 pl-5 text-[15px] leading-relaxed text-muted'>
            <li>Tocá una canción de la lista y abrila en Cifra Club.</li>
            <li>Mantené apretada la letra y seleccioná la canción entera, con los acordes.</li>
            <li>Tocá «Compartir» y elegí Renuevo Music.</li>
          </ol>
          <p className='text-[13px] text-muted'>En iPhone, copiá la canción y pegala en su pantalla de acordes.</p>
        </div>
      </div>
    </section>
  );
}
