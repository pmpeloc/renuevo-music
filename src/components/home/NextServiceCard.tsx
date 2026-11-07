import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { ROLE_LABELS, type MemberRole, type Service } from '@/types';
import { daysUntil, formatDate, serviceDisplayName } from '@/lib/utils';
import { isDirectorRole } from '@/lib/serviceStatus';

type NextServiceCardProps = {
  next: { service: Service; role: MemberRole } | null;
  /** Canciones que el perfil ya cargó en ese servicio (solo cuenta si dirige); null si no se pudo contar. */
  mySongCount: number | null;
  today: Date;
};

function whenLabel(days: number): string {
  if (days === 0) return 'hoy';
  if (days === 1) return 'mañana';
  return `en ${days} días`;
}

export default function NextServiceCard({ next, mySongCount, today }: NextServiceCardProps) {
  if (!next) {
    return (
      <section className='rounded-[20px] border border-border bg-surface p-4 lg:p-5'>
        <h2 className='text-sm font-semibold text-accent-text'>Tu próximo servicio</h2>
        <p className='mt-1 text-[15px] text-muted'>
          Todavía no tenés servicios asignados. Elegí un día de la semana y sumate al equipo.
        </p>
      </section>
    );
  }

  const { service, role } = next;
  const date = formatDate(new Date(`${service.date}T12:00:00`));
  const directs = isDirectorRole(role);

  return (
    <Link
      href={`/service/${service.id}`}
      className='flex items-center gap-3 rounded-[20px] border border-tint-border bg-tint p-4 transition-[filter] hover:brightness-110 lg:p-5'>
      <div className='flex min-w-0 flex-1 flex-col gap-1'>
        <h2 className='text-sm font-semibold text-accent-soft'>
          Tu próximo servicio · {whenLabel(daysUntil(today, service.date))}
        </h2>
        <p className='truncate font-display text-xl font-semibold text-text'>
          {serviceDisplayName(service.type)}
        </p>
        <p className='text-[15px] text-accent-soft first-letter:uppercase'>
          {date} · {directs ? `Dirigís ${ROLE_LABELS[role]}` : 'Estás en el coro'}
        </p>
        {directs && mySongCount !== null && (
          <p className='text-sm text-muted'>
            {mySongCount === 0
              ? 'Todavía no cargaste tus canciones'
              : `Cargaste ${mySongCount} ${mySongCount === 1 ? 'canción' : 'canciones'}`}
          </p>
        )}
      </div>
      <ChevronRight size={22} aria-hidden='true' className='shrink-0 text-accent-soft' />
    </Link>
  );
}
