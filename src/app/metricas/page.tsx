'use client';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { RotateCw } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Profile, Service, ServiceMember, ServiceSong, Song } from '@/types';
import { computeMetrics, type MetricsPeriod } from '@/lib/metrics';
import { MONTH_NAMES, toLocalDateKey } from '@/lib/utils';
import AppShell from '@/components/AppShell';
import Avatar from '@/components/ui/Avatar';
import Button from '@/components/ui/Button';
import Chip from '@/components/ui/Chip';
import EmptyState from '@/components/ui/EmptyState';
import KeyChip from '@/components/ui/KeyChip';
import PageHeader from '@/components/ui/PageHeader';
import Skeleton from '@/components/ui/Skeleton';

type ServiceRow = Service & { service_members: ServiceMember[]; service_songs: ServiceSong[] };

type MetricsData = {
  services: ServiceRow[];
  catalog: Pick<Song, 'id' | 'title'>[];
  profiles: Profile[];
};

const PERIODS: { value: MetricsPeriod; label: string; summary: string }[] = [
  { value: 'mes', label: 'Mes', summary: 'Último mes' },
  { value: '3m', label: '3 meses', summary: 'Últimos 3 meses' },
  { value: 'anio', label: 'Año', summary: 'Último año' },
];

const DORMANT_SHOWN = 8;
const KEYS_SHOWN = 8;

const songHref = (title: string) => `/canciones?q=${encodeURIComponent(title)}`;
const times = (n: number) => `${n} ${n === 1 ? 'vez' : 'veces'}`;
const pct = (value: number, max: number) => `${max > 0 ? Math.round((value / max) * 100) : 0}%`;

// «5 oct» para una semana (YYYY-MM-DD), «nov 2025» para un mes (YYYY-MM).
function bucketLabel(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  const month = MONTH_NAMES[m - 1].slice(0, 3);
  return d ? `${d} ${month}` : `${month} ${y}`;
}

function Card({ id, title, subtitle, className = '', children }: {
  id: string;
  title: string;
  subtitle?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className={`flex min-w-0 flex-col gap-3 rounded-[18px] border border-border bg-surface p-4 lg:px-5 ${className}`}>
      <div className='flex flex-col gap-0.5'>
        <h2 id={id} className='font-display text-[17px] font-semibold text-text'>
          {title}
        </h2>
        {subtitle && <p className='text-sm text-muted'>{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}

function Bar({ width, className = '' }: { width: string; className?: string }) {
  return (
    <div className={`h-1.5 min-w-0 rounded-full bg-border ${className}`}>
      <div className='h-1.5 rounded-full bg-brand' style={{ width }} />
    </div>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className='flex min-w-0 flex-col gap-0.5 rounded-[14px] border border-border bg-surface px-3.5 py-3'>
      <span className='font-display text-[22px] font-bold tabular-nums text-text'>{value}</span>
      <span className='text-[13px] leading-snug text-muted'>{label}</span>
    </div>
  );
}

export default function MetricasPage() {
  const [todayKey] = useState(() => toLocalDateKey(new Date()));
  const [period, setPeriod] = useState<MetricsPeriod>('3m');
  const [data, setData] = useState<MetricsData | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // Una consulta por tabla y todo el historial ya hecho: «Para retomar» mira
  // más allá del período, y cambiar de período no vuelve a consultar.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [servicesRes, songsRes, profilesRes] = await Promise.all([
        supabase
          .from('services')
          .select('*, service_members(*), service_songs(*)')
          .lte('date', todayKey)
          .order('date', { ascending: false }),
        supabase.from('songs').select('id, title'),
        supabase.from('profiles').select('*'),
      ]);
      if (cancelled) return;
      if (servicesRes.error || songsRes.error || profilesRes.error) {
        setLoadError(true);
        return;
      }
      setData({
        services: (servicesRes.data ?? []) as ServiceRow[],
        catalog: songsRes.data ?? [],
        profiles: profilesRes.data ?? [],
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [todayKey, attempt]);

  const metrics = useMemo(() => {
    if (!data) return null;
    return computeMetrics({
      services: data.services,
      members: data.services.flatMap((s) => s.service_members ?? []),
      songs: data.services.flatMap((s) => s.service_songs ?? []),
      catalog: data.catalog,
      todayKey,
      period,
    });
  }, [data, todayKey, period]);

  const profiles = useMemo(() => new Map((data?.profiles ?? []).map((p) => [p.id, p])), [data]);

  function retry() {
    setLoadError(false);
    setData(null);
    setAttempt((n) => n + 1);
  }

  const current = PERIODS.find((p) => p.value === period)!;
  const topMax = metrics?.topSongs[0]?.count ?? 0;
  const keys = metrics?.topKeys.slice(0, KEYS_SHOWN) ?? [];
  const keyMax = keys[0]?.count ?? 0;
  const team = (metrics?.team ?? []).filter((row) => profiles.has(row.profileId));
  // En un año, 52 semanas quedan en barras de 2 px en mobile: se agrupa por mes.
  const byMonth = period === 'anio';
  const buckets = metrics
    ? byMonth
      ? metrics.monthly.map((m) => ({ key: m.month, count: m.count, completeCount: m.completeCount }))
      : metrics.weekly.map((w) => ({ key: w.weekStart, count: w.count, completeCount: w.completeCount }))
    : [];
  const bucketMax = Math.max(0, ...buckets.map((b) => b.count));
  const bucketUnit = byMonth
    ? `${buckets.length} ${buckets.length === 1 ? 'mes' : 'meses'}`
    : `${buckets.length} ${buckets.length === 1 ? 'semana' : 'semanas'}`;

  return (
    <AppShell>
      <div className='h-full overflow-y-auto'>
        <div className='mx-auto flex max-w-[1200px] flex-col gap-5 px-4 pt-4 pb-8 lg:px-8 lg:pt-8'>
          <div className='flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between'>
            <div className='flex min-w-0 flex-col gap-1'>
              <PageHeader title='Métricas' />
              {metrics && metrics.servicesDone > 0 && (
                <p className='hidden text-[15px] text-muted lg:block'>
                  {current.summary} · {metrics.servicesDone}{' '}
                  {metrics.servicesDone === 1 ? 'servicio hecho' : 'servicios hechos'},{' '}
                  {metrics.servicesComplete} con la lista completa, {metrics.distinctSongs}{' '}
                  {metrics.distinctSongs === 1 ? 'canción distinta' : 'canciones distintas'}
                </p>
              )}
            </div>
            <div role='group' aria-label='Período' className='flex gap-2'>
              {PERIODS.map((p) => (
                <Chip key={p.value} pressed={period === p.value} onClick={() => setPeriod(p.value)}>
                  {p.label}
                </Chip>
              ))}
            </div>
          </div>

          {loadError ? (
            <EmptyState
              title='No pudimos cargar las métricas'
              description='Revisá la conexión y probá de nuevo.'
              action={
                <Button variant='primary' icon={RotateCw} onClick={retry}>
                  Reintentar
                </Button>
              }
            />
          ) : !metrics ? (
            <div role='status' aria-label='Cargando métricas' className='flex flex-col gap-4'>
              <div className='grid grid-cols-3 gap-2 lg:hidden'>
                <Skeleton className='h-[72px] rounded-[14px]' />
                <Skeleton className='h-[72px] rounded-[14px]' />
                <Skeleton className='h-[72px] rounded-[14px]' />
              </div>
              <div className='grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-5'>
                <Skeleton className='h-72 rounded-[18px] lg:row-span-2 lg:h-auto' />
                <Skeleton className='h-48 rounded-[18px]' />
                <Skeleton className='h-48 rounded-[18px]' />
                <Skeleton className='h-48 rounded-[18px]' />
                <Skeleton className='h-48 rounded-[18px]' />
              </div>
            </div>
          ) : metrics.servicesDone === 0 ? (
            <EmptyState
              title='Todavía no hay servicios hechos en este período'
              description='Las métricas se arman con los servicios que ya pasaron. Asigná quién dirige y cargá la lista del próximo servicio desde Inicio, y después de que se haga lo vas a ver acá.'
              action={
                period !== 'anio' ? (
                  <Button variant='secondary' onClick={() => setPeriod('anio')}>
                    Ver el último año
                  </Button>
                ) : (
                  <Link
                    href='/home'
                    className='inline-flex h-11 items-center justify-center rounded-xl border border-border-strong px-4 text-[15px] font-semibold text-text hover:bg-surface-2'>
                    Ir a Inicio
                  </Link>
                )
              }
            />
          ) : (
            <>
              <div className='grid grid-cols-3 gap-2 lg:hidden'>
                <Stat value={metrics.servicesDone} label='servicios hechos' />
                <Stat value={metrics.servicesComplete} label='con lista completa' />
                <Stat value={metrics.distinctSongs} label='canciones distintas' />
              </div>

              <div className='grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-5'>
                <Card id='metricas-top' title='Las más cantadas' className='lg:row-span-2'>
                  {metrics.topSongs.length === 0 ? (
                    <p className='text-[15px] text-muted'>
                      Los servicios de este período no tienen canciones cargadas.
                    </p>
                  ) : (
                    <ul className='flex flex-col'>
                      {metrics.topSongs.map((s) => (
                        <li key={s.songId}>
                          <Link
                            href={songHref(s.title)}
                            className='flex min-h-11 flex-col justify-center gap-1.5 rounded-lg py-1.5 text-text hover:text-accent-soft'>
                            <span className='flex items-baseline justify-between gap-3 text-[15px]'>
                              <span className='min-w-0 truncate'>{s.title}</span>
                              <span className='shrink-0 tabular-nums text-muted'>{times(s.count)}</span>
                            </span>
                            <Bar width={pct(s.count, topMax)} />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>

                <Card id='metricas-equipo' title='Equipo'>
                  {team.length === 0 ? (
                    <p className='text-[15px] text-muted'>
                      Nadie quedó asignado en los servicios de este período.
                    </p>
                  ) : (
                    <ul className='flex flex-col gap-3'>
                      {team.map((row) => {
                        const profile = profiles.get(row.profileId)!;
                        const detail = [
                          row.directed > 0 && `${row.directed} dirigió`,
                          row.choir > 0 && `${row.choir} coro`,
                        ]
                          .filter(Boolean)
                          .join(' · ');
                        return (
                          <li key={row.profileId} className='flex items-center gap-3 text-[15px]'>
                            <Avatar profile={profile} size='sm' />
                            <span className='min-w-0 flex-1 truncate text-text'>{profile.name}</span>
                            <span className='shrink-0 text-sm tabular-nums text-muted'>{detail}</span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </Card>

                <Card id='metricas-retomar' title='Para retomar' subtitle='Hace más de un mes que no suenan'>
                  {metrics.dormant.length === 0 ? (
                    <p className='text-[15px] text-muted'>Todas las canciones sonaron en el último mes.</p>
                  ) : (
                    <ul className='flex flex-col'>
                      {metrics.dormant.slice(0, DORMANT_SHOWN).map((s) => (
                        <li key={s.songId} className='border-t border-border'>
                          <Link
                            href={songHref(s.title)}
                            className='flex min-h-11 items-center justify-between gap-3 text-[15px] text-text hover:text-accent-soft'>
                            <span className='min-w-0 truncate'>{s.title}</span>
                            {s.daysAgo === null ? (
                              <span className='shrink-0 text-warning'>nunca</span>
                            ) : (
                              <span className='shrink-0 tabular-nums text-muted'>hace {s.daysAgo} días</span>
                            )}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>

                <Card id='metricas-tonos' title='Tonos más usados'>
                  {keys.length === 0 ? (
                    <p className='text-[15px] text-muted'>
                      Las canciones de este período no tienen tono cargado.
                    </p>
                  ) : (
                    <ul className='grid grid-cols-2 gap-x-5 gap-y-2.5'>
                      {keys.map((k) => (
                        <li key={k.key} className='flex min-w-0 items-center gap-2.5'>
                          <KeyChip value={k.key} />
                          <Bar width={pct(k.count, keyMax)} className='flex-1' />
                          <span className='shrink-0 text-sm tabular-nums text-muted'>{k.count}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>

                <Card id='metricas-semanas' title={byMonth ? 'Servicios por mes' : 'Servicios por semana'}>
                  <div className='flex flex-col gap-1.5'>
                    {/* Barra apilada: azul = servicios con la lista completa, gris = el resto. */}
                    <div
                      role='img'
                      aria-label={`${metrics.servicesComplete} de ${metrics.servicesDone} servicios con la lista completa en ${bucketUnit}`}
                      className='flex h-[120px] items-end gap-1 border-b border-border pt-2'>
                      {buckets.map((b) => (
                        <div
                          key={b.key}
                          className='flex min-w-0 flex-1 flex-col overflow-hidden rounded-t-md'
                          style={{ height: pct(b.count, bucketMax) }}>
                          <div className='basis-0 bg-border-strong' style={{ flexGrow: b.count - b.completeCount }} />
                          <div className='basis-0 bg-brand' style={{ flexGrow: b.completeCount }} />
                        </div>
                      ))}
                    </div>
                    {buckets.length > 0 && (
                      <div aria-hidden='true' className='flex justify-between gap-3 text-[12px] text-muted'>
                        <span>{bucketLabel(buckets[0].key)}</span>
                        <span>{bucketLabel(buckets[buckets.length - 1].key)}</span>
                      </div>
                    )}
                  </div>
                  <div className='flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted'>
                    <span className='inline-flex items-center gap-1.5'>
                      <span aria-hidden='true' className='size-2.5 rounded-[3px] bg-brand' />
                      Lista completa
                    </span>
                    <span className='inline-flex items-center gap-1.5'>
                      <span aria-hidden='true' className='size-2.5 rounded-[3px] bg-border-strong' />
                      Les faltó algo
                    </span>
                  </div>
                </Card>
              </div>
            </>
          )}
        </div>
      </div>
    </AppShell>
  );
}
