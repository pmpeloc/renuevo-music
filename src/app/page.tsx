'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { Profile, AVATAR_COLORS, AvatarColor } from '@/types';
import { getInitials, setActiveProfileId, getActiveProfileId } from '@/lib/utils';
import Avatar from '@/components/ui/Avatar';
import Button from '@/components/ui/Button';
import Sheet from '@/components/ui/Sheet';
import Skeleton from '@/components/ui/Skeleton';
import EmptyState from '@/components/ui/EmptyState';
import BrandLockup from '@/components/brand/BrandLockup';
import { Plus, RotateCw, User } from 'lucide-react';

// Solo cuatro colores visualmente distintos (teal ≡ azul y coral ≡ rosa).
const COLOR_OPTIONS: { value: AvatarColor; label: string }[] = [
  { value: 'purple', label: 'Violeta' },
  { value: 'blue', label: 'Azul' },
  { value: 'pink', label: 'Rosa' },
  { value: 'amber', label: 'Ámbar' },
];

export default function ProfileSelectionPage() {
  const router = useRouter();
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState<AvatarColor>('purple');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState(false);

  useEffect(() => {
    const id = getActiveProfileId();
    if (id) router.replace('/home');
  }, [router]);

  const loadProfiles = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: true });
    if (error) setLoadError(true);
    else setProfiles(data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadProfiles();
  }, [loadProfiles]);

  function selectProfile(profile: Profile) {
    setActiveProfileId(profile.id);
    router.push('/home');
  }

  function closeCreate() {
    setShowCreate(false);
    setCreateError(false);
  }

  async function createProfile() {
    const name = newName.trim();
    if (!name || creating) return;
    setCreating(true);
    setCreateError(false);
    const { data, error } = await supabase
      .from('profiles')
      .insert({ name, initials: getInitials(name), color: newColor })
      .select()
      .single();
    if (error || !data) {
      setCreateError(true);
      setCreating(false);
      return;
    }
    // El perfil nuevo queda seleccionado y se entra directo.
    setActiveProfileId(data.id);
    router.push('/home');
  }

  const trimmedName = newName.trim();
  const previewColors = AVATAR_COLORS[newColor];

  return (
    <main className='flex min-h-full flex-col items-center gap-10 bg-bg px-6 pt-16 pb-8 text-text lg:justify-center lg:pt-8'>
      <div className='flex flex-col items-center gap-7'>
        <BrandLockup size={56} large />
        <h1 className='font-display text-[26px] font-bold'>¿Quién sos?</h1>
      </div>

      {loading ? (
        <div className='grid w-full max-w-md grid-cols-3 gap-x-3 gap-y-5' aria-busy='true'>
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className='flex flex-col items-center gap-2.5'>
              <Skeleton className='size-[84px] rounded-full' />
              <Skeleton className='h-4 w-16' />
            </div>
          ))}
        </div>
      ) : loadError ? (
        <EmptyState
          title='No pudimos cargar los perfiles'
          description='Revisá tu conexión y probá de nuevo.'
          action={
            <Button variant='secondary' icon={RotateCw} onClick={loadProfiles}>
              Reintentar
            </Button>
          }
        />
      ) : (
        <div className='grid w-full max-w-md grid-cols-3 gap-x-3 gap-y-5'>
          {profiles.map((profile) => (
            <button
              key={profile.id}
              type='button'
              onClick={() => selectProfile(profile)}
              className='flex flex-col items-center gap-2.5 rounded-xl text-[15px] text-text'>
              <Avatar profile={profile} size='lg' />
              <span className='w-full truncate text-center'>{profile.name}</span>
            </button>
          ))}
          <button
            type='button'
            onClick={() => setShowCreate(true)}
            className='flex flex-col items-center gap-2.5 rounded-xl text-[15px] text-muted hover:text-text'>
            <span className='flex size-[84px] items-center justify-center rounded-full border-2 border-dashed border-border-strong'>
              <Plus size={22} aria-hidden='true' />
            </span>
            Nuevo perfil
          </button>
        </div>
      )}

      <Sheet
        open={showCreate}
        onClose={closeCreate}
        title='Nuevo perfil'
        footer={
          <Button
            variant='primary'
            size='lg'
            type='submit'
            form='new-profile-form'
            className='w-full'
            loading={creating}
            disabled={!trimmedName}>
            {creating ? 'Creando…' : 'Crear perfil'}
          </Button>
        }>
        <form
          id='new-profile-form'
          onSubmit={(e) => {
            e.preventDefault();
            createProfile();
          }}
          className='flex flex-col gap-5'>
          <div className='flex justify-center'>
            {trimmedName ? (
              <Avatar
                profile={{
                  name: trimmedName,
                  initials: getInitials(trimmedName),
                  color: newColor,
                  photo_url: null,
                }}
                size='lg'
              />
            ) : (
              <span
                aria-hidden='true'
                className='flex size-[84px] items-center justify-center rounded-full'
                style={{ backgroundColor: previewColors.bg, color: previewColors.text }}>
                <User size={22} />
              </span>
            )}
          </div>

          <div className='flex flex-col gap-2'>
            <label htmlFor='new-profile-name' className='text-sm font-semibold text-text'>
              Nombre y apellido
            </label>
            <input
              id='new-profile-name'
              type='text'
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder='Ej: Juan García'
              autoComplete='name'
              className='input-ring h-12 w-full rounded-xl border border-field-border bg-bg px-3.5 text-base text-text'
            />
          </div>

          <div className='flex flex-col gap-2'>
            <span id='new-profile-color' className='text-sm font-semibold text-text'>
              Color del avatar
            </span>
            <div role='radiogroup' aria-labelledby='new-profile-color' className='flex gap-2'>
              {COLOR_OPTIONS.map(({ value, label }) => {
                const colors = AVATAR_COLORS[value];
                const selected = newColor === value;
                return (
                  <button
                    key={value}
                    type='button'
                    role='radio'
                    aria-checked={selected}
                    aria-label={label}
                    onClick={() => setNewColor(value)}
                    className='flex size-11 items-center justify-center rounded-full'>
                    <span
                      className={`size-9 rounded-full border-2 ${selected ? 'ring-2 ring-accent-text ring-offset-2 ring-offset-surface' : ''}`}
                      style={{ backgroundColor: colors.bg, borderColor: colors.text }}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {createError && (
            <p role='alert' className='text-sm text-danger'>
              No pudimos crear el perfil. Probá de nuevo.
            </p>
          )}
        </form>
      </Sheet>
    </main>
  );
}
