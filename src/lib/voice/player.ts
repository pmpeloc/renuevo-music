/**
 * Le dice a un iPhone para qué se usa el sonido. Sin esto, después del micrófono puede salir por el auricular, y con el
 * interruptor en silencio no sale. Los demás navegadores no lo tienen.
 */
export function audioSession(type: 'auto' | 'playback' | 'play-and-record'): void {
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session) session.type = type;
}
