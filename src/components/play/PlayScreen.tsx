'use client';

import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { RotateCw, TriangleAlert } from 'lucide-react';
import type { ChartView } from '@/components/chart/ChartLine';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import Sheet from '@/components/ui/Sheet';
import Skeleton from '@/components/ui/Skeleton';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useCapos } from '@/hooks/useCapos';
import { usePlayList, type PlayItem } from '@/hooks/usePlayList';
import { useSettingsArrived } from '@/hooks/useSettingsArrived';
import { useWakeLock } from '@/hooks/useWakeLock';
import { parseChart } from '@/lib/chart';
import { editHref, playHref } from '@/lib/chartLinks';
import { displayKey, renderChord } from '@/lib/chords';
import { followRoute, keyName, shownLines } from '@/lib/playView';
import { resolveRoute } from '@/lib/route';
import { loadPrefs, savePrefs, type ViewPrefs } from '@/lib/viewPrefs';
import type { LiveState } from '@/lib/liveSongs';
import type { MusicalKey, SongChart } from '@/types';
import ConnectionBar from './ConnectionBar';
import FullView, { type FullFit } from './FullView';
import KeyNotice from './KeyNotice';
import KeySheet from './KeySheet';
import ListView, { type ViewHandle } from './ListView';
import PlayHeader, { DetailChip } from './PlayHeader';
import RouteBar from './RouteBar';
import RouteSheet from './RouteSheet';
import ViewSheet from './ViewSheet';

const LINK =
  'inline-flex h-11 items-center justify-center rounded-xl bg-button px-4 text-[15px] font-semibold text-white hover:brightness-110';

type PlayScreenProps = {
  profileId: string;
  serviceId: string | null;
  itemId: string | null;
  songId: string | null;
};

export function PlayFrame({ children }: { children: ReactNode }) {
  return <div className='fixed inset-0 flex flex-col bg-bg'>{children}</div>;
}

export function PlayLoading() {
  return (
    <div role='status' aria-label='Cargando la canción' className='flex flex-col gap-3 p-4'>
      <Skeleton className='h-11 rounded-[14px]' />
      <Skeleton className='h-7 rounded-lg' />
      <Skeleton className='h-72 rounded-[14px]' />
    </div>
  );
}

export default function PlayScreen({ profileId, serviceId, itemId, songId }: PlayScreenProps) {
  const { list, failed, retry, saveRoute, approve, live } = usePlayList(serviceId, songId, profileId);
  const { capoFor, changeCapo } = useCapos(profileId);
  const [prefs, setPrefs] = useState(() => loadPrefs());
  useSettingsArrived(() => setPrefs(loadPrefs()));
  // El aviso que no se pudo deshacer porque hubo otro cambio después.
  const [late, setLate] = useState<{ id: string; n: number } | null>(null);
  useWakeLock();

  const backHref = serviceId ? `/service/${serviceId}` : '/canciones';
  const items = list?.items ?? [];
  const index = serviceId ? items.findIndex(({ id }) => id === itemId) : items.length - 1;
  const item = items[index];

  function changePrefs(change: Partial<ViewPrefs>) {
    const next = { ...prefs, ...change };
    setPrefs(next);
    savePrefs(next);
  }

  // Next sigue los cambios de la dirección, así que la canción que se ve es siempre la de la dirección.
  function step(by: 1 | -1) {
    const next = items[index + by];
    if (next) window.history.replaceState(null, '', playHref({ songId: next.song.id, serviceId, itemId: next.id }));
  }

  if (!item) {
    return (
      <PlayFrame>
        <PlayHeader backHref={backHref} title='Tocar' />
        {failed ? (
          <EmptyState
            title='No se pudo cargar'
            description='Revisá la conexión y probá de nuevo.'
            action={
              <Button variant='primary' icon={RotateCw} onClick={retry}>
                Reintentar
              </Button>
            }
          />
        ) : list ? (
          <EmptyState
            title='No encontramos esa canción'
            description={serviceId ? 'Puede que la hayan sacado de la lista.' : 'Puede que la hayan borrado del catálogo.'}
            action={
              <Link href={backHref} className={LINK}>
                {serviceId ? 'Volver al servicio' : 'Ir a Canciones'}
              </Link>
            }
          />
        ) : (
          <PlayLoading />
        )}
      </PlayFrame>
    );
  }

  // Uno por vez, y primero el de la canción que se está tocando. Si ya no es el tono de ahora, no se muestra.
  const pending = live.changes.filter(({ id, key }) => items.some((other) => other.id === id && other.key === key));
  const change = live.state === 'live' ? (pending.find(({ id }) => id === item.id) ?? pending.at(-1)) : undefined;

  function changeText({ id, key, by, n }: NonNullable<typeof change>): string {
    const title = id === item.id ? null : items.find((other) => other.id === id)?.song.title;
    const now = `ahora en ${keyName(key, prefs.notation)}`;
    const name = by && list?.names[by]?.trim().split(/\s+/)[0];
    const who = by === profileId ? ' · lo cambiaste vos' : name ? ` · lo cambió ${name}` : '';
    const before = late?.id === id && n > late.n ? 'Ya lo cambiaron de nuevo' : title;
    return (before ? `${before}: ${now}` : `A${now.slice(1)}`) + who;
  }

  async function undoChange(): Promise<boolean> {
    if (!change) return false;
    const undone = await live.undo(change.id);
    if (!undone) setLate(change);
    return undone;
  }

  return (
    <PlayFrame>
      <PlayItemView
        item={item}
        chart={list?.charts.get(item.song.id) ?? null}
        serviceId={serviceId}
        backHref={backHref}
        step={
          items.length > 1
            ? {
                previous: items[index - 1]?.song.title ?? null,
                next: items[index + 1]?.song.title ?? null,
                onStep: step,
              }
            : undefined
        }
        prefs={prefs}
        onPrefs={changePrefs}
        capo={capoFor(item.song.id, item.guest ? item.id : null)}
        onCapo={(capo) => changeCapo(item.song.id, capo, item.guest ? item.id : null)}
        onRoute={(route) => saveRoute(item.id, route)}
        onApprove={approve}
        liveState={live.state}
        onKey={(key) => live.changeKey(item.id, key)}
      />
      {serviceId && (
        <KeyNotice
          change={change ? { n: change.n, text: changeText(change) } : null}
          onUndo={undoChange}
          onDone={live.dismissChanges}
        />
      )}
    </PlayFrame>
  );
}

type PlayItemViewProps = {
  item: PlayItem;
  chart: SongChart | null;
  serviceId: string | null;
  backHref: string;
  step?: { previous: string | null; next: string | null; onStep: (by: 1 | -1) => void };
  prefs: ViewPrefs;
  onPrefs: (change: Partial<ViewPrefs>) => void;
  capo: number;
  onCapo: (capo: number) => void;
  onRoute: (route: string | null) => Promise<boolean>;
  onApprove: (chart: SongChart) => Promise<'saved' | 'conflict' | 'error'>;
  liveState: LiveState;
  onKey: (key: MusicalKey) => Promise<boolean>;
};

/** Aviso de que nadie miró estos acordes: una marca junto al tono, para que se vea al tocar sin sacarle lugar a la letra. */
function Unreviewed({ onApprove }: { onApprove: () => Promise<'saved' | 'conflict' | 'error'> }) {
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);

  async function approve() {
    setSaving(true);
    const result = await onApprove();
    setFailed(result === 'error');
    setSaving(false);
    if (result !== 'error') setOpen(false);
  }

  return (
    <>
      <DetailChip tone='warning' onClick={() => setOpen(true)}>
        <TriangleAlert size={16} role='img' aria-label='Sin revisar' />
      </DetailChip>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title='Acordes sin revisar'
        footer={
          <Button variant='primary' size='lg' loading={saving} onClick={approve}>
            Está bien
          </Button>
        }>
        <p className='text-[15px] text-muted'>Nadie los miró todavía. Si coinciden con lo que tocan, marcalos.</p>
        {failed && (
          <p role='alert' className='mt-2 text-[15px] text-danger'>
            No se pudo marcar. Probá de nuevo.
          </p>
        )}
      </Sheet>
    </>
  );
}

/** Una canción. No se vuelve a montar al pasar a otra, para que el foco siga en «Siguiente». */
function PlayItemView({
  item,
  chart,
  serviceId,
  backHref,
  step,
  prefs,
  onPrefs,
  capo,
  onCapo,
  onRoute,
  onApprove,
  liveState,
  onKey,
}: PlayItemViewProps) {
  const viewRef = useRef<ViewHandle>(null);
  const [viewOpen, setViewOpen] = useState(false);
  const [routeOpen, setRouteOpen] = useState(false);
  const [keyOpen, setKeyOpen] = useState(false);
  const [fit, setFit] = useState<FullFit | null>(null);
  const [place, setPlace] = useState({ itemId: item.id, index: 0 });
  const wide = useMediaQuery('(min-width: 1024px)');
  const layout = prefs.layout ?? (wide ? 'full' : 'list');

  const { key: itemKey, song } = item;
  const { notation, content } = prefs;
  const simple = prefs.chords === 'simple';
  const original = chart?.original_key ?? null;
  const { key: sounding, status } = original
    ? displayKey(itemKey, original)
    : { key: itemKey, status: itemKey ? ('ok' as const) : ('unset' as const) };

  const parsed = useMemo(() => parseChart(chart?.body ?? '').chart, [chart]);
  // Entran las secciones del recorrido, una vez cada una y en el orden en que aparecen.
  const route = useMemo(() => resolveRoute(parsed, item.route), [parsed, item.route]);
  const sections = useMemo(
    () =>
      [...new Set(route)].flatMap((id) => {
        const section = parsed.sections.find((candidate) => candidate.id === id);
        return section ? [{ ...section, lines: shownLines(section.lines, content) }] : [];
      }),
    [parsed, route, content],
  );
  const view = useMemo<ChartView | null>(
    () => (original && sounding ? { original, sounding, capo, notation, simple, content } : null),
    [original, sounding, capo, notation, simple, content],
  );

  const active = place.itemId === item.id ? place.index : 0;
  const reach = useCallback(
    (sectionId: string) =>
      setPlace((current) => {
        const from = current.itemId === item.id ? current.index : 0;
        const index = followRoute(route, from, sectionId);
        return current.itemId === item.id && index === current.index ? current : { itemId: item.id, index };
      }),
    [item.id, route],
  );

  const startKey = itemKey ?? sounding;
  const shared = view && {
    sections,
    view,
    current: route[active] ?? null,
    onReach: reach,
  };
  const address = { songId: song.id, serviceId, itemId: serviceId ? item.id : null };

  return (
    <>
      <PlayHeader
        backHref={backHref}
        title={song.title}
        step={
          step && {
            ...step,
            onStep: (by) => {
              setPlace({ itemId: '', index: 0 }); // al volver a esta canción, empieza de nuevo
              step.onStep(by);
            },
          }
        }
        onView={shared ? () => setViewOpen(true) : undefined}
        details={
          <>
            {serviceId && status === 'unset' ? (
              <DetailChip tone='warning' onClick={() => setKeyOpen(true)}>
                Tono sin definir
              </DetailChip>
            ) : (
              sounding && (
                // Sin confirmar pierde el color: de un vistazo se distingue del que vale para todos.
                <DetailChip
                  tone={!serviceId || liveState === 'live' ? 'key' : 'plain'}
                  onClick={serviceId ? () => setKeyOpen(true) : undefined}>
                  Suena en {keyName(sounding, notation)}
                </DetailChip>
              )
            )}
            {chart && !chart.reviewed && <Unreviewed key={`${item.id}-${chart.version}`} onApprove={() => onApprove(chart)} />}
            {capo > 0 && shared && <DetailChip>Capo {capo}</DetailChip>}
            {item.startsIn && startKey && (
              <DetailChip tone='plain'>
                Comienza en{' '}
                {renderChord(item.startsIn, { original: startKey, sounding: startKey, capo: shared ? capo : 0, notation, simple })}
              </DetailChip>
            )}
          </>
        }>
        {shared && route.length > 0 && (
          <RouteBar
            key={item.id}
            sections={parsed.sections}
            route={route}
            names={prefs.sections}
            active={active}
            onGo={(index) => {
              setPlace({ itemId: item.id, index });
              viewRef.current?.goTo(route[index]);
            }}
            onEdit={serviceId ? () => setRouteOpen(true) : undefined}
          />
        )}
      </PlayHeader>

      {serviceId && <ConnectionBar state={liveState} />}

      {status === 'mode-mismatch' && itemKey && original && (
        <p role='status' className='shrink-0 border-b border-border px-4 py-2 text-[13px] text-warning'>
          La lista dice {keyName(itemKey, notation)} y los acordes están en {keyName(original, notation)}. Revisalo.
        </p>
      )}

      <main className='min-h-0 flex-1'>
        {!shared ? (
          <EmptyState
            title='Todavía no tiene acordes'
            description='Cargalos una vez y le quedan a todo el equipo.'
            action={
              <Link href={editHref(address)} className={LINK}>
                Agregar acordes
              </Link>
            }
          />
        ) : layout === 'list' ? (
          <ListView key={item.id} ref={viewRef} {...shared} size={prefs.listSize} speed={prefs.speed} />
        ) : (
          <FullView key={item.id} ref={viewRef} {...shared} size={prefs.fullSize} onFit={setFit} />
        )}
      </main>

      {shared && (
        <ViewSheet
          open={viewOpen}
          onClose={() => setViewOpen(false)}
          prefs={prefs}
          layout={layout}
          fit={fit}
          onChange={onPrefs}
          chart={parsed}
          original={shared.view.original}
          sounding={shared.view.sounding}
          capo={capo}
          onCapo={onCapo}
          editHref={editHref(address)}
        />
      )}
      {keyOpen && (
        <KeySheet
          current={itemKey}
          original={original}
          notation={notation}
          state={liveState}
          onChange={onKey}
          onClose={() => setKeyOpen(false)}
        />
      )}
      {routeOpen && (
        <RouteSheet
          chart={parsed}
          override={item.route}
          onSave={async (next) => {
            const saved = await onRoute(next);
            if (saved) setPlace({ itemId: item.id, index: 0 });
            return saved;
          }}
          onClose={() => setRouteOpen(false)}
        />
      )}
    </>
  );
}
