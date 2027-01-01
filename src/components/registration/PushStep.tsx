'use client';
import { useState } from 'react';
import { Bell } from 'lucide-react';
import { InstallGuideSheet } from '@/components/PWAInstallButton';
import Button from '@/components/ui/Button';
import Skeleton from '@/components/ui/Skeleton';
import { PROFILE_UPDATED_EVENT } from '@/hooks/useActiveProfile';
import type { usePushSubscription } from '@/hooks/usePushSubscription';
import type { usePWAInstall } from '@/hooks/usePWAInstall';
import { iconOf } from '@/lib/notifyTeam';
import { confirmPush, unconfirmPush } from '@/lib/registrationStore';
import { isOldIOS, pushSituation } from '@/lib/registrationText';
import type { Profile } from '@/types';

type PushStepProps = {
  profile: Profile;
  lapsed: boolean;
  push: ReturnType<typeof usePushSubscription>;
  installState: ReturnType<typeof usePWAInstall>['installState'];
};

const NOT_SENT = 'No pudimos mandar el aviso. Revisá la conexión y probá de nuevo.';

/** Activar los avisos y confirmar que llegan, con uno de verdad. */
export default function PushStep({ profile, lapsed, push, installState }: PushStepProps) {
  // Quien toca el aviso de prueba puede caer en otra ventana: la pregunta tiene que seguir ahí.
  const [asking, setAsking] = useState<'no' | 'arrived' | 'help'>(() =>
    new URLSearchParams(window.location.search).get('aviso') === 'prueba' ? 'arrived' : 'no',
  );
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [guide, setGuide] = useState(false);

  const situation = pushSituation({ ...push, installState, oldIOS: isOldIOS(navigator.userAgent) });

  async function run(action: () => Promise<string>) {
    setBusy(true);
    setProblem('');
    setProblem(await action().catch(() => NOT_SENT));
    setBusy(false);
  }

  const send = async () => {
    if (!(await push.sendTest(iconOf(profile)))) return NOT_SENT;
    setAsking('arrived');
    return '';
  };
  const activate = async () => {
    if (await push.subscribe()) {
      if (profile.push_confirmed_at) await unconfirmPush(profile.id);
      const said = await send();
      window.dispatchEvent(new Event(PROFILE_UPDATED_EVENT));
      return said;
    }
    // Si dijo que no, la pantalla pasa sola a explicar cómo desbloquearlos.
    return Notification.permission === 'denied' ? '' : 'No se activaron los avisos. Probá de nuevo y elegí «Permitir».';
  };
  const confirm = async () => {
    if (!(await confirmPush(profile.id))) return 'No se pudo guardar. Revisá la conexión y probá de nuevo.';
    window.dispatchEvent(new Event(PROFILE_UPDATED_EVENT));
    return '';
  };

  if (situation === 'loading') return <Skeleton className='h-11' />;
  return (
    <>
      {lapsed && <p className='text-[15px] text-warning'>Dejaron de llegarte los avisos. Activalos de nuevo.</p>}

      {situation === 'old-ios' && <p className='text-[15px] text-muted'>Este iPhone no recibe avisos. Actualizalo o avisale a Alex.</p>}
      {situation === 'unsupported' && (
        <p className='text-[15px] text-muted'>Este navegador no recibe avisos. Abrí la app con Chrome, o desde tu celular.</p>
      )}
      {situation === 'install-ios' && (
        <>
          <p className='text-[15px] text-muted'>
            En iPhone los avisos llegan solo con la app instalada. Instalala, abrila desde su ícono y volvé a Perfil para activarlos.
          </p>
          <Button variant='primary' className='w-fit' onClick={() => setGuide(true)}>
            Cómo instalarla
          </Button>
          <InstallGuideSheet open={guide} onClose={() => setGuide(false)} />
        </>
      )}
      {situation === 'blocked' && (
        <div className='flex flex-col gap-1 text-[15px] text-muted'>
          <p>Los avisos están bloqueados para esta app. Para desbloquearlos:</p>
          <ol className='list-decimal pl-5'>
            <li>Abrí los ajustes del celular y entrá en «Notificaciones».</li>
            <li>Buscá «Renuevo Music». Si no está, buscá tu navegador.</li>
            <li>Permití las notificaciones y volvé a abrir la app.</li>
          </ol>
        </div>
      )}

      {(situation === 'ready' || situation === 'elsewhere') && (
        <>
          <p className='text-[15px] text-muted'>
            {situation === 'elsewhere'
              ? 'Los avisos de este celular le llegan a otro perfil. Si es tu celular, activalos para que te lleguen a vos.'
              : 'Así te enterás cuando te toca y cuando cambia una lista.'}
          </p>
          <Button variant='primary' icon={Bell} loading={busy} className='w-fit' onClick={() => void run(activate)}>
            Activar avisos
          </Button>
        </>
      )}

      {situation === 'confirm' && asking === 'no' && (
        <>
          <p className='text-[15px] text-muted'>Ya están activados. Falta confirmar que te llegan.</p>
          <Button variant='primary' icon={Bell} loading={busy} className='w-fit' onClick={() => void run(send)}>
            Mandarme un aviso
          </Button>
        </>
      )}
      {situation === 'confirm' && asking === 'arrived' && (
        <>
          <p role='status' className='text-[15px] text-text'>Te mandamos un aviso de prueba. ¿Te llegó?</p>
          <div className='flex flex-wrap gap-2'>
            <Button variant='primary' loading={busy} onClick={() => void run(confirm)}>
              Sí, me llegó
            </Button>
            <Button variant='secondary' disabled={busy} onClick={() => setAsking('help')}>
              No me llegó
            </Button>
          </div>
        </>
      )}
      {situation === 'confirm' && asking === 'help' && (
        <>
          <div className='flex flex-col gap-1 text-[15px] text-muted'>
            <p>Revisá esto en el celular y probá de nuevo:</p>
            <ol className='list-decimal pl-5'>
              <li>Que tenga volumen y no esté en «No molestar».</li>
              <li>Que el ahorro de batería esté apagado.</li>
              <li>Que en los ajustes, las notificaciones de la app estén permitidas.</li>
            </ol>
          </div>
          <Button variant='primary' icon={Bell} loading={busy} className='w-fit' onClick={() => void run(send)}>
            Mandar otro
          </Button>
        </>
      )}

      {problem && (
        <p role='alert' className='text-sm text-danger'>
          {problem}
        </p>
      )}
    </>
  );
}
