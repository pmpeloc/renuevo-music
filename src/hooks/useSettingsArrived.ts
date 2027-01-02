import { useEffect, useRef } from 'react';
import { ARRIVED } from '@/lib/settingsSync';

/** Llegaron ajustes que esta persona cambió en otro dispositivo: volver a leerlos. */
export function useSettingsArrived(reload: () => void) {
  const latest = useRef(reload);
  useEffect(() => {
    latest.current = reload;
  });
  useEffect(() => {
    const run = () => latest.current();
    window.addEventListener(ARRIVED, run);
    return () => window.removeEventListener(ARRIVED, run);
  }, []);
}
