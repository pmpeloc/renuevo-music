'use client';

import { UserCog, X } from 'lucide-react';
import { ROLE_LABELS, type ServiceMember } from '@/types';
import Avatar from '@/components/ui/Avatar';
import Button from '@/components/ui/Button';
import IconButton from '@/components/ui/IconButton';

type TeamPanelProps = {
  directors: ServiceMember[];
  coro: ServiceMember[];
  currentProfileId: string;
  onEditTeam: () => void;
  /** Pide confirmación antes de quitar; el borrado lo hace la página. */
  onRemoveMember: (member: ServiceMember) => void;
};

export default function TeamPanel({
  directors,
  coro,
  currentProfileId,
  onEditTeam,
  onRemoveMember,
}: TeamPanelProps) {
  const nameOf = (m: ServiceMember) => m.profile?.name ?? 'Sin nombre';

  return (
    <section className='rounded-[20px] border border-border bg-surface'>
      <div className='flex items-center justify-between gap-3 py-3 pr-3 pl-4'>
        <h2 className='font-display text-base font-semibold text-text'>Equipo</h2>
        <Button variant='ghost' icon={UserCog} onClick={onEditTeam}>
          Editar equipo
        </Button>
      </div>

      <div className='border-t border-border px-4 py-3'>
        <h3 className='pb-1 text-xs font-semibold tracking-wide text-muted uppercase'>Dirigen</h3>
        {directors.length === 0 ? (
          <p className='py-2 text-[15px] text-warning'>Sin director</p>
        ) : (
          <ul>
            {directors.map((m) => (
              <li key={m.id} className='flex items-center gap-3 py-1'>
                {m.profile && <Avatar profile={m.profile} size='md' />}
                <div className='flex min-w-0 flex-1 flex-col'>
                  <span className='truncate text-[15px] font-semibold text-text'>
                    {nameOf(m)}
                    {m.profile_id === currentProfileId ? ' (vos)' : ''}
                  </span>
                  <span className='text-[13px] text-accent-text'>{ROLE_LABELS[m.role]}</span>
                </div>
                <IconButton label={`Quitar a ${nameOf(m)}`} icon={X} onClick={() => onRemoveMember(m)} />
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className='border-t border-border px-4 py-3'>
        <h3 className='pb-1 text-xs font-semibold tracking-wide text-muted uppercase'>Coro</h3>
        {coro.length === 0 ? (
          <p className='py-2 text-[15px] text-muted'>Sin coro asignado</p>
        ) : (
          <ul className='flex flex-wrap gap-2 pt-1'>
            {coro.map((m) => (
              <li
                key={m.id}
                className='flex min-w-0 max-w-full items-center gap-2 rounded-full border border-border bg-surface-2 py-0 pr-0 pl-1'>
                {m.profile && <Avatar profile={m.profile} size='xs' />}
                <span className='truncate text-sm text-text'>{nameOf(m).split(' ')[0]}</span>
                <IconButton
                  label={`Quitar a ${nameOf(m)} del coro`}
                  icon={X}
                  onClick={() => onRemoveMember(m)}
                  className='rounded-full'
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
