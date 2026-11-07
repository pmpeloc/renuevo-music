'use client';

import type { Service } from '@/types';
import { serviceDisplayName } from '@/lib/utils';
import ConfirmDialog from '@/components/ConfirmDialog';

type CopyListDialogProps = {
  target: Service;
  songCount: number;
  pending: boolean;
  error?: string;
  onCancel: () => void;
  onConfirm: () => void;
};

export default function CopyListDialog({
  target,
  songCount,
  pending,
  error,
  onCancel,
  onConfirm,
}: CopyListDialogProps) {
  const targetName = serviceDisplayName(target.type);
  return (
    <ConfirmDialog
      title={`¿Usar esta lista en ${targetName}?`}
      description={`Se reemplaza toda la lista de ${targetName} con las ${songCount} ${
        songCount === 1 ? 'canción' : 'canciones'
      } de este servicio. No se puede deshacer.`}
      cancelLabel='Cancelar'
      confirmLabel='Reemplazar lista'
      pendingLabel='Copiando…'
      confirmWord='reemplazar'
      pending={pending}
      error={error}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}
