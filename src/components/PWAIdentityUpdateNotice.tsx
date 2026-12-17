'use client';

import { useEffect, useState } from 'react';
import { PWA_ASSET_VERSION } from '@/lib/pwaIdentity';

const STORAGE_KEY = 'renuevo-pwa-identity-version';

export default function PWAIdentityUpdateNotice() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent)
      || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isInstalled = (navigator as Navigator & { standalone?: boolean }).standalone === true
      || window.matchMedia('(display-mode: standalone)').matches;

    if (isApple && isInstalled && localStorage.getItem(STORAGE_KEY) !== PWA_ASSET_VERSION) {
      const frame = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(frame);
    }
  }, []);

  if (!visible) return null;

  return (
    <section
      aria-live="polite"
      className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] left-4 right-4 z-40 mx-auto max-w-md rounded-2xl border border-border bg-surface p-4 shadow-[0_16px_40px_rgba(0,0,0,0.2)]"
      role="status"
    >
      <p className="text-sm text-text">
        Para actualizar el ícono y la pantalla de inicio, Apple requiere eliminar este acceso y volver a agregarlo desde Safari.
      </p>
      <button
        className="mt-3 rounded-xl bg-button px-4 py-2 text-sm font-semibold text-text"
        onClick={() => {
          localStorage.setItem(STORAGE_KEY, PWA_ASSET_VERSION);
          setVisible(false);
        }}
        type="button"
      >
        Entendido
      </button>
    </section>
  );
}
