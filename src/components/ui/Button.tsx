'use client';

import type { ButtonHTMLAttributes } from 'react';
import { Loader2, type LucideIcon } from 'lucide-react';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'md' | 'lg';
  icon?: LucideIcon;
  loading?: boolean;
};

const VARIANTS = {
  primary: 'bg-button text-white hover:brightness-110',
  secondary: 'border border-border-strong bg-transparent text-text hover:bg-surface-2',
  ghost: 'bg-transparent text-accent-text hover:bg-tint hover:text-accent-soft',
  danger: 'bg-danger text-bg hover:brightness-110',
};

const SIZES = {
  md: 'h-11 px-4 text-[15px]',
  lg: 'h-13 px-5 text-base',
};

export default function Button({
  variant,
  size = 'md',
  icon: Icon,
  loading = false,
  disabled,
  type = 'button',
  className = '',
  children,
  ...rest
}: ButtonProps) {
  const LeadingIcon = loading ? Loader2 : Icon;

  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-[filter,background-color,color] disabled:opacity-50 disabled:hover:brightness-100 ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...rest}>
      {LeadingIcon && (
        <LeadingIcon
          size={size === 'lg' ? 20 : 18}
          aria-hidden='true'
          className={loading ? 'animate-spin motion-reduce:animate-none' : undefined}
        />
      )}
      {children}
    </button>
  );
}
