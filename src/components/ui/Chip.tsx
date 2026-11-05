'use client';

import type { ButtonHTMLAttributes, ReactNode } from 'react';

type ChipProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-pressed' | 'onClick'> & {
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
  size?: 'md' | 'lg';
};

// El área táctil se extiende con ::after hasta 44 px aunque el chip mida 36 o 40.
const SIZES = {
  md: 'h-9 after:-inset-y-1',
  lg: 'h-10 after:-inset-y-0.5',
};

export default function Chip({
  pressed,
  onClick,
  children,
  size = 'md',
  type = 'button',
  className = '',
  ...rest
}: ChipProps) {
  return (
    <button
      type={type}
      aria-pressed={pressed}
      onClick={onClick}
      className={`relative inline-flex items-center justify-center whitespace-nowrap rounded-full border px-3.5 text-sm transition-colors after:absolute after:inset-x-0 after:content-[''] disabled:opacity-50 ${SIZES[size]} ${
        pressed
          ? 'border-brand bg-tint font-semibold text-accent-soft'
          : 'border-field-border bg-transparent font-medium text-text hover:bg-surface-2'
      } ${className}`}
      {...rest}>
      {children}
    </button>
  );
}
