'use client';

import { useState } from 'react';
import type { Profile, ServiceMember } from '@/types';
import Sheet from '@/components/ui/Sheet';
import Button from '@/components/ui/Button';
import Chip from '@/components/ui/Chip';

export type TeamDraft = {
  alabanzas: string | null;
  adoraciones: string | null;
  coro: string[];
};

type EditTeamSheetProps = {
  members: ServiceMember[];
  profiles: Profile[];
  onClose: () => void;
  /** Devuelve false si no se pudo guardar; el sheet queda abierto con el error. */
  onSave: (draft: TeamDraft) => Promise<boolean>;
};

const firstOf = (members: ServiceMember[], role: ServiceMember['role']) =>
  members.find((m) => m.role === role)?.profile_id ?? null;

export default function EditTeamSheet({ members, profiles, onClose, onSave }: EditTeamSheetProps) {
  const [alabanzas, setAlabanzas] = useState(() => firstOf(members, 'director_alabanzas'));
  const [adoraciones, setAdoraciones] = useState(() => firstOf(members, 'director_adoraciones'));
  const [coro, setCoro] = useState<string[]>(() =>
    members.filter((m) => m.role === 'coro').map((m) => m.profile_id),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  // Una persona no puede dirigir alabanzas y adoraciones a la vez.
  const alabanzasOptions = profiles.filter((p) => p.id !== adoraciones);
  const adoracionesOptions = profiles.filter((p) => p.id !== alabanzas);

  function toggleCoro(profileId: string) {
    setCoro((prev) => (prev.includes(profileId) ? prev.filter((id) => id !== profileId) : [...prev, profileId]));
  }

  async function handleSave() {
    setSaving(true);
    setError(false);
    const ok = await onSave({ alabanzas, adoraciones, coro });
    setSaving(false);
    if (ok) onClose();
    else setError(true);
  }

  function renderOptions(options: Profile[], isPressed: (id: string) => boolean, onToggle: (id: string) => void) {
    if (options.length === 0) {
      return <p className='text-[15px] text-muted'>No hay perfiles para elegir.</p>;
    }
    return (
      <div className='flex flex-wrap gap-2'>
        {options.map((p) => (
          <Chip key={p.id} pressed={isPressed(p.id)} onClick={() => onToggle(p.id)} className='max-w-full'>
            <span className='truncate'>{p.name}</span>
          </Chip>
        ))}
      </div>
    );
  }

  return (
    <Sheet
      open
      title='Editar equipo'
      onClose={() => {
        if (!saving) onClose();
      }}
      footer={
        <div className='flex flex-col gap-3'>
          {error && (
            <p role='alert' className='text-sm text-danger'>
              No pudimos guardar el equipo. Probá de nuevo.
            </p>
          )}
          <div className='flex gap-3'>
            <Button variant='secondary' className='flex-1' disabled={saving} onClick={onClose}>
              Cancelar
            </Button>
            <Button variant='primary' className='flex-1' loading={saving} onClick={handleSave}>
              Guardar equipo
            </Button>
          </div>
        </div>
      }>
      <div className='flex flex-col gap-5'>
        <fieldset>
          <legend className='pb-2.5 text-sm font-semibold text-text'>Dirige alabanzas</legend>
          {renderOptions(
            alabanzasOptions,
            (id) => id === alabanzas,
            (id) => setAlabanzas((prev) => (prev === id ? null : id)),
          )}
        </fieldset>
        <fieldset>
          <legend className='pb-2.5 text-sm font-semibold text-text'>Dirige adoraciones</legend>
          {renderOptions(
            adoracionesOptions,
            (id) => id === adoraciones,
            (id) => setAdoraciones((prev) => (prev === id ? null : id)),
          )}
        </fieldset>
        <fieldset>
          <legend className='pb-2.5 text-sm font-semibold text-text'>
            Coro <span className='font-normal text-muted'>· podés marcar varios</span>
          </legend>
          {renderOptions(profiles, (id) => coro.includes(id), toggleCoro)}
        </fieldset>
      </div>
    </Sheet>
  );
}
