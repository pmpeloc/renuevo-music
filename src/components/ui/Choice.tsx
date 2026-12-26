import type { ReactNode } from 'react';
import Chip from './Chip';

export type Options<T extends string> = readonly (readonly [T, string])[];

/** Un grupo de opciones con su título. */
export function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h3 className='mb-2 text-[13px] font-semibold text-muted'>{title}</h3>
      {children}
    </section>
  );
}

type ChoiceProps<T extends string> = { options: Options<T>; value: T; onPick: (value: T) => void; disabled?: boolean };

/** Una sola opción de varias. */
export default function Choice<T extends string>({ options, value, onPick, disabled }: ChoiceProps<T>) {
  return (
    <div className='flex flex-wrap gap-2'>
      {options.map(([option, label]) => (
        <Chip key={option} size='lg' pressed={option === value} disabled={disabled} onClick={() => onPick(option)}>
          {label}
        </Chip>
      ))}
    </div>
  );
}
