'use client';
import { useState } from 'react';
import { usePWAInstall } from '@/hooks/usePWAInstall';
import { Download, Share } from 'lucide-react';
import Sheet from '@/components/ui/Sheet';
import Button from '@/components/ui/Button';

const IOS_STEPS = [
  {
    title: 'Tocá el botón Compartir',
    detail: 'Es el ícono de la flecha hacia arriba en la barra inferior de Safari.',
    withShare: true,
  },
  {
    title: 'Elegí «Agregar a pantalla de inicio»',
    detail: 'Scrolleá hacia abajo en el menú de opciones.',
    withShare: false,
  },
  {
    title: 'Tocá «Agregar»',
    detail: 'La app va a aparecer en tu pantalla de inicio como cualquier app nativa.',
    withShare: false,
  },
];

/** Guía para instalar la app en iOS (Safari no tiene el aviso de instalación). */
export function InstallGuideSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title='Instalar Renuevo Music'
      footer={
        <Button variant='primary' className='w-full' onClick={onClose}>
          Entendido
        </Button>
      }>
      <ol className='flex flex-col gap-4 pt-2'>
        {IOS_STEPS.map((step, index) => (
          <li key={step.title} className='flex items-start gap-4'>
            <span
              aria-hidden='true'
              className='mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-button text-sm font-semibold text-white'>
              {index + 1}
            </span>
            <div>
              <p className='text-[15px] font-semibold text-text'>{step.title}</p>
              <p className='mt-0.5 text-sm text-muted'>{step.detail}</p>
              {step.withShare && (
                <div className='mt-2 flex w-fit items-center gap-2 rounded-xl bg-surface-2 px-3 py-2'>
                  <Share size={18} aria-hidden='true' className='text-accent-text' />
                  <span className='text-sm text-text'>Compartir</span>
                </div>
              )}
            </div>
          </li>
        ))}
      </ol>
    </Sheet>
  );
}

export default function PWAInstallButton() {
  const { installState, triggerInstall } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (installState === 'installed' || installState === 'unavailable') return null;

  return (
    <>
      <Button
        variant='primary'
        icon={Download}
        onClick={installState === 'ios' ? () => setShowIOSGuide(true) : triggerInstall}>
        Instalar
      </Button>
      <InstallGuideSheet open={showIOSGuide} onClose={() => setShowIOSGuide(false)} />
    </>
  );
}
