import type { ReactNode } from 'react';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';

type PageHeaderProps = {
  title: string;
  subtitle?: string;
  back?: { href: string; label: string };
  actions?: ReactNode;
};

export default function PageHeader({ title, subtitle, back, actions }: PageHeaderProps) {
  return (
    <header className='flex flex-col gap-2'>
      {back && (
        <Link
          href={back.href}
          className='-ml-2 inline-flex h-11 w-fit items-center gap-1 rounded-xl pr-3 pl-1 text-[15px] font-medium text-accent-text hover:text-accent-soft'>
          <ChevronLeft size={20} aria-hidden='true' />
          {back.label}
        </Link>
      )}
      <div className='flex items-start justify-between gap-3'>
        <div className='flex min-w-0 flex-col gap-1'>
          <h1 className='font-display text-2xl font-bold text-text lg:text-[28px]'>{title}</h1>
          {subtitle && <p className='text-[15px] text-muted'>{subtitle}</p>}
        </div>
        {actions && <div className='flex shrink-0 items-center gap-2'>{actions}</div>}
      </div>
    </header>
  );
}
