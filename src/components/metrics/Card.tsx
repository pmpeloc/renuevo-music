import type { ReactNode } from 'react';

export default function Card({ id, title, subtitle, className = '', children }: {
  id: string;
  title: string;
  subtitle?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className={`flex min-w-0 flex-col gap-3 rounded-[18px] border border-border bg-surface p-4 lg:px-5 ${className}`}>
      <div className='flex flex-col gap-0.5'>
        <h2 id={id} className='font-display text-[17px] font-semibold text-text'>
          {title}
        </h2>
        {subtitle && <p className='text-sm text-muted'>{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}
