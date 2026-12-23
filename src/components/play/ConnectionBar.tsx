import type { LiveState } from '@/lib/liveSongs';

/** Por qué el tono que se ve puede no ser el de los demás. */
export const CONNECTION_TEXT: Record<Exclude<LiveState, 'live'>, string> = {
  confirming: 'Comprobando el tono…',
  offline: 'Sin conexión, el tono puede haber cambiado',
};

/** Está siempre montada: los lectores de pantalla solo anuncian lo que cambia adentro de algo que ya estaba. */
export default function ConnectionBar({ state }: { state: LiveState }) {
  return (
    <div role='status' className='shrink-0'>
      {state !== 'live' && (
        <p
          className={`border-b border-border px-4 py-1 text-[13px] ${
            state === 'offline' ? 'font-semibold text-warning' : 'text-muted'
          }`}>
          {CONNECTION_TEXT[state]}
        </p>
      )}
    </div>
  );
}
