import { MY_NEEDS } from './teamStatus.ts';
import type { Step } from './registration.ts';

type StepId = Step['id'];

export const TITLES: Record<StepId, string> = {
  avisos: 'Activá los avisos',
  perfil: 'Tu foto y qué hacés en el equipo',
  voz: 'Tu registro vocal',
  canciones: 'Cantá tus canciones',
};

/** Cuánto lleva. */
export const TIMES: Record<StepId, string> = {
  avisos: '1 minuto',
  perfil: '1 minuto',
  voz: '3 minutos',
  canciones: '2 minutos cada una',
};

/** «¿Cómo se hace?», con los nombres exactos de los botones. */
export const GUIDES: Record<StepId, string[]> = {
  avisos: [
    'En iPhone, si aparece «Cómo instalarla», empezá por ahí.',
    'Tocá «Activar avisos» o «Mandarme un aviso». Si el celular te pregunta, elegí «Permitir».',
    'Te mandamos un aviso de prueba. Fijate si aparece arriba de la pantalla.',
    'Si lo viste, volvé acá y tocá «Sí, me llegó».',
    'Si no apareció, tocá «No me llegó» y te decimos qué revisar.',
  ],
  perfil: [
    'Tocá «Poner mi foto» y elegí «Tomar foto» o «Elegir de la galería».',
    'Tocá «Elegir qué hago» y marcá todo lo que corresponda.',
    'Si marcaste «Toco un instrumento», marcá también cuál.',
  ],
  voz: [
    'Buscá un lugar sin ruido. Tocá «Medir mi voz» y después «Empezar».',
    'Cantá la nota más grave que te salga cómoda y sostenela 2 segundos.',
    'Tocá «Seguir con la aguda» y otra vez «Empezar». Cantá la más aguda, sin forzar.',
    'Si quedó bien, tocá «Guardar». Si no, tocá «Repetir».',
  ],
  canciones: [
    'Buscá un lugar sin ruido y elegí una canción de la lista.',
    'Tocá «Empezar a cantar» y cantá una estrofa y el coro, sin música.',
    'Tocá «Listo» y esperá a que la app te diga el tono.',
    'Antes de salir, tocá «Guardar la melodía». Si la app no está segura del tono, el botón no aparece y no hace falta.',
    'Volvé con la flecha y seguí con la próxima.',
  ],
};

/** El renglón de la tarjeta de Inicio. `null`: no le falta nada. */
export function nextText(steps: Step[]): string | null {
  const next = steps.find(({ done }) => !done);
  if (!next) return null;
  return next.lapsed ? 'Dejaron de llegarte los avisos' : `Te falta: ${MY_NEEDS[next.id]}`;
}

/** Los iPhone reciben avisos desde iOS 16.4. */
export function isOldIOS(userAgent: string): boolean {
  const [, major, minor] = userAgent.match(/(?:iPhone|iPad|iPod).*? OS (\d+)_(\d+)/) ?? [];
  return major !== undefined && (Number(major) < 16 || (Number(major) === 16 && Number(minor) < 4));
}

export type PushSituation = 'loading' | 'install-ios' | 'old-ios' | 'unsupported' | 'blocked' | 'ready' | 'elsewhere' | 'confirm';

/** Qué puede hacer con los avisos en este dispositivo. */
export function pushSituation(device: {
  permission: 'unknown' | 'unsupported' | 'default' | 'granted' | 'denied';
  active: boolean;
  elsewhere: boolean;
  installState: 'unavailable' | 'ready' | 'installed' | 'ios';
  oldIOS: boolean;
}): PushSituation {
  const { permission, active, elsewhere, installState, oldIOS } = device;
  if (permission === 'unknown') return 'loading';
  if (permission === 'unsupported') {
    if (oldIOS) return 'old-ios';
    return installState === 'ios' ? 'install-ios' : 'unsupported';
  }
  if (permission === 'denied') return 'blocked';
  if (elsewhere) return 'elsewhere';
  return active ? 'confirm' : 'ready';
}
