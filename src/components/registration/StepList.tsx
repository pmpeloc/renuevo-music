'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Camera, Check, ChevronDown, ChevronRight, Circle, CircleCheck, Mic, RotateCw } from 'lucide-react';
import MeasureVoice from '@/components/sing/MeasureVoice';
import Button from '@/components/ui/Button';
import Sheet from '@/components/ui/Sheet';
import Skeleton from '@/components/ui/Skeleton';
import { PROFILE_UPDATED_EVENT } from '@/hooks/useActiveProfile';
import type { usePushSubscription } from '@/hooks/usePushSubscription';
import type { usePWAInstall } from '@/hooks/usePWAInstall';
import { useRegistration } from '@/hooks/useRegistration';
import type { SongTask, Step } from '@/lib/registration';
import { GUIDES, TIMES, TITLES } from '@/lib/registrationText';
import type { Profile } from '@/types';
import PushStep from './PushStep';

type StepListProps = {
  profile: Profile;
  push: ReturnType<typeof usePushSubscription>;
  installState: ReturnType<typeof usePWAInstall>['installState'];
  onPhoto: () => void;
  /** Lleva a donde se elige qué hace en el equipo. */
  onDuties: () => void;
};

/** «Lo que te falta»: abierto el primer paso pendiente; los demás, al tocarlos. */
export default function StepList({ profile, push, installState, onPhoto, onDuties }: StepListProps) {
  const { steps, failed, reload } = useRegistration(profile);
  const [picked, setPicked] = useState<Step['id'] | null>(null);
  const [guide, setGuide] = useState<Step['id'] | null>(null);
  const [measuring, setMeasuring] = useState(false);

  if (failed) {
    return (
      <section className='flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-4'>
        <p className='text-[15px] text-muted'>No pudimos cargar lo que te falta.</p>
        <Button variant='secondary' icon={RotateCw} onClick={reload}>
          Reintentar
        </Button>
      </section>
    );
  }
  if (!steps) return <Skeleton className='h-40 rounded-2xl' />;

  const pending = steps.filter(({ done }) => !done);
  if (!pending.length) {
    return (
      <p className='flex items-center gap-2 rounded-2xl border border-border bg-surface p-4 text-[15px] text-text'>
        <CircleCheck size={20} aria-hidden='true' className='shrink-0 text-accent-text' />
        Completaste todo. Gracias.
      </p>
    );
  }
  const open = pending.some(({ id }) => id === picked) ? picked : pending[0].id;

  return (
    <section aria-labelledby='falta-titulo' className='flex flex-col rounded-2xl border border-border bg-surface p-4 lg:p-5'>
      <div className='flex items-baseline justify-between gap-3 pb-1'>
        <h2 id='falta-titulo' className='font-display text-lg font-semibold text-text'>
          Lo que te falta
        </h2>
        <p className='shrink-0 text-sm text-muted'>
          {steps.length - pending.length} de {steps.length}
        </p>
      </div>

      <ul className='flex flex-col divide-y divide-border'>
        {steps.map((step) =>
          step.done ? (
            <li key={step.id} className='flex min-h-12 items-center gap-3 text-[15px] text-muted'>
              <CircleCheck size={20} aria-hidden='true' className='shrink-0 text-accent-text' />
              <span className='sr-only'>Hecho:</span>
              {TITLES[step.id]}
            </li>
          ) : (
            <li key={step.id}>
              <button
                type='button'
                aria-expanded={open === step.id}
                aria-controls={`paso-${step.id}`}
                onClick={() => setPicked(step.id)}
                className='flex min-h-12 w-full items-center gap-3 text-left text-[15px] font-semibold text-text'>
                <Circle size={20} aria-hidden='true' className='shrink-0 text-muted' />
                <span className='min-w-0 flex-1'>{TITLES[step.id]}</span>
                <span className='shrink-0 text-[13px] font-medium text-muted'>
                  {step.count ? `${step.count[0]} de ${step.count[1]}` : TIMES[step.id]}
                </span>
                {open !== step.id && <ChevronDown size={18} aria-hidden='true' className='shrink-0 text-muted' />}
              </button>
              <div id={`paso-${step.id}`} hidden={open !== step.id}>
                <div className='flex flex-col gap-3 pb-4 pl-8'>
                  {step.id === 'avisos' && <PushStep profile={profile} lapsed={Boolean(step.lapsed)} push={push} installState={installState} />}
                  {step.id === 'perfil' && (
                    <div className='flex flex-wrap gap-2'>
                      {step.missing?.includes('foto') && (
                        <Button variant='primary' icon={Camera} onClick={onPhoto}>
                          Poner mi foto
                        </Button>
                      )}
                      {(step.missing?.includes('tarea') || step.missing?.includes('instrumento')) && (
                        <Button variant={step.missing.includes('foto') ? 'secondary' : 'primary'} onClick={onDuties}>
                          {step.missing.includes('tarea') ? 'Elegir qué hago' : 'Elegir mi instrumento'}
                        </Button>
                      )}
                    </div>
                  )}
                  {step.id === 'voz' && (
                    <>
                      <p className='text-[15px] text-muted'>Necesitás un lugar sin ruido. Sirve para recomendarte un tono.</p>
                      <Button variant='primary' icon={Mic} className='w-fit' onClick={() => setMeasuring(true)}>
                        Medir mi voz
                      </Button>
                    </>
                  )}
                  {step.id === 'canciones' && <Songs songs={step.songs ?? []} />}
                  <Button variant='ghost' className='-ml-4 w-fit' onClick={() => setGuide(step.id)}>
                    ¿Cómo se hace?
                  </Button>
                </div>
              </div>
            </li>
          ),
        )}
      </ul>

      {guide && (
        <Sheet
          open
          onClose={() => setGuide(null)}
          title={TITLES[guide]}
          footer={
            <Button variant='primary' className='w-full' onClick={() => setGuide(null)}>
              Entendido
            </Button>
          }>
          <ol className='flex list-decimal flex-col gap-3 pt-2 pl-5 text-base text-text'>
            {GUIDES[guide].map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ol>
        </Sheet>
      )}
      {measuring && (
        <MeasureVoice
          profileId={profile.id}
          onClose={() => setMeasuring(false)}
          onSaved={() => {
            setMeasuring(false);
            window.dispatchEvent(new Event(PROFILE_UPDATED_EVENT));
          }}
        />
      )}
    </section>
  );
}

function Songs({ songs }: { songs: SongTask[] }) {
  return (
    <>
      <p className='text-[15px] text-muted'>Necesitás un lugar sin ruido. También vale cualquier otra que hayas dirigido.</p>
      <ul className='flex flex-col gap-2'>
        {songs.map(({ id, title, state }) => (
          <li key={id}>
            <Link
              href={`/registro-vocal?${new URLSearchParams({ cancion: id, desde: 'perfil' })}`}
              className='flex min-h-12 items-center gap-3 rounded-xl border border-border px-3 py-2 hover:bg-surface-2'>
              <span className='min-w-0 flex-1'>
                <span className='block truncate text-[15px] font-semibold text-text'>{title}</span>
                {state === 'melody' && <span className='block text-[13px] text-warning'>Falta la melodía: cantala de nuevo y tocá «Guardar la melodía».</span>}
              </span>
              {state === 'done' ? (
                <>
                  <span className='sr-only'>Hecha</span>
                  <Check size={18} aria-hidden='true' className='shrink-0 text-accent-text' />
                </>
              ) : (
                <ChevronRight size={18} aria-hidden='true' className='shrink-0 text-muted' />
              )}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
