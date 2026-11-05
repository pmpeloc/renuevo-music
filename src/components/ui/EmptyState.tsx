import type { ReactNode } from 'react';

type EmptyStateProps = {
  title: string;
  description: string;
  action?: ReactNode;
};

export default function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className='flex flex-col items-center gap-2 px-6 py-10 text-center'>
      <h2 className='font-display text-lg font-semibold text-text'>{title}</h2>
      <p className='max-w-sm text-[15px] leading-relaxed text-muted'>{description}</p>
      {action && <div className='mt-3'>{action}</div>}
    </div>
  );
}
