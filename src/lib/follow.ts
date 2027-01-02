/** Después de soltarla, cuánto se espera para volver a donde va la canción. */
const PAUSE = 4000;

export type Follower = { follow: (show: () => void) => void; stop: () => void };

/**
 * Una lista que sigue a la canción sin pelearse con el dedo: mientras alguien la mueve, y un rato después, no se mueve sola.
 * Un toque sin arrastrar no cuenta: elegir una parte la lleva ahí enseguida.
 */
export function createFollower(box: EventTarget): Follower {
  const listening = new AbortController();
  let waiting: (() => void) | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let held = false;

  const hold = () => {
    held = true;
    clearTimeout(timer);
  };
  const release = () => {
    if (!held) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      held = false;
      waiting?.();
      waiting = null;
    }, PAUSE);
  };
  const on = (type: string, listener: () => void) => box.addEventListener(type, listener, { passive: true, signal: listening.signal });
  on('touchmove', hold);
  on('touchend', release);
  on('touchcancel', release);
  on('wheel', () => {
    hold();
    release();
  });
  // Eligió a dónde ir: desde ahí sigue.
  on('click', () => {
    held = false;
    waiting = null;
    clearTimeout(timer);
  });

  return {
    follow(show) {
      if (held) waiting = show;
      else show();
    },
    stop() {
      listening.abort();
      clearTimeout(timer);
      waiting = null;
    },
  };
}
