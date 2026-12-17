'use client';

import { WifiOff } from 'lucide-react';
import BrandLockup from '@/components/brand/BrandLockup';

export default function OfflinePage() {
  return (
    <div className='flex h-full flex-col items-center justify-center px-6 text-center'>
      <BrandLockup large />
      <div className='mt-10 mb-4 flex size-16 items-center justify-center rounded-full bg-surface-2 text-muted'>
        <WifiOff size={22} aria-hidden='true' />
      </div>
      <h1 className='mb-2 text-lg font-semibold text-text'>Sin conexión</h1>
      <p className='text-sm text-muted'>
        No hay conexión a internet. Revisá tu red e intentá de nuevo.
      </p>
      <button
        type='button'
        onClick={() => window.location.reload()}
        className='mt-6 inline-flex h-11 items-center justify-center rounded-xl bg-button px-5 text-sm font-semibold text-text'>
        Reintentar
      </button>
    </div>
  );
}
