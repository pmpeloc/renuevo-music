/** Desde dónde se abre una canción: con servicio, usa su tono y su lista; sin él, es la del catálogo. */
export type ChartPlace = { songId: string; serviceId?: string | null; itemId?: string | null };

export function playHref({ songId, serviceId, itemId }: ChartPlace): string {
  return serviceId && itemId
    ? `/tocar?${new URLSearchParams({ servicio: serviceId, item: itemId })}`
    : `/tocar?${new URLSearchParams({ cancion: songId })}`;
}

/** Modo ensayo. Con servicio, abre en su tono y vuelve a su lista. */
export function singHref({ songId, serviceId, itemId }: ChartPlace): string {
  return `/cantar?${new URLSearchParams({
    cancion: songId,
    ...(serviceId && itemId ? { servicio: serviceId, item: itemId } : {}),
  })}`;
}

export function editHref({ songId, serviceId, itemId }: ChartPlace): string {
  return `/acordes?${new URLSearchParams({
    cancion: songId,
    ...(serviceId && itemId ? { servicio: serviceId, item: itemId } : {}),
  })}`;
}
