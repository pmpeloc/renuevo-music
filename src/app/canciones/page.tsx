'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ListChecks, Mic, Plus, RotateCw } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Song } from '@/types';
import { loadChartedSongs } from '@/lib/chartStore';
import {
  countByFilter,
  filterCatalog,
  sortCatalog,
  type CatalogFilter,
  type CatalogOrder,
  type CatalogSong,
} from '@/lib/catalogFilters';
import AppShell from '@/components/AppShell';
import AddSongModal from '@/components/AddSongModal';
import ConfirmDialog from '@/components/ConfirmDialog';
import CatalogRow from '@/components/songs/CatalogRow';
import SongSearch from '@/components/songs/SongSearch';
import Button from '@/components/ui/Button';
import Chip from '@/components/ui/Chip';
import EmptyState from '@/components/ui/EmptyState';
import PageHeader from '@/components/ui/PageHeader';
import Skeleton from '@/components/ui/Skeleton';

type UsageRow = { song_id: string; key: string | null; service: { date: string } | null };

const FILTERS: { value: CatalogFilter; label: string }[] = [
  { value: 'todas', label: 'Todas' },
  { value: 'alabanza', label: 'Alabanza' },
  { value: 'adoracion', label: 'Adoración' },
  { value: 'sin_categoria', label: 'Sin categoría' },
  { value: 'sin_video', label: 'Sin video' },
  { value: 'sin_usar', label: 'Sin usar' },
];

const ORDERS: { value: CatalogOrder; label: string }[] = [
  { value: 'az', label: 'A → Z' },
  { value: 'za', label: 'Z → A' },
  { value: 'mas', label: 'Más usadas' },
  { value: 'menos', label: 'Menos usadas' },
];

// Veces, última fecha y tono más usado de cada canción, a partir de los servicios.
function withStats(songs: Song[], usages: UsageRow[]): CatalogSong[] {
  const bySong = new Map<string, UsageRow[]>();
  for (const usage of usages) {
    const rows = bySong.get(usage.song_id);
    if (rows) rows.push(usage);
    else bySong.set(usage.song_id, [usage]);
  }
  return songs.map((song) => {
    const rows = bySong.get(song.id) ?? [];
    const dates = rows.map((r) => r.service?.date).filter((d): d is string => !!d).sort();
    const keyCounts: Record<string, number> = {};
    for (const r of rows) if (r.key) keyCounts[r.key] = (keyCounts[r.key] ?? 0) + 1;
    const topKey = Object.entries(keyCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    return { ...song, uses: rows.length, lastUsed: dates[dates.length - 1] ?? null, topKey };
  });
}

type Editor = { mode: 'catalog-new' } | { mode: 'catalog-edit'; song: Song };

// useSearchParams necesita un Suspense para que la página se pueda prerenderizar.
export default function CancionesPage() {
  return (
    <Suspense
      fallback={
        <AppShell>
          <div
            role='status'
            aria-label='Cargando canciones'
            className='mx-auto flex max-w-[1200px] flex-col gap-2 px-4 pt-4 pb-8 lg:px-8 lg:pt-8'>
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className='h-[60px] rounded-[14px]' />
            ))}
          </div>
        </AppShell>
      }>
      <CancionesScreen />
    </Suspense>
  );
}

function CancionesScreen() {
  const searchParams = useSearchParams();
  const [today] = useState(() => new Date());
  const [songs, setSongs] = useState<Song[] | null>(null);
  const [usages, setUsages] = useState<UsageRow[]>([]);
  const [chartedSongs, setChartedSongs] = useState<Set<string> | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Métricas enlaza con ?q=<título> para abrir el catálogo ya filtrado.
  const [search, setSearch] = useState(() => searchParams.get('q') ?? '');
  const [filter, setFilter] = useState<CatalogFilter>('todas');
  const [order, setOrder] = useState<CatalogOrder>('az');
  const [editor, setEditor] = useState<Editor | null>(null);
  const [songToDelete, setSongToDelete] = useState<Song | null>(null);
  const [deletingSongId, setDeletingSongId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [songsRes, usageRes, charted] = await Promise.all([
        supabase.from('songs').select('*').order('title'),
        supabase.from('service_songs').select('song_id, key, service:services(date)'),
        loadChartedSongs(),
      ]);
      if (cancelled) return;
      if (songsRes.error || usageRes.error) {
        setLoadError(true);
        return;
      }
      setSongs(songsRes.data ?? []);
      setChartedSongs(charted);
      setUsages((usageRes.data ?? []) as unknown as UsageRow[]);
    })();
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const catalog = useMemo(() => (songs ? withStats(songs, usages) : []), [songs, usages]);
  const visible = useMemo(
    () => sortCatalog(filterCatalog(catalog, filter, search), order, search),
    [catalog, filter, search, order],
  );

  const filterCounts = useMemo(
    () => countByFilter(catalog, FILTERS.map((f) => f.value), search),
    [catalog, search],
  );

  function retry() {
    setLoadError(false);
    setSongs(null);
    setAttempt((n) => n + 1);
  }

  function clearFilters() {
    setSearch('');
    setFilter('todas');
  }

  function handleSongSaved(saved: Song) {
    setSongs((prev) => {
      const list = prev ?? [];
      return list.some((s) => s.id === saved.id)
        ? list.map((s) => (s.id === saved.id ? saved : s))
        : [...list, saved];
    });
  }

  async function handleDelete(song: Song) {
    setDeletingSongId(song.id);
    setDeleteError('');
    const { error } = await supabase.from('songs').delete().eq('id', song.id);
    setDeletingSongId(null);

    if (error) {
      setDeleteError('No se pudo eliminar la canción. Intentá de nuevo.');
      return;
    }

    setSongs((prev) => (prev ?? []).filter((item) => item.id !== song.id));
    setUsages((prev) => prev.filter((item) => item.song_id !== song.id));
    setSongToDelete(null);
  }

  function askDelete(song: Song) {
    setDeleteError('');
    setSongToDelete(song);
  }

  const loading = !songs && !loadError;
  const total = songs?.length ?? 0;
  const filtering = search.trim() !== '' || filter !== 'todas';

  return (
    <AppShell>
      <div className='h-full overflow-y-auto'>
        <div className='mx-auto flex max-w-[1200px] flex-col gap-5 px-4 pt-4 pb-8 lg:px-8 lg:pt-8'>
          <PageHeader
            title='Canciones'
            subtitle={songs ? `${total} ${total === 1 ? 'canción' : 'canciones'} en el catálogo` : undefined}
            actions={
              <Button variant='primary' icon={Plus} onClick={() => setEditor({ mode: 'catalog-new' })}>
                Nueva
              </Button>
            }
          />

          <div className='flex flex-wrap gap-2'>
            <Link
              href='/completar'
              className='inline-flex h-11 w-fit items-center gap-2 rounded-xl border border-border-strong px-4 text-[15px] font-semibold text-text hover:bg-surface-2'>
              <ListChecks size={18} aria-hidden='true' />
              Completar acordes
            </Link>
            <Link
              href='/escuchar'
              className='inline-flex h-11 w-fit items-center gap-2 rounded-xl border border-border-strong px-4 text-[15px] font-semibold text-text hover:bg-surface-2'>
              <Mic size={18} aria-hidden='true' />
              Modo Escucha
            </Link>
          </div>

          <div className='flex flex-col gap-3'>
            {/* Mobile: búsqueda a lo ancho y el orden debajo; desde lg, en una fila. */}
            <div className='flex flex-col gap-2 lg:flex-row'>
              <div className='min-w-0 lg:flex-1'>
                <SongSearch value={search} onChange={setSearch} />
              </div>
              <div className='flex items-center gap-2 lg:shrink-0'>
                <label className='text-sm font-semibold text-muted' htmlFor='orden-canciones'>
                  Ordenar
                </label>
                <select
                  id='orden-canciones'
                  value={order}
                  onChange={(e) => setOrder(e.target.value as CatalogOrder)}
                  className='input-ring h-12 w-44 rounded-xl border border-field-border bg-surface px-3 text-base text-text'>
                  {ORDERS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div
              role='group'
              aria-label='Filtrar canciones'
              className='-mx-4 flex gap-2 overflow-x-auto px-4 py-1 no-scrollbar lg:mx-0 lg:flex-wrap lg:px-0'>
              {FILTERS.map((f) => (
                <Chip key={f.value} pressed={filter === f.value} onClick={() => setFilter(f.value)}>
                  {f.label}
                  {f.value !== 'todas' && <span className='ml-1.5 opacity-75'>{filterCounts[f.value]}</span>}
                </Chip>
              ))}
            </div>
          </div>

          {loading ? (
            <div role='status' aria-label='Cargando canciones' className='flex flex-col gap-2'>
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className='h-[60px] rounded-[14px]' />
              ))}
            </div>
          ) : loadError ? (
            <EmptyState
              title='No pudimos cargar las canciones'
              description='Revisá la conexión y probá de nuevo.'
              action={
                <Button variant='primary' icon={RotateCw} onClick={retry}>
                  Reintentar
                </Button>
              }
            />
          ) : total === 0 ? (
            <EmptyState
              title='Todavía no hay canciones'
              description='Agregá la primera con su título y categoría. Después la vas a poder elegir al armar cada lista.'
              action={
                <Button variant='primary' icon={Plus} onClick={() => setEditor({ mode: 'catalog-new' })}>
                  Nueva canción
                </Button>
              }
            />
          ) : visible.length === 0 ? (
            <EmptyState
              title='Sin resultados'
              description={
                search.trim()
                  ? `Ninguna canción coincide con «${search.trim()}» en este filtro. Probá con otra palabra o limpiá los filtros.`
                  : 'Ninguna canción entra en este filtro.'
              }
              action={
                filtering && (
                  <Button variant='secondary' onClick={clearFilters}>
                    Limpiar filtros
                  </Button>
                )
              }
            />
          ) : (
            <>
              <ul className='overflow-hidden rounded-[18px] border border-border bg-surface lg:hidden'>
                {visible.map((song) => (
                  <CatalogRow
                    key={song.id}
                    song={song}
                    today={today}
                    layout='row'
                    hasChart={chartedSongs && chartedSongs.has(song.id)}
                    onEdit={() => setEditor({ mode: 'catalog-edit', song })}
                    onDelete={() => askDelete(song)}
                  />
                ))}
              </ul>
              <div className='hidden overflow-hidden rounded-[18px] border border-border bg-surface lg:block'>
                <table className='w-full table-fixed'>
                  <thead>
                    <tr className='text-left text-[13px] font-semibold text-muted'>
                      <th className='py-3 pr-3 pl-4 font-semibold'>Canción</th>
                      <th className='w-28 py-3 pr-3 font-semibold'>Categoría</th>
                      <th className='w-16 py-3 pr-3 font-semibold'>Veces</th>
                      <th className='w-28 py-3 pr-3 font-semibold'>Última vez</th>
                      <th className='w-28 py-3 pr-3 font-semibold'>Tono habitual</th>
                      <th className='w-48 py-3 pr-4 text-right font-semibold xl:w-80'>
                        <span className='sr-only'>Acciones</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((song) => (
                      <CatalogRow
                        key={song.id}
                        song={song}
                        today={today}
                        layout='table'
                        hasChart={chartedSongs && chartedSongs.has(song.id)}
                        onEdit={() => setEditor({ mode: 'catalog-edit', song })}
                        onDelete={() => askDelete(song)}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>

      {editor && (
        <AddSongModal
          mode={editor.mode}
          catalogSong={editor.mode === 'catalog-edit' ? editor.song : null}
          onClose={() => setEditor(null)}
          onSongSaved={handleSongSaved}
          onDelete={
            editor.mode === 'catalog-edit'
              ? () => {
                  askDelete(editor.song);
                  setEditor(null);
                }
              : undefined
          }
        />
      )}

      {songToDelete && (
        <ConfirmDialog
          title='Eliminar canción'
          description={`¿Eliminar «${songToDelete.title}»? También se eliminará de las listas de servicios y su historial de tonos. Esta acción no se puede deshacer.`}
          cancelLabel='Cancelar'
          confirmLabel='Eliminar'
          pendingLabel='Eliminando…'
          error={deleteError}
          pending={deletingSongId === songToDelete.id}
          onCancel={() => setSongToDelete(null)}
          onConfirm={() => handleDelete(songToDelete)}
        />
      )}
    </AppShell>
  );
}
