/** A quién va un aviso. Con `toProfileIds`, solo a esas personas; sin él, a todo el equipo menos a quien lo hizo. */
type Asked = { toProfileIds?: unknown; excludeProfileId?: unknown };

/** `null`: a nadie. Una lista vacía o rota nunca termina en «a todos». */
export function recipientsOf({ toProfileIds, excludeProfileId }: Asked): { only: string[] } | { except: string | null } | null {
  if (toProfileIds !== undefined) {
    const valid = Array.isArray(toProfileIds) && toProfileIds.length > 0 && toProfileIds.every((id) => typeof id === 'string');
    return valid ? { only: toProfileIds } : null;
  }
  return { except: typeof excludeProfileId === 'string' && excludeProfileId ? excludeProfileId : null };
}
