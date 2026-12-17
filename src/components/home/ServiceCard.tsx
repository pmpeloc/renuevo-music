import Link from 'next/link';
import { Music2 } from 'lucide-react';
import { ROLE_LABELS, SERVICE_LABELS, type Service, type ServiceMember } from '@/types';
import { getServiceStatus, isDirectorRole, type ServiceStatus } from '@/lib/serviceStatus';
import Avatar from '@/components/ui/Avatar';

export type ServiceCardData = {
  service: Service;
  members: ServiceMember[];
  songCount: number;
};

const STATUS: Record<ServiceStatus, { label: string; className: string }> = {
  completo: { label: 'Completo', className: 'text-accent-text' },
  sin_director: { label: 'Sin director', className: 'text-warning' },
  sin_canciones: { label: 'Sin canciones', className: 'text-warning' },
};

export default function ServiceCard({ service, members, songCount }: ServiceCardData) {
  const directors = members.filter((m) => isDirectorRole(m.role));
  const coro = members.filter((m) => m.role === 'coro');
  const status = STATUS[getServiceStatus({ directors: directors.length, songs: songCount })];

  return (
    <Link
      href={`/service/${service.id}`}
      className='flex min-w-0 flex-col gap-3 rounded-[18px] border border-border bg-surface p-4 transition-colors hover:border-border-strong'>
      <div className='flex min-w-0 flex-col gap-1'>
        <h4 className='truncate font-display text-base font-semibold text-text'>
          {/* El día ya está en el encabezado de la columna o de la lista: solo el nombre. */}
          {SERVICE_LABELS[service.type]}
        </h4>
        <span className={`text-[13px] font-semibold ${status.className}`}>{status.label}</span>
      </div>

      {directors.length > 0 && (
        <ul className='flex min-w-0 flex-col gap-2'>
          {directors.map((m) => (
            <li key={m.id} className='flex min-w-0 items-center gap-2'>
              {m.profile && <Avatar profile={m.profile} size='xs' />}
              <span className='flex min-w-0 flex-col'>
                <span className='truncate text-sm font-medium text-text'>
                  {m.profile?.name ?? 'Sin nombre'}
                </span>
                <span className='truncate text-xs text-muted'>{ROLE_LABELS[m.role]}</span>
              </span>
            </li>
          ))}
        </ul>
      )}

      {/* Los números nunca se truncan: en columnas angostas la línea pasa a dos renglones. */}
      <div className='flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[13px] text-muted'>
        <span className='inline-flex items-center gap-1.5 whitespace-nowrap'>
          <Music2 size={18} aria-hidden='true' className='shrink-0' />
          {songCount} {songCount === 1 ? 'canción' : 'canciones'}
        </span>
        {coro.length > 0 && <span className='whitespace-nowrap'>{coro.length} en coro</span>}
      </div>

      <div className='flex min-w-0 items-center gap-2'>
        <span className='shrink-0 text-xs font-semibold text-muted'>Coro</span>
        {coro.length > 0 ? (
          <ul className='flex min-w-0 flex-wrap -space-x-1.5'>
            {coro.map((m) =>
              m.profile ? (
                <li key={m.id} className='min-w-0'>
                  <Avatar profile={m.profile} size='xs' className='ring-2 ring-surface' />
                </li>
              ) : null,
            )}
          </ul>
        ) : (
          <span className='min-w-0 truncate text-[13px] text-muted'>Sin coro asignado</span>
        )}
      </div>
    </Link>
  );
}
