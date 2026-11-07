import { DAY_NAMES_SHORT, isSameDay, toLocalDateKey } from '@/lib/utils';
import Skeleton from '@/components/ui/Skeleton';
import ServiceCard, { type ServiceCardData } from './ServiceCard';

type WeekBoardProps = {
  days: Date[];
  today: Date;
  services: ServiceCardData[];
  loading: boolean;
};

// Desktop: la semana en 7 columnas con los servicios de cada día adentro.
export default function WeekBoard({ days, today, services, loading }: WeekBoardProps) {
  return (
    <div className='grid grid-cols-7 gap-3'>
      {days.map((day) => {
        const key = toLocalDateKey(day);
        const isToday = isSameDay(day, today);
        const dayServices = services.filter((s) => s.service.date === key);
        return (
          <section key={key} className='flex min-w-0 flex-col gap-2'>
            <h3
              aria-current={isToday ? 'date' : undefined}
              className={`flex items-baseline gap-1.5 rounded-xl px-2 py-1.5 ${
                isToday ? 'bg-tint text-accent-soft' : 'text-muted'
              }`}>
              <span className='text-[13px] font-medium'>{DAY_NAMES_SHORT[day.getDay()]}</span>
              <span className='font-display text-lg font-semibold text-text'>
                {day.getDate()}
              </span>
            </h3>
            {loading ? (
              <Skeleton className='h-28 rounded-[18px]' />
            ) : dayServices.length > 0 ? (
              dayServices.map((s) => <ServiceCard key={s.service.id} {...s} />)
            ) : (
              <p className='px-2 text-[13px] text-muted'>Sin servicios</p>
            )}
          </section>
        );
      })}
    </div>
  );
}
