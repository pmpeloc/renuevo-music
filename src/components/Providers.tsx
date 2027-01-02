'use client';
import { ReactNode } from 'react';
import { LoadingProvider } from '@/context/LoadingContext';
import PWAIdentityUpdateNotice from '@/components/PWAIdentityUpdateNotice';
import ServiceWorkerRegister from '@/components/ServiceWorkerRegister';
import SettingsSync from '@/components/SettingsSync';

export default function Providers({ children }: { children: ReactNode }) {
  return (
    <LoadingProvider>
      {children}
      <SettingsSync />
      <ServiceWorkerRegister />
      <PWAIdentityUpdateNotice />
    </LoadingProvider>
  );
}
