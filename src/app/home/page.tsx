'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, RotateCw } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useActiveProfile } from '@/hooks/useActiveProfile';
import { usePushSubscription } from '@/hooks/usePushSubscription';
import type { MemberRole, Service, ServiceMember } from '@/types';
import { addDays, formatDate, formatMonth, getWeekDays, toLocalDateKey } from '@/lib/utils';
import { isDirectorRole, pickNextService } from '@/lib/serviceStatus';
import AppShell from '@/components/AppShell';
import BrandLockup from '@/components/brand/BrandLockup';
import Avatar from '@/components/ui/Avatar';
import Button from '@/components/ui/Button';
import IconButton from '@/components/ui/IconButton';
import PageHeader from '@/components/ui/PageHeader';
import Skeleton from '@/components/ui/Skeleton';
import EmptyState from '@/components/ui/EmptyState';
import NextServiceCard from '@/components/home/NextServiceCard';
import PendingCard from '@/components/registration/PendingCard';
import SingCard from '@/components/home/SingCard';
import WeekStrip from '@/components/home/WeekStrip';
import WeekBoard from '@/components/home/WeekBoard';
import ServiceCard, { type ServiceCardData } from '@/components/home/ServiceCard';

type WeekRow = Service & {
  service_members: ServiceMember[] | null;
  service_songs: { id: string }[] | null;
};

type WeekState = { from: string; services: ServiceCardData[] | null };
// Guarda de qué perfil es: si cambia el perfil, el estado viejo no se muestra.
type NextState = { profileId: string } & (
  | { next: { service: Service; role: MemberRole } | null; mySongCount: number | null }
  | { error: true }
);

function startOfToday(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

export default function HomePage() {
  const { profile, loading: profileLoading } = useActiveProfile();
  // Al abrir la app, si los avisos ya están permitidos, confirma que el servidor tenga este dispositivo.
  // No pide permiso ni se los saca a otro perfil: eso solo pasa al activarlos desde Perfil.
  usePushSubscription(profile?.id);

  const [today] = useState(startOfToday);
  const [selected, setSelected] = useState(today);
  const [week, setWeek] = useState<WeekState | null>(null);
  const [nextState, setNextState] = useState<NextState | null>(null);
  const [attempt, setAttempt] = useState(0);

  const days = useMemo(() => getWeekDays(selected), [selected]);
  const from = toLocalDateKey(days[0]);
  const to = toLocalDateKey(days[6]);
  const profileId = profile?.id;

  // Una consulta por semana visible, con equipo y canciones embebidos.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      await supabase.rpc('generate_weekly_services', { week_start: from });
      // También la semana siguiente, así hay servicios al navegar hacia adelante.
      await supabase.rpc('generate_weekly_services', { week_start: toLocalDateKey(addDays(new Date(`${from}T00:00:00`), 7)) });
      const { data, error } = await supabase
        .from('services')
        .select('*, service_members(*, profile:profiles(*)), service_songs(id)')
        .gte('date', from)
        .lte('date', to)
        .order('date')
        .order('type');
      if (cancelled) return;
      setWeek({
        from,
        services: error
          ? null
          : (data as WeekRow[]).map(({ service_members, service_songs, ...service }) => ({
              service,
              members: service_members ?? [],
              songCount: service_songs?.length ?? 0,
            })),
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [from, to, attempt]);

  // Próximo servicio del perfil: sus asignaciones desde hoy y, si dirige, cuántas canciones cargó.
  useEffect(() => {
    if (!profileId) return;
    let cancelled = false;
    (async () => {
      const todayKey = toLocalDateKey(today);
      const { data, error } = await supabase
        .from('service_members')
        .select('*, service:services!inner(*)')
        .eq('profile_id', profileId)
        .gte('service.date', todayKey);
      if (error) {
        if (!cancelled) setNextState({ profileId, error: true });
        return;
      }
      const rows = data as (ServiceMember & { service: Service })[];
      const next = pickNextService(rows.map((r) => r.service), rows, profileId, todayKey);
      let mySongCount: number | null = 0;
      if (next && isDirectorRole(next.role)) {
        const { count, error: countError } = await supabase
          .from('service_songs')
          .select('id', { count: 'exact', head: true })
          .eq('service_id', next.service.id)
          .eq('profile_id', profileId);
        mySongCount = countError ? null : count ?? 0;
      }
      if (!cancelled) setNextState({ profileId, next, mySongCount });
    })();
    return () => {
      cancelled = true;
    };
  }, [profileId, today, attempt]);

  function retry() {
    setWeek(null);
    setNextState(null);
    setAttempt((n) => n + 1);
  }

  if (profileLoading || !profile) {
    return (
      <AppShell>
        <div
          role='status'
          aria-label='Cargando inicio'
          className='mx-auto flex max-w-[1200px] flex-col gap-6 px-4 pt-4 pb-8 lg:px-8 lg:pt-8'>
          <Skeleton className='h-11 w-40' />
          <Skeleton className='h-8 w-48' />
          <Skeleton className='h-28 rounded-[20px]' />
          <Skeleton className='h-20 rounded-[20px]' />
        </div>
      </AppShell>
    );
  }

  const weekLoading = week?.from !== from;
  const weekServices = (!weekLoading && week?.services) || [];
  const weekError = !weekLoading && week?.services === null;
  const selectedKey = toLocalDateKey(selected);
  const dayServices = weekServices.filter((s) => s.service.date === selectedKey);
  const serviceDays = weekLoading ? null : new Set(weekServices.map((s) => s.service.date));
  const next = nextState?.profileId === profileId ? nextState : null;

  return (
    <AppShell>
      <div className='h-full overflow-y-auto'>
        <div className='mx-auto flex max-w-[1200px] flex-col gap-6 px-4 pt-3 pb-8 lg:px-8 lg:pt-8'>
          <div className='flex items-center justify-between lg:hidden'>
            <BrandLockup size={32} />
            <Link
              href='/perfil'
              aria-label='Ir a tu perfil'
              className='inline-flex size-11 items-center justify-center rounded-full'>
              <Avatar profile={profile} size='md' />
            </Link>
          </div>

          <PageHeader title={`Hola, ${profile.name.split(' ')[0]}`} />

          {next === null ? (
            <Skeleton className='h-28 rounded-[20px]' />
          ) : 'error' in next ? (
            <div className='flex items-center justify-between gap-3 rounded-[20px] border border-border bg-surface p-4'>
              <p className='text-[15px] text-muted'>No pudimos cargar tu próximo servicio.</p>
              <Button variant='ghost' icon={RotateCw} onClick={retry}>
                Reintentar
              </Button>
            </div>
          ) : (
            <NextServiceCard next={next.next} mySongCount={next.mySongCount} today={today} />
          )}

          <PendingCard profile={profile} />

          <SingCard />

          <section aria-labelledby='semana-titulo' className='flex flex-col gap-3'>
            <div className='flex items-center justify-between gap-2'>
              <h2 id='semana-titulo' className='font-display text-lg font-semibold text-text capitalize'>
                {formatMonth(selected)}
              </h2>
              <div className='flex items-center gap-1'>
                <Button variant='secondary' onClick={() => setSelected(today)}>
                  Hoy
                </Button>
                <IconButton
                  label='Semana anterior'
                  icon={ChevronLeft}
                  onClick={() => setSelected((d) => addDays(d, -7))}
                />
                <IconButton
                  label='Semana siguiente'
                  icon={ChevronRight}
                  onClick={() => setSelected((d) => addDays(d, 7))}
                />
              </div>
            </div>

            {weekError ? (
              <EmptyState
                title='No pudimos cargar la semana'
                description='Revisá la conexión y probá de nuevo.'
                action={
                  <Button variant='primary' icon={RotateCw} onClick={retry}>
                    Reintentar
                  </Button>
                }
              />
            ) : (
              <>
                <div className='flex flex-col gap-4 lg:hidden'>
                  <WeekStrip
                    days={days}
                    selected={selected}
                    today={today}
                    onSelect={setSelected}
                    serviceDays={serviceDays}
                  />
                  <h3 className='text-[15px] font-semibold text-muted first-letter:uppercase'>
                    {formatDate(selected)}
                  </h3>
                  {weekLoading ? (
                    <div role='status' aria-label='Cargando servicios' className='flex flex-col gap-3'>
                      <Skeleton className='h-32 rounded-[18px]' />
                      <Skeleton className='h-32 rounded-[18px]' />
                    </div>
                  ) : dayServices.length > 0 ? (
                    <div className='flex flex-col gap-3'>
                      {dayServices.map((s) => (
                        <ServiceCard key={s.service.id} {...s} />
                      ))}
                    </div>
                  ) : (
                    <EmptyState
                      title='Sin servicios este día'
                      description='Hay servicios los jueves, sábados y domingos. Elegí un día con punto.'
                    />
                  )}
                </div>
                <div className='hidden lg:block'>
                  <WeekBoard days={days} today={today} services={weekServices} loading={weekLoading} />
                </div>
              </>
            )}
          </section>
        </div>
      </div>
    </AppShell>
  );
}
