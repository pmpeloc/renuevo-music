'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useActiveProfile } from '@/hooks/useActiveProfile';
import { useAir } from '@/hooks/useAir';
import { loadTracked } from '@/lib/sing/video/store';
import {
  Service,
  ServiceMember,
  ServiceSong,
  Profile,
  MemberRole,
  SERVICE_LABELS,
  SERVICE_DAY,
  ROLE_LABELS,
} from '@/types';
import { formatDate, getActiveProfileId, serviceDisplayName, firstName, toLocalDateKey } from '@/lib/utils';
import { loadChartedSongs } from '@/lib/chartStore';
import { keepPlayPage, keepService } from '@/lib/keepService';
import { READ_EVERY } from '@/lib/liveSongs';
import { createServiceWatch, type ServiceStatus, type ServiceWatch } from '@/lib/serviceWatch';
import { directorsInOrder } from '@/lib/serviceOrder';
import { buildWhatsAppText } from '@/lib/shareText';
import AddSongModal from '@/components/AddSongModal';
import AppShell from '@/components/AppShell';
import ConfirmDialog from '@/components/ConfirmDialog';
import PageHeader from '@/components/ui/PageHeader';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import Skeleton from '@/components/ui/Skeleton';
import TeamPanel from '@/components/service/TeamPanel';
import EditTeamSheet from '@/components/service/EditTeamSheet';
import { saveTeamChanges, type TeamEdit, type TeamSave, type TeamStore } from '@/lib/teamChanges';
import DirectorSongList from '@/components/service/DirectorSongList';
import AirNotice from '@/components/service/AirNotice';
import PlayChoice from '@/components/service/PlayChoice';
import HowTheySang from '@/components/service/HowTheySang';
import CopyListDialog from '@/components/service/CopyListDialog';
import ServiceNotice from '@/components/service/ServiceNotice';
import { notifyTeam as sendNotice } from '@/lib/notifyTeam';
import { useBlocked } from '@/hooks/useBlocked';
import { isDirectorRole } from '@/lib/serviceStatus';
import { blockedText } from '@/lib/teamStatus';
import { resumePaused } from '@/lib/teamStore';
import { Copy, RotateCw, Share2, UserCog } from 'lucide-react';


// "jueves", "sábado de jóvenes", "domingo de niños"… para el copy de las push
function serviceRefOf(svc: Service | null | undefined): string {
  if (!svc) return 'servicio';
  return svc.type === 'jueves'
    ? 'jueves'
    : `${SERVICE_DAY[svc.type].toLowerCase()} de ${SERVICE_LABELS[svc.type].toLowerCase()}`;
}

type SongEditor = { profileId: string; song: ServiceSong | null };

type ServiceData = {
  service: Service | null;
  members: ServiceMember[];
  songs: ServiceSong[];
  profiles: Profile[];
  /** `null` si no se pudieron leer: quedan los que ya estaban. */
  siblings: Service[] | null;
  charted: Set<string> | null;
};

/** Lee el servicio entero. Si falla el servicio, el equipo, las canciones o los perfiles, falla todo: no se usa a medias. */
async function readService(id: string, signal: AbortSignal): Promise<ServiceData> {
  const [svcRes, membersRes, songsRes, profilesRes, charted] = await Promise.all([
    supabase.from('services').select('*').eq('id', id).abortSignal(signal).maybeSingle(),
    supabase
      .from('service_members')
      .select('*, profile:profiles(*)')
      .eq('service_id', id)
      .abortSignal(signal),
    supabase
      .from('service_songs')
      .select('*, song:songs(*), profile:profiles(*)')
      .eq('service_id', id)
      .order('order_index')
      .abortSignal(signal),
    supabase.from('profiles').select('*').order('name').abortSignal(signal),
    loadChartedSongs(),
  ]);
  // 22P02: el id del link no es un uuid válido → es «no existe», no un error de red.
  if (svcRes.error?.code === '22P02') {
    return { service: null, members: [], songs: [], profiles: [], siblings: null, charted };
  }
  const error = svcRes.error ?? membersRes.error ?? songsRes.error ?? profilesRes.error;
  if (error) throw error;

  let siblings: Service[] | null = null;
  if (svcRes.data?.date) {
    const { data } = await supabase
      .from('services')
      .select('*')
      .eq('date', svcRes.data.date)
      .neq('id', id)
      .order('type')
      .abortSignal(signal);
    siblings = data;
  }
  return {
    service: svcRes.data,
    members: membersRes.data ?? [],
    songs: songsRes.data ?? [],
    profiles: profilesRes.data ?? [],
    siblings,
    charted,
  };
}

/** El equipo en la base, para guardar solo lo que cambió cada uno (`teamChanges.ts`). */
const teamStore = (id: string): TeamStore => ({
  async read(signal) {
    const { data, error } = await supabase
      .from('service_members')
      .select('*, profile:profiles(*)')
      .eq('service_id', id)
      .abortSignal(signal);
    if (error) throw error;
    return data;
  },
  async remove(members) {
    const { data, error } = await supabase
      .from('service_members')
      .delete()
      .in('id', members.map((m) => m.id))
      .select('id');
    if (error) throw error;
    return data;
  },
  // Si otro sumó a la misma persona en este instante, esa fila se saltea y no vuelve en la respuesta.
  async add(slots) {
    const { data, error } = await supabase
      .from('service_members')
      .upsert(
        slots.map((slot) => ({ service_id: id, ...slot })),
        { onConflict: 'service_id,profile_id,role', ignoreDuplicates: true },
      )
      .select('profile_id, role');
    if (error) throw error;
    return data;
  },
});

let channels = 0;

// Con `key`, cada servicio arranca de cero: del anterior no quedan datos, avisos ni modales.
export default function ServiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  return <ServiceDetail key={id} id={id} />;
}

function ServiceDetail({ id }: { id: string }) {
  const { profile, loading: profileLoading } = useActiveProfile();

  const [service, setService] = useState<Service | null>(null);
  const [members, setMembers] = useState<ServiceMember[]>([]);
  const [songs, setSongs] = useState<ServiceSong[]>([]);
  const [chartedSongs, setChartedSongs] = useState<Set<string> | null>(null);
  const [allProfiles, setAllProfiles] = useState<Profile[]>([]);
  const [siblingServices, setSiblingServices] = useState<Service[]>([]);
  const [{ notice, loaded, failed }, setStatus] = useState<ServiceStatus>({ notice: null, loaded: false, failed: false });
  const loading = !loaded && !failed;
  const watchRef = useRef<ServiceWatch | null>(null);
  const { air, control } = useAir(id);
  // Las que tienen pistas, y la que están por tocar.
  const [tracked, setTracked] = useState<Set<string>>(new Set());
  const [playing, setPlaying] = useState<ServiceSong | null>(null);

  const [songEditor, setSongEditor] = useState<SongEditor | null>(null);
  const [showEditTeam, setShowEditTeam] = useState(false);

  const [memberToRemove, setMemberToRemove] = useState<ServiceMember | null>(null);
  const [songToRemove, setSongToRemove] = useState<ServiceSong | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | undefined>();

  const [copyTarget, setCopyTarget] = useState<Service | null>(null);
  const [copying, setCopying] = useState(false);
  const [copyError, setCopyError] = useState<string | undefined>();

  const blocked = useBlocked(members.flatMap((m) => (isDirectorRole(m.role) && m.profile ? [m.profile] : [])));

  useEffect(keepPlayPage, []);

  const songIds = [...new Set(songs.map(({ song_id }) => song_id))].sort().join();
  useEffect(() => {
    let cancelled = false;
    loadTracked(songIds ? songIds.split(',') : []).then(
      (found) => !cancelled && setTracked(found),
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, [songIds]);

  // ── Cargar datos y mantenerlos al día ── (cuándo se relee y cuándo se avisa está en `serviceWatch.ts`)
  useEffect(() => {
    const watch = createServiceWatch({
      read: (signal) => readService(id, signal),
      onData({ service, members, songs, profiles, siblings, charted }) {
        setService(service);
        setMembers(members);
        setSongs(songs);
        setAllProfiles(profiles);
        if (siblings) setSiblingServices(siblings);
        if (charted) setChartedSongs(charted);
        if (!service) return;
        // Para tocar sin internet. No se espera, y si falla la pantalla sigue igual.
        const names = Object.fromEntries(profiles.map(({ id, name }) => [id, name]));
        void keepService(id, getActiveProfileId(), { songs, members, names });
      },
      onChange: setStatus,
    });
    watchRef.current = watch;

    let channel: ReturnType<typeof supabase.channel> | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;

    function connect() {
      const filter = `service_id=eq.${id}`;
      // Con otro nombre cada vez: si el anterior todavía se está cerrando, Supabase devuelve ese y no conecta.
      const mine = supabase.channel(`service-${id}-${++channels}`);
      channel = mine;
      mine
        .on('postgres_changes', { event: '*', schema: 'public', table: 'service_members', filter }, watch.refresh)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'service_songs', filter }, watch.refresh)
        // «SUBSCRIBED» puede llegar antes de que la base empiece a mandar los cambios: lo del medio se lee acá.
        .on('system', {}, ({ extension, status }: { extension?: string; status?: string }) => {
          if (mine !== channel || extension !== 'postgres_changes') return;
          if (status === 'ok') watch.refresh();
          else watch.dropped();
        })
        .subscribe((status) => {
          if (mine !== channel) return;
          if (status === 'SUBSCRIBED') return watch.subscribed();
          watch.dropped();
          // De los otros cortes se recupera solo; de este no.
          if (status === 'CLOSED') {
            channel = null;
            retry = setTimeout(connect, READ_EVERY);
          }
        });
    }

    const onVisibility = () => (document.visibilityState === 'visible' ? watch.show() : watch.hide());
    if (document.visibilityState !== 'visible') watch.hide();
    watch.start();
    connect();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', watch.online);
    window.addEventListener('offline', watch.offline);

    return () => {
      watch.stop();
      watchRef.current = null;
      clearTimeout(retry);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', watch.online);
      window.removeEventListener('offline', watch.offline);
      const closing = channel;
      channel = null;
      if (closing) void supabase.removeChannel(closing);
    };
  }, [id]);

  const notifyTeam = (message: string) =>
    sendNotice({ profile, service: { id, type: service?.type }, body: message });

  // Asignarse o quitarse a uno mismo no notifica a nadie
  async function notifyAssigned(profileId: string, role: MemberRole) {
    if (profileId !== profile?.id) {
      const assignedName =
        firstName(allProfiles.find((p) => p.id === profileId)?.name) || 'un miembro';
      await notifyTeam(
        role === 'coro'
          ? `${firstName(profile?.name)} asignó a ${assignedName} al coro del ${serviceRefOf(service)}`
          : `${firstName(profile?.name)} asignó a ${assignedName} para dirigir el ${serviceRefOf(service)}`,
      );
    }
  }

  async function notifyRemoved(removed: ServiceMember) {
    if (removed.profile_id !== profile?.id) {
      const removedName = firstName(removed.profile?.name) || 'un miembro';
      await notifyTeam(
        `${firstName(profile?.name)} quitó a ${removedName} del ${serviceRefOf(service)}`,
      );
    }
  }

  // ── Guardar equipo (solo lo que cambió esta persona, sobre lo que hay en la base) ──
  async function saveTeam(edit: TeamEdit): Promise<TeamSave> {
    const result = await saveTeamChanges(edit, teamStore(id));
    if (result.state === 'unread') return result;
    watchRef.current?.saved();
    void resumePaused(result.added.map(({ profile_id }) => profile_id));
    const notified = (async () => {
      for (const s of result.added) await notifyAssigned(s.profile_id, s.role);
      for (const m of result.removed) await notifyRemoved(m);
    })();
    // Si quedó a medias se avisa lo que sí se hizo, sin demorar el error en la hoja.
    if (result.state === 'saved') await notified;
    return result;
  }

  // ── Quitar miembro / canción (siempre confirmado) ──
  async function confirmRemoveMember() {
    if (!memberToRemove) return;
    setRemoving(true);
    setRemoveError(undefined);
    const { error } = await supabase.from('service_members').delete().eq('id', memberToRemove.id);
    setRemoving(false);
    if (error) {
      setRemoveError('No pudimos quitarlo. Probá de nuevo.');
      return;
    }
    const removed = memberToRemove;
    setMemberToRemove(null);
    watchRef.current?.saved();
    await notifyRemoved(removed);
  }

  async function confirmRemoveSong() {
    if (!songToRemove) return;
    setRemoving(true);
    setRemoveError(undefined);
    const { error } = await supabase.from('service_songs').delete().eq('id', songToRemove.id);
    setRemoving(false);
    if (error) {
      setRemoveError('No pudimos quitarla. Probá de nuevo.');
      return;
    }
    const songTitle = songToRemove.song?.title ?? 'una canción';
    setSongToRemove(null);
    setSongs((prev) => prev.filter((s) => s.id !== songToRemove.id));
    watchRef.current?.saved();
    await notifyTeam(
      `${firstName(profile?.name)} quitó "${songTitle}" del listado del ${serviceRefOf(service)}`,
    );
  }

  // ── Copiar lista a servicio hermano ──
  async function copyListToService(target: Service) {
    if (songs.length === 0) return;
    setCopying(true);
    setCopyError(undefined);
    const { error: deleteError } = await supabase
      .from('service_songs')
      .delete()
      .eq('service_id', target.id);
    if (deleteError) {
      setCopying(false);
      setCopyError('No pudimos copiar la lista. Probá de nuevo.');
      return;
    }
    const { data: targetMembers } = await supabase
      .from('service_members')
      .select('*')
      .eq('service_id', target.id);
    const targetMembersByRole = (targetMembers ?? []).reduce<Record<string, string>>(
      (acc, m) => {
        acc[m.role] = m.profile_id;
        return acc;
      },
      {},
    );
    const sourceMemberRoles = members.reduce<Record<string, string>>((acc, m) => {
      acc[m.profile_id] = m.role;
      return acc;
    }, {});
    const inserts = songs.map((ss, idx) => {
      const sourceRole = sourceMemberRoles[ss.profile_id] ?? null;
      const targetProfileId =
        sourceRole && targetMembersByRole[sourceRole]
          ? targetMembersByRole[sourceRole]
          : ss.profile_id;
      return {
        service_id: target.id,
        song_id: ss.song_id,
        profile_id: targetProfileId,
        key: ss.key,
        starts_in: ss.starts_in,
        notes: ss.notes,
        order_index: idx,
      };
    });
    const { error: insertError } = await supabase.from('service_songs').insert(inserts);
    setCopying(false);
    if (insertError) {
      setCopyError('La lista de destino quedó vacía y no pudimos copiar las canciones. Probá de nuevo.');
      return;
    }
    setCopyTarget(null);
    await notifyTeam(
      `${firstName(profile?.name)} copió el listado del ${serviceRefOf(service)} al ${serviceRefOf(target)}`,
    );
  }

  // Sin perfil todavía: useActiveProfile lo está cargando o redirige a «/».
  if (profileLoading || loading || !profile) {
    return (
      <AppShell>
        <div className='h-full overflow-y-auto'>
          <div
            role='status'
            aria-label='Cargando servicio'
            className='mx-auto flex max-w-[1200px] flex-col gap-5 px-4 pt-4 pb-8 lg:px-8 lg:pt-8'>
            <Skeleton className='h-11 w-24' />
            <Skeleton className='h-8 w-64' />
            <div className='flex flex-col gap-5 lg:grid lg:grid-cols-[320px_minmax(0,1fr)]'>
              <Skeleton className='h-48 rounded-[20px]' />
              <Skeleton className='h-64 rounded-[20px]' />
            </div>
          </div>
        </div>
      </AppShell>
    );
  }

  if (!service) {
    return (
      <AppShell>
        <div className='flex h-full items-center justify-center px-4'>
          {failed ? (
            <EmptyState
              title='No pudimos cargar el servicio'
              description='Revisá la conexión y probá de nuevo.'
              action={
                <Button
                  variant='primary'
                  icon={RotateCw}
                  onClick={() => watchRef.current?.retry()}>
                  Reintentar
                </Button>
              }
            />
          ) : (
            <EmptyState
              title='Este servicio no existe'
              description='Puede que el link esté mal o que el servicio se haya borrado.'
              action={
                <Link
                  href='/home'
                  className='inline-flex h-11 items-center justify-center rounded-xl bg-button px-4 text-[15px] font-semibold text-white hover:brightness-110'>
                  Ir a Inicio
                </Link>
              }
            />
          )}
        </div>
      </AppShell>
    );
  }

  const dateFormatted = formatDate(new Date(service.date + 'T12:00:00'));

  // ── Secciones de directores (la propia primero) ──
  const directors = directorsInOrder(members, profile.id);
  const coro = members.filter((m) => m.role === 'coro');
  const directorIds = new Set(directors.map((m) => m.profile_id));
  // Canciones cargadas por alguien que ya no dirige: no desaparecen.
  const orphanSongs = songs.filter((s) => !directorIds.has(s.profile_id));

  // Lo que ya se cantó, en el orden de la pantalla. En las que no tienen tono, se cuenta ahí en cuál la cantaron.
  const sung =
    service.date <= toLocalDateKey(new Date())
      ? [...new Set([...directors.flatMap((m) => songs.filter((s) => s.profile_id === m.profile_id)), ...orphanSongs])]
      : [];

  // ── Compartir en WhatsApp ── Un enlace y no `window.open`: el navegador puede bloquear la ventana sin avisar.
  const shareText = buildWhatsAppText({
    service,
    members,
    songs,
    url: `${window.location.origin}/service/${id}`,
    firstProfileId: profile.id,
  });
  const shareLink = { href: `https://wa.me/?text=${encodeURIComponent(shareText)}`, target: '_blank', rel: 'noopener noreferrer' };

  const canCopy = songs.length > 0 && siblingServices.length > 0;
  const copyButtons = siblingServices.map((sib) => (
    <Button
      key={sib.id}
      variant='secondary'
      icon={Copy}
      onClick={() => {
        setCopyError(undefined);
        setCopyTarget(sib);
      }}>
      Usar esta lista en {serviceDisplayName(sib.type)}
    </Button>
  ));

  return (
    <AppShell>
      <div className='h-full overflow-y-auto'>
        <div className='mx-auto flex max-w-[1200px] flex-col gap-5 px-4 pt-4 pb-8 lg:px-8 lg:pt-8'>
          <PageHeader
            back={{ href: '/home', label: 'Inicio' }}
            title={serviceDisplayName(service.type)}
            subtitle={`${dateFormatted} · ${songs.length} ${songs.length === 1 ? 'canción' : 'canciones'}`}
            actions={
              <>
                {canCopy && <div className='hidden gap-2 lg:flex'>{copyButtons}</div>}
                <a
                  {...shareLink}
                  aria-label='Compartir por WhatsApp'
                  title='Compartir por WhatsApp'
                  className='inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-xl font-semibold text-accent-text transition-[filter,background-color] hover:bg-surface-2 lg:bg-button lg:px-4 lg:text-[15px] lg:text-white lg:hover:bg-button lg:hover:brightness-110'>
                  <Share2 aria-hidden='true' className='size-[22px] lg:size-[18px]' />
                  <span className='hidden lg:inline'>Compartir por WhatsApp</span>
                </a>
              </>
            }
          />

          <div className='flex flex-col gap-5 lg:grid lg:grid-cols-[320px_minmax(0,1fr)] lg:items-start'>
            <TeamPanel
              directors={directors}
              coro={coro}
              currentProfileId={profile.id}
              onEditTeam={() => setShowEditTeam(true)}
              onRemoveMember={(member) => {
                setRemoveError(undefined);
                setMemberToRemove(member);
              }}
            />

            <div className='flex min-w-0 flex-col gap-5'>
              <ServiceNotice notice={notice} onRetry={() => watchRef.current?.retry()} />
              <AirNotice air={air} onStop={control.stop} />
              {directors.length === 0 ? (
                <section className='rounded-[20px] border border-border bg-surface'>
                  <EmptyState
                    title='Asigná quién dirige para cargar canciones'
                    description='Cada director arma su lista. Elegí quién dirige alabanzas y adoraciones.'
                    action={
                      <Button variant='primary' icon={UserCog} onClick={() => setShowEditTeam(true)}>
                        Editar equipo
                      </Button>
                    }
                  />
                </section>
              ) : (
                directors.map((member) => {
                  const isMe = member.profile_id === profile.id;
                  const missing = blocked.get(member.profile_id);
                  return (
                    <DirectorSongList
                      key={member.id}
                      title={`${firstName(member.profile?.name) || 'Sin nombre'}${isMe ? ' (vos)' : ''}`}
                      subtitle={ROLE_LABELS[member.role]}
                      profile={member.profile}
                      songs={songs.filter((s) => s.profile_id === member.profile_id)}
                      chartedSongs={chartedSongs}
                      tracked={tracked}
                      onPlay={setPlaying}
                      blocked={
                        missing && {
                          text: blockedText(missing, isMe ? null : firstName(member.profile?.name) || 'Esta persona'),
                          link: isMe ? { href: '/perfil', label: 'Completar' } : profile.lead ? { href: '/equipo', label: 'Ver en Equipo' } : undefined,
                        }
                      }
                      emptyText={isMe && !missing ? 'Todavía no cargaste canciones. Tocá «Agregar».' : 'Sin canciones todavía.'}
                      onAdd={() => setSongEditor({ profileId: member.profile_id, song: null })}
                      onEdit={(song) => setSongEditor({ profileId: member.profile_id, song })}
                    />
                  );
                })
              )}

              {orphanSongs.length > 0 && (
                <DirectorSongList
                  title='Sin director asignado'
                  subtitle='Las cargó alguien que ya no dirige este servicio'
                  warning
                  songs={orphanSongs}
                  chartedSongs={chartedSongs}
                  tracked={tracked}
                  onPlay={setPlaying}
                  emptyText=''
                  onEdit={(song) => setSongEditor({ profileId: song.profile_id, song })}
                />
              )}

              <HowTheySang songs={sung} profileId={profile.id} />

              {canCopy && <div className='flex flex-col gap-2 lg:hidden'>{copyButtons}</div>}
            </div>
          </div>
        </div>
      </div>

      {playing && (
        <PlayChoice
          title={playing.song?.title ?? 'Canción'}
          place={{ songId: playing.song_id, serviceId: id, itemId: playing.id }}
          sender={air.live && !air.mine ? firstName(air.live.name) || 'Otro dispositivo' : null}
          onClose={() => setPlaying(null)}
        />
      )}

      {showEditTeam && (
        <EditTeamSheet
          members={members}
          profiles={allProfiles}
          onClose={() => setShowEditTeam(false)}
          onSave={saveTeam}
        />
      )}

      {memberToRemove && (
        <ConfirmDialog
          title={`¿Quitar a ${firstName(memberToRemove.profile?.name) || 'este miembro'}?`}
          description={
            memberToRemove.role === 'coro'
              ? 'Deja de estar en el coro de este servicio.'
              : 'Deja de dirigir este servicio. Sus canciones quedan en la lista, bajo «Sin director asignado».'
          }
          cancelLabel='Cancelar'
          confirmLabel='Quitar'
          pendingLabel='Quitando…'
          pending={removing}
          error={removeError}
          onCancel={() => setMemberToRemove(null)}
          onConfirm={confirmRemoveMember}
        />
      )}

      {songToRemove && (
        <ConfirmDialog
          title='¿Quitar la canción?'
          description={`«${songToRemove.song?.title ?? 'Esta canción'}» sale del listado de este servicio.`}
          cancelLabel='Cancelar'
          confirmLabel='Quitar'
          pendingLabel='Quitando…'
          pending={removing}
          error={removeError}
          onCancel={() => setSongToRemove(null)}
          onConfirm={confirmRemoveSong}
        />
      )}

      {copyTarget && (
        <CopyListDialog
          target={copyTarget}
          songCount={songs.length}
          pending={copying}
          error={copyError}
          onCancel={() => setCopyTarget(null)}
          onConfirm={() => copyListToService(copyTarget)}
        />
      )}

      {/* ── AGREGAR / EDITAR CANCIÓN ── */}
      {songEditor && (
        <AddSongModal
          serviceId={id}
          profileId={songEditor.profileId}
          editingSong={songEditor.song}
          onClose={() => setSongEditor(null)}
          onRemove={
            songEditor.song
              ? () => {
                  setRemoveError(undefined);
                  setSongToRemove(songEditor.song);
                  setSongEditor(null);
                }
              : undefined
          }
          onSaved={(ss) => {
            const editing = !!songEditor.song;
            setSongs((prev) =>
              editing ? prev.map((s) => (s.id === ss.id ? ss : s)) : [...prev, ss],
            );
            watchRef.current?.saved();
            const songTitle = ss.song?.title ?? 'una canción';
            notifyTeam(
              editing
                ? `${firstName(profile.name)} actualizó "${songTitle}" en el listado del ${serviceRefOf(service)}`
                : `${firstName(profile.name)} agregó "${songTitle}" al listado del ${serviceRefOf(service)}`,
            );
          }}
        />
      )}
    </AppShell>
  );
}
