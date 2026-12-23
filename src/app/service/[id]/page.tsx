'use client';
import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useActiveProfile } from '@/hooks/useActiveProfile';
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
import { formatDate, getActiveProfileId, serviceDisplayName } from '@/lib/utils';
import { loadChartedSongs } from '@/lib/chartStore';
import { keepPlayPage, keepService } from '@/lib/keepService';
import { directorsInOrder } from '@/lib/serviceOrder';
import { buildWhatsAppText } from '@/lib/shareText';
import AddSongModal from '@/components/AddSongModal';
import AppShell from '@/components/AppShell';
import ConfirmDialog from '@/components/ConfirmDialog';
import PageHeader from '@/components/ui/PageHeader';
import Button from '@/components/ui/Button';
import IconButton from '@/components/ui/IconButton';
import EmptyState from '@/components/ui/EmptyState';
import Skeleton from '@/components/ui/Skeleton';
import TeamPanel from '@/components/service/TeamPanel';
import EditTeamSheet from '@/components/service/EditTeamSheet';
import { computeTeamChanges, type TeamDraft } from '@/lib/teamChanges';
import DirectorSongList from '@/components/service/DirectorSongList';
import CopyListDialog from '@/components/service/CopyListDialog';
import { Copy, RotateCw, Share2, UserCog } from 'lucide-react';

const firstName = (name?: string | null) => name?.split(' ')[0] ?? '';

// "jueves", "sábado de jóvenes", "domingo de niños"… para el copy de las push
function serviceRefOf(svc: Service | null | undefined): string {
  if (!svc) return 'servicio';
  return svc.type === 'jueves'
    ? 'jueves'
    : `${SERVICE_DAY[svc.type].toLowerCase()} de ${SERVICE_LABELS[svc.type].toLowerCase()}`;
}

type SongEditor = { profileId: string; song: ServiceSong | null };

export default function ServiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { profile, loading: profileLoading } = useActiveProfile();

  const [service, setService] = useState<Service | null>(null);
  const [members, setMembers] = useState<ServiceMember[]>([]);
  const [songs, setSongs] = useState<ServiceSong[]>([]);
  const [chartedSongs, setChartedSongs] = useState<Set<string> | null>(null);
  const [allProfiles, setAllProfiles] = useState<Profile[]>([]);
  const [siblingServices, setSiblingServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const [songEditor, setSongEditor] = useState<SongEditor | null>(null);
  const [showEditTeam, setShowEditTeam] = useState(false);

  const [memberToRemove, setMemberToRemove] = useState<ServiceMember | null>(null);
  const [songToRemove, setSongToRemove] = useState<ServiceSong | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | undefined>();

  const [copyTarget, setCopyTarget] = useState<Service | null>(null);
  const [copying, setCopying] = useState(false);
  const [copyError, setCopyError] = useState<string | undefined>();

  // ── Cargar datos ── (el skeleton solo aparece en la primera carga; realtime refresca sin parpadeo)
  const loadData = useCallback(async () => {
    const [svcRes, membersRes, songsRes, profilesRes, charted] = await Promise.all([
      supabase.from('services').select('*').eq('id', id).maybeSingle(),
      supabase
        .from('service_members')
        .select('*, profile:profiles(*)')
        .eq('service_id', id),
      supabase
        .from('service_songs')
        .select('*, song:songs(*), profile:profiles(*)')
        .eq('service_id', id)
        .order('order_index'),
      supabase.from('profiles').select('*').order('name'),
      loadChartedSongs(),
    ]);
    // 22P02: el id del link no es un uuid válido → es «no existe», no un error de red.
    setLoadError(!!svcRes.error && svcRes.error.code !== '22P02');
    setService(svcRes.data);
    setMembers(membersRes.data ?? []);
    setSongs(songsRes.data ?? []);
    setAllProfiles(profilesRes.data ?? []);
    setChartedSongs(charted);
    // Para tocar sin internet. No se espera, y si falla la pantalla sigue igual.
    if (songsRes.data && membersRes.data) {
      const names = Object.fromEntries((profilesRes.data ?? []).map(({ id, name }) => [id, name]));
      void keepService(id, getActiveProfileId(), { songs: songsRes.data, members: membersRes.data, names });
    }

    if (svcRes.data?.date) {
      const { data: siblings } = await supabase
        .from('services')
        .select('*')
        .eq('date', svcRes.data.date)
        .neq('id', id)
        .order('type');
      setSiblingServices(siblings ?? []);
    }
    setLoading(false);
  }, [id]);

  // Corre al montar y cuando cambia el id (otro servicio): vuelve a mostrar el skeleton.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    loadData();
  }, [loadData]);

  useEffect(keepPlayPage, []);

  // ── Supabase Realtime ──
  useEffect(() => {
    const channel = supabase
      .channel(`service-${id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'service_members',
          filter: `service_id=eq.${id}`,
        },
        () => loadData(),
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'service_songs',
          filter: `service_id=eq.${id}`,
        },
        () => loadData(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [id, loadData]);

  function getProfileIcon(): string {
    if (profile?.photo_url) return profile.photo_url;
    const initials = profile?.initials ?? '?';
    const color = profile?.color ?? 'purple';
    const base = typeof window !== 'undefined' ? window.location.origin : '';
    return `${base}/api/avatar?initials=${encodeURIComponent(initials)}&color=${encodeURIComponent(color)}`;
  }

  async function notifyTeam(message: string) {
    try {
      await fetch('/api/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: service
            ? `${SERVICE_DAY[service.type]} — ${SERVICE_LABELS[service.type]}`
            : 'Renuevo Music',
          body: message,
          url: `/service/${id}`,
          icon: getProfileIcon(),
          tag: `service-${id}`,
          excludeProfileId: profile?.id,
        }),
      });
    } catch {
      /* silencioso */
    }
  }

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

  // ── Guardar equipo (diferencia entre el borrador y lo asignado) ──
  async function saveTeam(draft: TeamDraft): Promise<boolean> {
    const { toRemove, toAdd } = computeTeamChanges(members, draft);

    if (toRemove.length > 0) {
      const { error } = await supabase
        .from('service_members')
        .delete()
        .in('id', toRemove.map((m) => m.id));
      if (error) return false;
    }
    if (toAdd.length > 0) {
      const { error } = await supabase
        .from('service_members')
        .insert(toAdd.map((w) => ({ service_id: id, ...w })));
      if (error) {
        loadData();
        return false;
      }
    }
    loadData();
    for (const w of toAdd) await notifyAssigned(w.profile_id, w.role);
    for (const m of toRemove) await notifyRemoved(m);
    return true;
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
    loadData();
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
    loadData();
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

  // ── Compartir en WhatsApp ──
  function shareToWhatsApp() {
    if (!service) return;
    const text = buildWhatsAppText({
      service,
      members,
      songs,
      url: `${window.location.origin}/service/${id}`,
      firstProfileId: profile?.id,
    });
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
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
          {loadError ? (
            <EmptyState
              title='No pudimos cargar el servicio'
              description='Revisá la conexión y probá de nuevo.'
              action={
                <Button
                  variant='primary'
                  icon={RotateCw}
                  onClick={() => {
                    setLoading(true);
                    loadData();
                  }}>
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
                <IconButton
                  label='Compartir por WhatsApp'
                  icon={Share2}
                  onClick={shareToWhatsApp}
                  className='text-accent-text lg:hidden'
                />
                {/* ponytail: wrapper porque `hidden` pierde contra el inline-flex propio de Button */}
                <div className='hidden lg:block'>
                  <Button variant='primary' icon={Share2} onClick={shareToWhatsApp}>
                    Compartir por WhatsApp
                  </Button>
                </div>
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
                  return (
                    <DirectorSongList
                      key={member.id}
                      title={`${firstName(member.profile?.name) || 'Sin nombre'}${isMe ? ' (vos)' : ''}`}
                      subtitle={ROLE_LABELS[member.role]}
                      profile={member.profile}
                      songs={songs.filter((s) => s.profile_id === member.profile_id)}
                      chartedSongs={chartedSongs}
                      emptyText={isMe ? 'Todavía no cargaste canciones. Tocá «Agregar».' : 'Sin canciones todavía.'}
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
                  emptyText=''
                  onEdit={(song) => setSongEditor({ profileId: song.profile_id, song })}
                />
              )}

              {canCopy && <div className='flex flex-col gap-2 lg:hidden'>{copyButtons}</div>}
            </div>
          </div>
        </div>
      </div>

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
