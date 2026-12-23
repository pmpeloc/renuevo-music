'use client';

import { useState } from 'react';
import RouteList from '@/components/chart/RouteList';
import Button from '@/components/ui/Button';
import Sheet from '@/components/ui/Sheet';
import type { Chart } from '@/lib/chart';
import { resolveRoute, routeToSave } from '@/lib/route';

type RouteSheetProps = {
  chart: Chart;
  /** El orden guardado para este servicio, si tiene. */
  override: string | null;
  /** Devuelve si se pudo guardar. `null` es el habitual. */
  onSave: (route: string | null) => Promise<boolean>;
  onClose: () => void;
};

export default function RouteSheet({ chart, override, onSave, onClose }: RouteSheetProps) {
  const [route, setRoute] = useState(() => resolveRoute(chart, override));
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  async function save(next: string | null) {
    setSaving(true);
    setFailed(false);
    if (await onSave(next)) return onClose();
    setFailed(true);
    setSaving(false);
  }

  return (
    <Sheet
      open
      title='Orden para este servicio'
      onClose={onClose}
      footer={
        <div className='flex flex-col gap-2'>
          {failed && (
            <p role='alert' className='text-sm text-danger'>
              No se pudo guardar. Revisá la conexión y probá de nuevo.
            </p>
          )}
          <div className='flex flex-wrap gap-2'>
            {override !== null && (
              <Button variant='secondary' className='flex-1 whitespace-nowrap' disabled={saving} onClick={() => save(null)}>
                Volver al habitual
              </Button>
            )}
            <Button
              variant='primary'
              className='flex-1 whitespace-nowrap'
              loading={saving}
              onClick={() => save(routeToSave(chart, route))}>
              Guardar orden
            </Button>
          </div>
        </div>
      }>
      <p className='mb-3 text-[15px] leading-relaxed text-muted'>
        Cambia solo en este servicio y lo ve todo el equipo. En los demás, la canción sigue con su orden habitual.
      </p>
      <RouteList sections={chart.sections} route={route} onChange={setRoute} disabled={saving} />
    </Sheet>
  );
}
