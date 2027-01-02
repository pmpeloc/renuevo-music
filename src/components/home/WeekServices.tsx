'use client';
import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import EmptyState from '@/components/ui/EmptyState';
import Skeleton from '@/components/ui/Skeleton';
import { dayName, serviceDays } from '@/lib/week';
import ServiceCard, { type ServiceCardData } from './ServiceCard';

type WeekServicesProps = { services: ServiceCardData[]; today: Date; loading: boolean };

/** Los servicios de la semana, día por día. Los días sin servicio no aparecen. En la compu, una columna por día. */
export default function WeekServices({ services, today, loading }: WeekServicesProps) {
  if (loading) {
    return (
      <div role='status' aria-label='Cargando servicios' className='grid gap-4 lg:grid-cols-3'>
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className='h-40 rounded-[18px]' />
        ))}
      </div>
    );
  }
  const days = serviceDays(services, today);
  if (!days.length) return <EmptyState title='Sin servicios esta semana' description='Mirá otra semana con las flechas.' />;
  return (
    <div className='grid gap-5 lg:auto-cols-fr lg:grid-flow-col lg:items-start lg:gap-4'>
      {days.map(({ key, services, folded }) => (
        <Day key={key} date={key} services={services} folded={folded} today={today} />
      ))}
    </div>
  );
}

type DayProps = { date: string; services: ServiceCardData[]; folded: boolean; today: Date };

function Day({ date, services, folded, today }: DayProps) {
  const [open, setOpen] = useState(!folded);
  const { near, day } = dayName(date, today);
  const name = (
    <>
      {near && <span className='text-accent-text'>{near} · </span>}
      {day}
      {folded && <span className='font-normal text-muted'> · ya pasó</span>}
    </>
  );
  return (
    <section className={`flex min-w-0 flex-col gap-2.5 ${folded ? 'order-last lg:order-none' : ''}`}>
      <h3 aria-current={near === 'Hoy' ? 'date' : undefined} className='text-base font-semibold text-text'>
        {folded && (
          <button
            type='button'
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className='flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-border px-3.5 text-left lg:hidden'>
            <span>{name}</span>
            <ChevronDown size={20} aria-hidden='true' className={`shrink-0 text-muted ${open ? 'rotate-180' : ''}`} />
          </button>
        )}
        <span className={folded ? 'hidden lg:inline' : ''}>{name}</span>
      </h3>
      <div className={`flex-col gap-3 ${open ? 'flex' : 'hidden lg:flex'}`}>
        {services.map((s) => (
          <ServiceCard key={s.service.id} {...s} />
        ))}
      </div>
    </section>
  );
}
