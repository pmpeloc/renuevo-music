import { useEffect, useSyncExternalStore } from 'react';
import { SILENT, createAir, type Air, type ServiceAir } from '@/lib/live/air';
import { supabase } from '@/lib/supabase';

/** Este dispositivo, mientras la app esté abierta. */
const ME = Math.random().toString(36).slice(2);
/** Una por servicio, compartida entre pantallas: al pasar de la lista a la canción se sigue transmitiendo. */
const airs = new Map<string, ServiceAir>();

function airOf(serviceId: string): ServiceAir {
  const air = airs.get(serviceId) ?? createAir(serviceId, { client: supabase, me: ME });
  airs.set(serviceId, air);
  return air;
}

/** La transmisión de un servicio: qué suena, quién la manda y cómo empezarla desde acá. */
export function useAir(serviceId: string): { air: Air; control: ServiceAir } {
  const control = airOf(serviceId);
  const air = useSyncExternalStore(
    control.subscribe,
    () => control.now,
    () => SILENT,
  );
  useEffect(() => {
    // Si cierran la app, los demás no se quedan siguiendo a nadie.
    const leave = () => control.stop();
    window.addEventListener('pagehide', leave);
    return () => window.removeEventListener('pagehide', leave);
  }, [control]);
  return { air, control };
}
