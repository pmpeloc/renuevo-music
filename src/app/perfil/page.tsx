'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeftRight,
  Bell,
  Camera,
  Check,
  ChevronRight,
  Download,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import StepList from '@/components/registration/StepList';
import MyVoice from '@/components/sing/MyVoice';
import { supabase } from '@/lib/supabase';
import { PROFILE_UPDATED_EVENT, useActiveProfile } from '@/hooks/useActiveProfile';
import { useSings } from '@/hooks/useSings';
import { usePWAInstall } from '@/hooks/usePWAInstall';
import { usePushSubscription } from '@/hooks/usePushSubscription';
import {
  AVATAR_COLORS,
  AVATAR_COLOR_LIST,
  DUTIES,
  INSTRUMENTS,
  ROLE_LABELS,
  type AvatarColor,
  type Duty,
  type Profile,
} from '@/types';
import { iconOf } from '@/lib/notifyTeam';
import { clearActiveProfileId, formatDate, getInitials, serviceDisplayName, toLocalDateKey } from '@/lib/utils';
import { orderMyServices, type ServiceHistoryItem } from '@/lib/profileServices';
import AppShell from '@/components/AppShell';
import ConfirmDialog from '@/components/ConfirmDialog';
import { InstallGuideSheet } from '@/components/PWAInstallButton';
import Avatar from '@/components/ui/Avatar';
import Button from '@/components/ui/Button';
import Chip from '@/components/ui/Chip';
import IconButton from '@/components/ui/IconButton';
import PageHeader from '@/components/ui/PageHeader';
import Sheet from '@/components/ui/Sheet';
import Skeleton from '@/components/ui/Skeleton';
import Switch from '@/components/ui/Switch';

const COLOR_NAMES: Record<AvatarColor, string> = {
  purple: 'Violeta',
  teal: 'Turquesa',
  coral: 'Coral',
  blue: 'Azul',
  pink: 'Rosa',
  amber: 'Ámbar',
};

const DUTY_LABELS: Record<Duty, string> = {
  dirijo: 'Dirijo',
  coro: 'Canto en el coro',
  instrumento: 'Toco un instrumento',
  otra: 'Otra tarea (sonido, medios)',
};

type ServiceRow = {
  service_id: string;
  role: ServiceHistoryItem['role'];
  service: { date: string; type: ServiceHistoryItem['type'] } | null;
};

const SAVE_ERROR = 'No pudimos guardar. Probá de nuevo.';

function Card({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className='flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 lg:p-5'>
      <h2 className='font-display text-base font-semibold text-text'>{title}</h2>
      {children}
    </section>
  );
}

export default function PerfilPage() {
  const router = useRouter();
  const { profile, loading: profileLoading } = useActiveProfile();

  if (profileLoading || !profile) {
    return (
      <AppShell>
        <div
          role='status'
          aria-label='Cargando perfil'
          className='mx-auto flex max-w-[1000px] flex-col gap-4 px-4 pt-4 pb-8 lg:px-8 lg:pt-8'>
          <Skeleton className='h-8 w-40' />
          <Skeleton className='h-48 rounded-2xl' />
          <Skeleton className='h-32 rounded-2xl' />
        </div>
      </AppShell>
    );
  }

  return <PerfilScreen key={profile.id} initial={profile} onLeave={() => router.replace('/')} />;
}

function PerfilScreen({ initial, onLeave }: { initial: Profile; onLeave: () => void }) {
  const [me, setMe] = useState<Profile>(initial);
  const sings = useSings(me);
  const { installState, triggerInstall } = usePWAInstall();
  const push = usePushSubscription(me.id);

  // ── Nombre ──
  const [editingName, setEditingName] = useState(false);
  const [nameValue, setNameValue] = useState(me.name);
  const [savingName, setSavingName] = useState(false);

  // Los guardados de «Qué hacés» salen de a uno: el último toque es el que queda.
  const savingDuties = useRef<Promise<unknown>>(Promise.resolve());

  // ── Foto ──
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [showPhotoMenu, setShowPhotoMenu] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [showRemovePhoto, setShowRemovePhoto] = useState(false);
  const [removingPhoto, setRemovingPhoto] = useState(false);

  // ── Servicios ──
  const [services, setServices] = useState<ServiceHistoryItem[] | null>(null);
  const [servicesError, setServicesError] = useState(false);

  // ── Avisos / instalación ──
  const [pushBusy, setPushBusy] = useState(false);
  const [showInstallGuide, setShowInstallGuide] = useState(false);

  // ── Eliminar ──
  const [showDelete, setShowDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Un solo mensaje de error para los guardados y acciones de esta pantalla.
  const [error, setError] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [removeError, setRemoveError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error: loadError } = await supabase
        .from('service_members')
        .select('service_id, role, service:services(date, type)')
        .eq('profile_id', initial.id);
      if (cancelled) return;
      if (loadError) {
        setServicesError(true);
        return;
      }
      const items = ((data ?? []) as unknown as ServiceRow[])
        .filter((row) => row.service)
        .map((row) => ({
          service_id: row.service_id,
          date: row.service!.date,
          type: row.service!.type,
          role: row.role,
        }));
      setServices(orderMyServices(items, toLocalDateKey(new Date())));
    })();
    return () => {
      cancelled = true;
    };
  }, [initial.id]);

  async function updateProfile(patch: Partial<Profile>): Promise<boolean> {
    const { error: updateError } = await supabase.from('profiles').update(patch).eq('id', me.id);
    if (updateError) {
      setError(SAVE_ERROR);
      return false;
    }
    setError('');
    setMe((prev) => ({ ...prev, ...patch }));
    window.dispatchEvent(new Event(PROFILE_UPDATED_EVENT));
    return true;
  }

  async function saveName() {
    const name = nameValue.trim();
    if (!name) return;
    if (name === me.name) {
      setEditingName(false);
      return;
    }
    setSavingName(true);
    const ok = await updateProfile({ name, initials: getInitials(name) });
    setSavingName(false);
    if (ok) setEditingName(false);
  }

  function cancelName() {
    setEditingName(false);
    setNameValue(me.name);
    setError('');
  }

  function saveColor(color: AvatarColor) {
    if (color === me.color) return;
    void updateProfile({ color });
  }

  function saveInstrument(instrument: string) {
    void updateProfile({ instrument: me.instrument === instrument ? null : instrument });
  }

  async function toggleDuty(duty: Duty) {
    const before = me.duties;
    const duties = before?.includes(duty) ? before.filter((d) => d !== duty) : [...(before ?? []), duty];
    // Se marca en el momento: así, dos toques seguidos no se pisan.
    setMe((prev) => ({ ...prev, duties }));
    const saved = savingDuties.current.then(() => updateProfile({ duties }));
    savingDuties.current = saved;
    if (!(await saved)) setMe((prev) => ({ ...prev, duties: before }));
  }

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setUploadingPhoto(true);
    setError('');
    try {
      const ext = file.name.split('.').pop() ?? 'jpg';
      const path = `${me.id}/avatar.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(path, file, { upsert: true, contentType: file.type });
      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage.from('avatars').getPublicUrl(path);
      const photoUrl = `${urlData.publicUrl}?t=${Date.now()}`;
      await updateProfile({ photo_url: photoUrl });
    } catch (err) {
      console.error('Upload error:', err);
      setError('No pudimos subir la foto. Probá de nuevo.');
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function confirmRemovePhoto() {
    setRemovingPhoto(true);
    setRemoveError('');
    const { error: updateError } = await supabase.from('profiles').update({ photo_url: null }).eq('id', me.id);
    setRemovingPhoto(false);
    if (updateError) {
      setRemoveError('No pudimos quitar la foto. Probá de nuevo.');
      return;
    }
    setMe((prev) => ({ ...prev, photo_url: null }));
    window.dispatchEvent(new Event(PROFILE_UPDATED_EVENT));
    setShowRemovePhoto(false);
  }

  async function togglePush(next: boolean) {
    setPushBusy(true);
    setError('');
    try {
      if (next) {
        const ok = await push.subscribe();
        if (!ok) setError('No se activaron los avisos. Revisá el permiso de notificaciones del navegador.');
      } else {
        await push.unsubscribe();
      }
    } catch (err) {
      console.warn('Push toggle error:', err);
      setError('No pudimos cambiar los avisos. Probá de nuevo.');
    } finally {
      window.dispatchEvent(new Event(PROFILE_UPDATED_EVENT));
      setPushBusy(false);
    }
  }

  function switchProfile() {
    clearActiveProfileId();
    onLeave();
  }

  async function confirmDelete() {
    setDeleting(true);
    setDeleteError('');
    const steps = [
      supabase.from('service_members').delete().eq('profile_id', me.id),
      supabase.from('push_subscriptions').delete().eq('profile_id', me.id),
    ];
    for (const step of steps) {
      const { error: stepError } = await step;
      if (stepError) {
        setDeleting(false);
        setDeleteError('No pudimos eliminar tu perfil. Probá de nuevo.');
        return;
      }
    }
    const { error: profileError } = await supabase.from('profiles').delete().eq('id', me.id);
    if (profileError) {
      setDeleting(false);
      setDeleteError('No pudimos eliminar tu perfil. Probá de nuevo.');
      return;
    }
    clearActiveProfileId();
    onLeave();
  }

  const hasPhoto = !!me.photo_url;
  async function sendTestNotice() {
    setError('');
    try {
      if (!(await push.sendTest(iconOf(me)))) throw new Error('No salió');
    } catch {
      setError('No pudimos mandar el aviso de prueba. Probá de nuevo.');
    }
  }

  const pushDenied = push.permission === 'denied';
  const pushUnsupported = push.permission === 'unsupported';

  return (
    <AppShell>
      <div className='h-full overflow-y-auto'>
        <div className='mx-auto flex max-w-[1000px] flex-col gap-5 px-4 pt-4 pb-10 lg:px-8 lg:pt-8'>
          <PageHeader title='Perfil' />

          {error && (
            <p role='alert' className='rounded-xl border border-border bg-surface px-4 py-3 text-sm text-danger'>
              {error}
            </p>
          )}

          <StepList
            profile={initial}
            push={push}
            installState={installState}
            onPhoto={() => setShowPhotoMenu(true)}
            onDuties={() => document.getElementById('que-haces')?.scrollIntoView({ block: 'center' })}
          />

          <div className='flex flex-col gap-5 lg:grid lg:grid-cols-2 lg:items-start'>
            <div className='flex flex-col gap-5'>
              {/* Identidad */}
              <section className='flex flex-col items-center gap-4 rounded-2xl border border-border bg-surface p-5'>
                <div className='relative'>
                  <Avatar profile={me} size='xl' />
                  {uploadingPhoto && (
                    <span className='absolute inset-0 flex items-center justify-center rounded-full bg-black/50'>
                      <Loader2 size={22} aria-hidden='true' className='animate-spin text-white motion-reduce:animate-none' />
                    </span>
                  )}
                  <button
                    type='button'
                    aria-label='Cambiar foto'
                    title='Cambiar foto'
                    disabled={uploadingPhoto}
                    onClick={() => setShowPhotoMenu(true)}
                    className='absolute -right-1 -bottom-1 flex size-11 items-center justify-center rounded-full border-2 border-surface bg-button text-white disabled:opacity-50'>
                    <Camera size={20} aria-hidden='true' />
                  </button>
                </div>

                {editingName ? (
                  <form
                    className='flex w-full max-w-xs items-center gap-1'
                    onSubmit={(event) => {
                      event.preventDefault();
                      void saveName();
                    }}>
                    <input
                      value={nameValue}
                      onChange={(event) => setNameValue(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Escape') cancelName();
                      }}
                      aria-label='Tu nombre'
                      maxLength={40}
                      autoFocus
                      autoComplete='off'
                      className='input-ring h-12 min-w-0 flex-1 rounded-xl border border-field-border bg-bg px-3.5 text-center text-base text-text'
                    />
                    <IconButton label='Guardar nombre' icon={Check} type='submit' disabled={savingName || !nameValue.trim()} />
                    <IconButton label='Cancelar' icon={X} onClick={cancelName} disabled={savingName} />
                  </form>
                ) : (
                  <div className='flex items-center gap-1'>
                    <p className='min-w-0 truncate font-display text-xl font-semibold text-text'>{me.name}</p>
                    <IconButton label='Editar nombre' icon={Pencil} onClick={() => setEditingName(true)} />
                  </div>
                )}

                {me.instrument && <p className='-mt-2 text-sm text-muted'>{me.instrument}</p>}

                {!hasPhoto && (
                  <div className='flex flex-col items-center gap-2'>
                    <p className='text-sm text-muted'>Color del avatar</p>
                    <div role='group' aria-label='Color del avatar' className='flex flex-wrap justify-center gap-1'>
                      {AVATAR_COLOR_LIST.map((color) => {
                        const selected = me.color === color;
                        return (
                          <button
                            key={color}
                            type='button'
                            aria-label={COLOR_NAMES[color]}
                            aria-pressed={selected}
                            onClick={() => saveColor(color)}
                            className='flex size-11 items-center justify-center rounded-full'>
                            <span
                              className={`flex size-8 items-center justify-center rounded-full ${
                                selected ? 'ring-2 ring-brand ring-offset-2 ring-offset-surface' : ''
                              }`}
                              style={{ backgroundColor: AVATAR_COLORS[color].bg, color: AVATAR_COLORS[color].text }}>
                              {selected && <Check size={18} aria-hidden='true' />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>

              {/* Qué hacés en el equipo */}
              <Card id='que-haces' title='Qué hacés en el equipo'>
                <p className='text-[15px] text-muted'>Marcá todo lo que corresponda.</p>
                <div className='flex flex-wrap gap-2'>
                  {DUTIES.map((duty) => (
                    <Chip key={duty} pressed={Boolean(me.duties?.includes(duty))} onClick={() => void toggleDuty(duty)}>
                      {DUTY_LABELS[duty]}
                    </Chip>
                  ))}
                </div>
                {(me.duties?.includes('instrumento') || me.instrument) && (
                  <div role='group' aria-labelledby='instrumento-titulo' className='flex flex-col gap-2 border-t border-border pt-3'>
                    <p id='instrumento-titulo' className='text-[15px] font-semibold text-text'>
                      Cuál tocás
                    </p>
                    <div className='flex flex-wrap gap-2'>
                      {INSTRUMENTS.map((instrument) => (
                        <Chip
                          key={instrument}
                          pressed={me.instrument === instrument}
                          onClick={() => saveInstrument(instrument)}>
                          {instrument}
                        </Chip>
                      ))}
                    </div>
                  </div>
                )}
              </Card>

              {sings && (
                <Card title='Mi voz'>
                  <MyVoice profile={initial} />
                </Card>
              )}
            </div>

            <div className='flex flex-col gap-5'>
              {/* Tus servicios */}
              <Card title='Tus servicios'>
                {servicesError ? (
                  <p role='alert' className='text-sm text-danger'>
                    No pudimos cargar tus servicios.
                  </p>
                ) : services === null ? (
                  <div role='status' aria-label='Cargando servicios' className='flex flex-col gap-2'>
                    <Skeleton className='h-14' />
                    <Skeleton className='h-14' />
                  </div>
                ) : services.length === 0 ? (
                  <p className='text-[15px] text-muted'>Todavía no estás en ningún servicio.</p>
                ) : (
                  <ul className='flex flex-col gap-1'>
                    {services.map((item) => (
                      <li key={item.service_id}>
                        <Link
                          href={`/service/${item.service_id}`}
                          className='flex min-h-14 items-center gap-3 rounded-xl px-2 py-2 hover:bg-surface-2'>
                          <div className='min-w-0 flex-1'>
                            <p className='truncate text-[15px] font-semibold text-text'>{serviceDisplayName(item.type)}</p>
                            <p className='text-sm text-muted'>
                              {formatDate(new Date(`${item.date}T12:00:00`))} · {ROLE_LABELS[item.role]}
                            </p>
                          </div>
                          <ChevronRight size={18} aria-hidden='true' className='shrink-0 text-muted' />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              {/* App */}
              <Card title='App'>
                <div className='flex flex-col divide-y divide-border'>
                  {!pushUnsupported && (
                    <div className='flex items-center gap-3 py-2'>
                      <Bell size={20} aria-hidden='true' className='shrink-0 text-accent-text' />
                      <div className='min-w-0 flex-1'>
                        <p className='text-[15px] font-semibold text-text'>Avisos del equipo</p>
                        <p className='text-sm text-muted'>
                          {pushDenied
                            ? 'Están bloqueados en tu navegador. Activalos desde su configuración.'
                            : 'Te avisamos cuando se arma o cambia una lista.'}
                        </p>
                      </div>
                      {pushBusy ? (
                        <Loader2 size={20} aria-hidden='true' className='animate-spin text-muted motion-reduce:animate-none' />
                      ) : (
                        <Switch
                          label='Avisos del equipo'
                          checked={push.active && push.permission === 'granted'}
                          disabled={pushDenied || push.permission === 'unknown'}
                          onChange={togglePush}
                        />
                      )}
                    </div>
                  )}
                  {push.active && push.permission === 'granted' && (
                    <div className='py-2'>
                      <Button variant='secondary' className='w-full' onClick={sendTestNotice}>
                        Enviarme un aviso de prueba
                      </Button>
                    </div>
                  )}

                  {(installState === 'ready' || installState === 'ios') && (
                    <div className='flex items-center gap-3 py-2'>
                      <Download size={20} aria-hidden='true' className='shrink-0 text-accent-text' />
                      <div className='min-w-0 flex-1'>
                        <p className='text-[15px] font-semibold text-text'>Instalar la app</p>
                        <p className='text-sm text-muted'>Abrila desde tu pantalla de inicio.</p>
                      </div>
                      <Button
                        variant='secondary'
                        onClick={installState === 'ios' ? () => setShowInstallGuide(true) : triggerInstall}>
                        Instalar
                      </Button>
                    </div>
                  )}
                  {installState === 'installed' && (
                    <div className='flex items-center gap-3 py-2'>
                      <Check size={20} aria-hidden='true' className='shrink-0 text-accent-text' />
                      <p className='text-[15px] text-text'>Ya estás usando la app instalada.</p>
                    </div>
                  )}

                  <div className='flex items-center gap-3 py-2'>
                    <ArrowLeftRight size={20} aria-hidden='true' className='shrink-0 text-accent-text' />
                    <p className='min-w-0 flex-1 text-[15px] font-semibold text-text'>Cambiar de perfil</p>
                    <Button variant='secondary' onClick={switchProfile}>
                      Cambiar
                    </Button>
                  </div>
                </div>
              </Card>

              <Button variant='secondary' icon={Trash2} className='w-full text-danger' onClick={() => setShowDelete(true)}>
                Eliminar mi perfil
              </Button>
            </div>
          </div>
        </div>
      </div>

      <input ref={cameraInputRef} type='file' accept='image/*' capture='user' className='hidden' onChange={handleFileChange} />
      <input ref={galleryInputRef} type='file' accept='image/*' className='hidden' onChange={handleFileChange} />

      <Sheet open={showPhotoMenu} onClose={() => setShowPhotoMenu(false)} title='Foto de perfil'>
        <div className='flex flex-col gap-2 pt-2'>
          <Button
            variant='secondary'
            icon={Camera}
            className='w-full justify-start'
            onClick={() => {
              setShowPhotoMenu(false);
              setTimeout(() => cameraInputRef.current?.click(), 50);
            }}>
            Tomar foto
          </Button>
          <Button
            variant='secondary'
            icon={ImageIcon}
            className='w-full justify-start'
            onClick={() => {
              setShowPhotoMenu(false);
              setTimeout(() => galleryInputRef.current?.click(), 50);
            }}>
            Elegir de la galería
          </Button>
          {hasPhoto && (
            <Button
              variant='secondary'
              icon={Trash2}
              className='w-full justify-start text-danger'
              onClick={() => {
                setShowPhotoMenu(false);
                setRemoveError('');
                setShowRemovePhoto(true);
              }}>
              Quitar foto
            </Button>
          )}
        </div>
      </Sheet>

      {showRemovePhoto && (
        <ConfirmDialog
          title='Quitar foto'
          description='Vas a volver a ver tus iniciales en lugar de la foto. Podés subir otra cuando quieras.'
          cancelLabel='Cancelar'
          confirmLabel='Quitar foto'
          pendingLabel='Quitando...'
          error={removeError}
          pending={removingPhoto}
          onCancel={() => setShowRemovePhoto(false)}
          onConfirm={confirmRemovePhoto}
        />
      )}

      {showDelete && (
        <ConfirmDialog
          title='Eliminar mi perfil'
          description='Esta acción no se puede deshacer. Se borran tu perfil y tus participaciones en los servicios.'
          cancelLabel='Cancelar'
          confirmLabel='Eliminar mi perfil'
          pendingLabel='Eliminando...'
          confirmWord='eliminar'
          error={deleteError}
          pending={deleting}
          onCancel={() => setShowDelete(false)}
          onConfirm={confirmDelete}
        />
      )}

      <InstallGuideSheet open={showInstallGuide} onClose={() => setShowInstallGuide(false)} />
    </AppShell>
  );
}
