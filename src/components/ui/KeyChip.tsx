type KeyChipProps = {
  value: string;
  className?: string;
};

export default function KeyChip({ value, className = '' }: KeyChipProps) {
  return (
    <span
      className={`inline-flex h-7 min-w-[34px] shrink-0 items-center justify-center rounded-lg bg-tint px-1.5 font-display text-sm font-semibold text-accent-soft ${className}`}>
      {value}
    </span>
  );
}
