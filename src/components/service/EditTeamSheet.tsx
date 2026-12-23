'use client';

import { useState } from 'react';
import type { Profile, ServiceMember } from '@/types';
import Sheet from '@/components/ui/Sheet';
import Button from '@/components/ui/Button';
import Chip from '@/components/ui/Chip';
import { blockedText, draftFromMembers, type TeamBase, type TeamEdit, type TeamSave } from '@/lib/teamChanges';

type EditTeamSheetProps = {
  members: ServiceMember[];
  profiles: Profile[];
  onClose: () => void;
  onSave: (edit: TeamEdit) => Promise<TeamSave>;
};

export default function EditTeamSheet({ members, profiles, onClose, onSave }: EditTeamSheetProps) {
  const [initial] = useState(() => draftFromMembers(members));
  const [alabanzas, setAlabanzas] = useState<string[]>(initial.alabanzas);
  const [adoraciones, setAdoraciones] = useState<string[]>(initial.adoraciones);
  const [coro, setCoro] = useState<string[]>(initial.coro);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [base, setBase] = useState<TeamBase>({ seen: initial, unsure: [] });

  // Una persona no puede dirigir alabanzas y adoraciones a la vez: se la saca de las
  // opciones de un rol si está elegida para el otro, salvo que ya tenga este rol.
  const holdsRole = (profileId: string, role: ServiceMember['role']) =>
    members.some((m) => m.role === role && m.profile_id === profileId);
  const alabanzasOptions = profiles.filter(
    (p) => !adoraciones.includes(p.id) || holdsRole(p.id, 'director_alabanzas'),
  );
  const adoracionesOptions = profiles.filter(
    (p) => !alabanzas.includes(p.id) || holdsRole(p.id, 'director_adoraciones'),
  );

  // Marcar o desmarcar solo cambia el borrador; se guarda todo junto.
  const toggle = (set: typeof setCoro) => (profileId: string) =>
    set((prev) => (prev.includes(profileId) ? prev.filter((id) => id !== profileId) : [...prev, profileId]));
  const toggleCoro = toggle(setCoro);

  async function handleSave() {
    setSaving(true);
    setError(null);
    const result = await onSave({ base, draft: { alabanzas, adoraciones, coro } });
    setSaving(false);
    setBase(result.base);
    if (result.state !== 'saved') setError('No pudimos guardar el equipo. Probá de nuevo.');
    else if (result.blocked.length > 0) {
      setError(blockedText(result.blocked, (id) => profiles.find((p) => p.id === id)?.name));
    } else onClose();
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
              {error}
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
          <legend className='pb-2.5 text-sm font-semibold text-text'>
            Dirige alabanzas <span className='font-normal text-muted'>· podés marcar varios</span>
          </legend>
          {renderOptions(alabanzasOptions, (id) => alabanzas.includes(id), toggle(setAlabanzas))}
        </fieldset>
        <fieldset>
          <legend className='pb-2.5 text-sm font-semibold text-text'>
            Dirige adoraciones <span className='font-normal text-muted'>· podés marcar varios</span>
          </legend>
          {renderOptions(adoracionesOptions, (id) => adoraciones.includes(id), toggle(setAdoraciones))}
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
