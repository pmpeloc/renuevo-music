interface MusicMarkProps {
  size?: number;
  variant?: 'filled' | 'tonal';
  title?: string;
}

const SELLO = 'M24 0 H120 V96 C120 109 109 120 96 120 H24 C11 120 0 109 0 96 V24 C0 11 11 0 24 0 Z';
const ONDA = 'M48 54 V72 M57 46 V80 M66 52 V74 M75 58 V68';

export default function MusicMark({ size = 36, variant = 'filled', title }: MusicMarkProps) {
  const strokeWidth = size <= 20 ? 9 : size <= 32 ? 8 : 6;
  const tonal = variant === 'tonal';
  const a11y = title ? { role: 'img' as const, 'aria-label': title } : { 'aria-hidden': true as const };

  return (
    <svg width={size} height={size} viewBox='0 0 120 120' focusable='false' {...a11y}>
      <path d={SELLO} fill={tonal ? '#16224A' : '#4C7DFF'} />
      <path
        d={ONDA}
        fill='none'
        stroke={tonal ? '#4C7DFF' : '#FFFFFF'}
        strokeWidth={strokeWidth}
        strokeLinecap='round'
        transform='translate(60 60) scale(1.3) translate(-62 -62)'
      />
    </svg>
  );
}
