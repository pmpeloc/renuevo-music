import MusicMark from './MusicMark';

interface BrandLockupProps {
  size?: number;
  large?: boolean;
}

export default function BrandLockup({ size = 36, large = false }: BrandLockupProps) {
  return (
    <span className='inline-flex items-center gap-3'>
      <MusicMark size={size} title='Renuevo Music' />
      <span className='flex flex-col gap-1 leading-none' aria-hidden='true'>
        <span className={`${large ? 'text-[14px]' : 'text-[12px]'} text-wordmark tracking-[0.08em]`}>renuevo</span>
        <span className={`font-display font-semibold ${large ? 'text-[26px]' : 'text-[18px]'}`}>Music</span>
      </span>
    </span>
  );
}
