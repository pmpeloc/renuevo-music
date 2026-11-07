'use client';
import { ReactNode } from 'react';
import { LoadingProvider } from '@/context/LoadingContext';
import PWAIdentityUpdateNotice from '@/components/PWAIdentityUpdateNotice';
import ServiceWorkerRegister from '@/components/ServiceWorkerRegister';

export default function Providers({ children }: { children: ReactNode }) {
  return (
    <LoadingProvider>
      {children}
      <ServiceWorkerRegister />
      <PWAIdentityUpdateNotice />
    </LoadingProvider>
  );
}
