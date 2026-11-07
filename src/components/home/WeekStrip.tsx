'use client';

import { DAY_NAMES_SHORT, hasServices, isSameDay, toLocalDateKey } from '@/lib/utils';

type WeekStripProps = {
  days: Date[];
  selected: Date;
  today: Date;
  onSelect: (day: Date) => void;
  /** Días (YYYY-MM-DD) con servicios cargados; null mientras carga la semana. */
  serviceDays: Set<string> | null;
};

// Mobile: los 7 días de la semana visible; el punto marca los días con servicios
// según los datos cargados (mientras carga, según el calendario).
export default function WeekStrip({ days, selected, today, onSelect, serviceDays }: WeekStripProps) {
  return (
    <div className='grid grid-cols-7 gap-1'>
      {days.map((day) => {
        const isSelected = isSameDay(day, selected);
        const isToday = isSameDay(day, today);
        const hasDot = serviceDays ? serviceDays.has(toLocalDateKey(day)) : hasServices(day);
        return (
          <button
            key={day.getTime()}
            type='button'
            aria-pressed={isSelected}
            aria-current={isToday ? 'date' : undefined}
            onClick={() => onSelect(day)}
            className={`flex min-h-[64px] flex-col items-center justify-center gap-0.5 rounded-xl border transition-colors ${
              isSelected
                ? 'border-brand bg-tint text-accent-soft'
                : 'border-transparent text-muted hover:bg-surface-2'
            }`}>
            <span className='text-xs font-medium'>{DAY_NAMES_SHORT[day.getDay()]}</span>
            <span
              className={`font-display text-lg font-semibold ${
                isToday && !isSelected ? 'text-accent-text' : 'text-text'
              }`}>
              {day.getDate()}
            </span>
            <span
              aria-hidden='true'
              className={`size-1.5 rounded-full ${hasDot ?'bg-brand' : 'bg-transparent'}`}
            />
          </button>
        );
      })}
    </div>
  );
}
