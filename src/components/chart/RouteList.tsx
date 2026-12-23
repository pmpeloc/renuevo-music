'use client';

import { ArrowDown, ArrowUp, CopyPlus, Plus, X } from 'lucide-react';
import IconButton from '@/components/ui/IconButton';
import type { Section } from '@/lib/chart';
import { moveInRoute } from '@/lib/chartEdit';

type RouteListProps = {
  sections: Section[];
  route: string[];
  onChange: (route: string[]) => void;
  disabled?: boolean;
};

const ROW = 'flex min-h-12 items-center border-b border-border pl-3 last:border-b-0';

/** El orden en que se toca: mover, repetir y sacar. Sacar una vuelta no borra la sección. */
export default function RouteList({ sections, route, onChange, disabled }: RouteListProps) {
  const title = (id: string) => sections.find((section) => section.id === id)?.title ?? id;
  const unused = sections.filter(({ id }) => !route.includes(id));

  return (
    <div className='flex flex-col gap-3'>
      <ol className='overflow-hidden rounded-[14px] border border-border'>
        {route.map((id, i) => (
          <li key={i} className={ROW}>
            <span className='min-w-0 flex-1 truncate text-[15px] text-text'>
              <span className='mr-2 inline-block w-5 text-right text-[13px] text-muted'>{i + 1}</span>
              {title(id)}
            </span>
            <IconButton
              label={`Subir ${title(id)}`}
              icon={ArrowUp}
              disabled={disabled || i === 0}
              onClick={() => onChange(moveInRoute(route, i, -1))}
            />
            <IconButton
              label={`Bajar ${title(id)}`}
              icon={ArrowDown}
              disabled={disabled || i === route.length - 1}
              onClick={() => onChange(moveInRoute(route, i, 1))}
            />
            <IconButton
              label={`Repetir ${title(id)}`}
              icon={CopyPlus}
              disabled={disabled}
              onClick={() => onChange([...route.slice(0, i), id, ...route.slice(i)])}
            />
            <IconButton
              label={`Sacar ${title(id)} del recorrido`}
              icon={X}
              disabled={disabled || route.length === 1}
              onClick={() => onChange(route.filter((_, at) => at !== i))}
            />
          </li>
        ))}
      </ol>
      {unused.length > 0 && (
        <div>
          <h4 className='mb-1.5 text-[13px] text-muted'>Fuera del recorrido</h4>
          <ul className='overflow-hidden rounded-[14px] border border-border'>
            {unused.map((section) => (
              <li key={section.id} className={ROW}>
                <span className='min-w-0 flex-1 truncate text-[15px] text-muted'>{section.title}</span>
                <IconButton
                  label={`Agregar ${section.title} al recorrido`}
                  icon={Plus}
                  disabled={disabled}
                  onClick={() => onChange([...route, section.id])}
                />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
