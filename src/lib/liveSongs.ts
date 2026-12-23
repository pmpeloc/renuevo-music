import type { MusicalKey, ServiceSong } from '../types/index.ts';

/** `live`: el tono está confirmado. En los otros dos se ve, pero diciendo que puede ser viejo. */
export type LiveState = 'confirming' | 'live' | 'offline';
export type KeyChange = { id: string; key: MusicalKey; by: string | null };
export type LiveSnapshot = {
  songs: ServiceSong[];
  state: LiveState;
  /** Ya hay una lista, aunque sea la guardada en el teléfono. Sin esto, `songs` vacía no quiere decir nada. */
  loaded: boolean;
};

/** Cada cuánto se relee con la pantalla a la vista. */
export const READ_EVERY = 20_000;
/** Cuánto se espera una respuesta. Sumado a lo anterior, lo máximo que puede quedar confirmado un tono viejo. */
export const READ_LIMIT = 5_000;

/**
 * Suma lo que llegó a lo que había. De cada fila vale la revisión más alta, llegue en el orden que llegue.
 * `full`: es la lista completa, así que quita las que faltan. Sin eso, solo toca las que ya estaban: un aviso atrasado
 * no revive una canción que sacaron.
 */
export function mergeSongs(current: ServiceSong[], incoming: ServiceSong[], full: boolean): ServiceSong[] {
  const known = new Map(current.map((song) => [song.id, song]));
  const merge = (row: ServiceSong): ServiceSong => {
    const old = known.get(row.id);
    if (!old) return row;
    // Los avisos traen la fila sola, sin la canción ni el perfil.
    const nested = { song: row.song ?? old.song, profile: row.profile ?? old.profile };
    return row.rev > old.rev ? { ...old, ...row, ...nested } : { ...old, ...nested };
  };
  if (full) return incoming.map(merge);
  const rows = new Map(incoming.map((row) => [row.id, row]));
  return current.map((song) => {
    const row = rows.get(song.id);
    return row ? merge(row) : song;
  });
}

/** Los tonos que cambiaron. Lo que aparece por primera vez no es un cambio, y quedarse sin tono no se anuncia. */
export function keyChanges(before: ServiceSong[], after: ServiceSong[]): KeyChange[] {
  const old = new Map(before.map((song) => [song.id, song]));
  return after.flatMap(({ id, key, key_changed_by }) => {
    const previous = old.get(id);
    return previous && key && previous.key !== key ? [{ id, key, by: key_changed_by ?? null }] : [];
  });
}

export type LiveWatch = ReturnType<typeof createLiveWatch>;

type LiveWatchOptions = {
  /** La lista guardada en el teléfono. Se ve enseguida, sin confirmar. */
  initial?: ServiceSong[] | null;
  /** Lee la lista completa. */
  read: (signal: AbortSignal) => Promise<ServiceSong[]>;
  /** Va y vuelve por la conexión de los avisos: que se pueda leer no quiere decir que los avisos lleguen. */
  ping: (signal: AbortSignal) => Promise<void>;
  onChange: (snapshot: LiveSnapshot) => void;
  onKeys: (changes: KeyChange[]) => void;
};

/**
 * Decide cuándo el tono está confirmado.
 *
 * Solo pasa a `live` cuando termina bien una lectura que empezó con los avisos ya andando, y después de la última vez
 * que algo puso en duda lo que había: conectarse, volver a la app o recuperar la red. Todo lo que llega de antes se usa,
 * si su revisión es más alta, pero no confirma.
 */
export function createLiveWatch({ initial = null, read, ping, onChange, onKeys }: LiveWatchOptions) {
  let songs = initial ?? [];
  let loaded = initial !== null;
  let state: LiveState = 'confirming';
  let connected = false;
  let ready = false; // conectado, y la base ya está mandando los cambios
  let visible = true;
  let stopped = false;
  let again = false; // algo cambió en la lista mientras se leía
  let confirmedAt = 0;
  let reading: { cancel: () => void } | null = null;
  let next: ReturnType<typeof setTimeout> | undefined;
  let grace: ReturnType<typeof setTimeout> | undefined;

  const emit = () => onChange({ songs, state, loaded });

  function setState(value: LiveState) {
    if (stopped || state === value) return;
    state = value;
    emit();
  }

  function apply(rows: ServiceSong[], full: boolean) {
    const before = songs;
    songs = mergeSongs(songs, rows, full);
    const changes = keyChanges(before, songs);
    emit();
    if (changes.length) onKeys(changes);
  }

  function cancel() {
    clearTimeout(next);
    reading?.cancel();
    reading = null;
    again = false;
  }

  function start() {
    cancel();
    if (stopped || !visible) return;
    const began = Date.now();
    const watched = ready;
    const controller = new AbortController();
    const limit = setTimeout(() => end(false), READ_LIMIT);
    const mine = {
      cancel() {
        clearTimeout(limit);
        controller.abort();
      },
    };
    reading = mine;

    function end(ok: boolean) {
      if (reading !== mine) return;
      const took = Date.now() - began;
      if (ok && (took < 0 || took > READ_LIMIT)) return confirm(); // el teléfono se durmió en el medio
      const reread = again;
      cancel();
      if (ok && reread) return start();
      if (!ok) setState('offline');
      else if (watched && ready) {
        confirmedAt = began;
        setState('live');
      }
      next = setTimeout(tick, Math.max(0, READ_EVERY - took));
    }

    Promise.all([
      read(controller.signal).then((rows) => {
        if (reading !== mine) return;
        loaded = true;
        apply(rows, true);
      }),
      watched ? ping(controller.signal) : null,
    ]).then(
      () => end(true),
      () => end(false),
    );
  }

  /** Lo que se ve puede ser viejo: se dice, y se lee de nuevo. */
  function confirm() {
    setState('confirming');
    start();
  }

  function tick() {
    const age = Date.now() - confirmedAt;
    // Con el teléfono dormido los temporizadores no corren: al despertar, lo confirmado puede ser de hace horas.
    if (state === 'live' && (age < 0 || age > READ_EVERY + READ_LIMIT)) setState('confirming');
    else if (state === 'confirming' && !ready) setState('offline');
    start();
  }

  function streaming() {
    clearTimeout(grace);
    if (stopped || !connected) return;
    ready = true;
    confirm();
  }

  return {
    /** Empieza a leer sin esperar a los avisos, para mostrar algo cuanto antes. */
    start() {
      emit();
      start();
    },
    subscribed() {
      if (stopped) return;
      connected = true;
      ready = false;
      clearTimeout(grace);
      // Desde que acepta la conexión hasta que manda los cambios pasa un rato, y lo que cambia ahí no se avisa. La base
      // dice cuándo empieza (`streaming`); si no lo dice, se da por hecho a los pocos segundos.
      grace = setTimeout(streaming, READ_LIMIT);
      confirm();
    },
    streaming,
    dropped() {
      connected = ready = false;
      clearTimeout(grace);
      setState('offline');
    },
    /** Llegó una fila. Si no estaba en la lista, la lista es vieja. */
    notice(row: ServiceSong) {
      if (stopped) return;
      if (songs.some(({ id }) => id === row.id)) apply([row], false);
      else this.relist();
    },
    /** Agregaron o sacaron canciones. Las que ya estaban siguen confirmadas. */
    relist() {
      if (reading) again = true;
      else start();
    },
    hide() {
      visible = false;
      cancel();
      setState('confirming');
    },
    show() {
      visible = true;
      confirm();
    },
    online: confirm,
    offline() {
      cancel();
      setState('offline');
      if (visible && !stopped) next = setTimeout(tick, READ_EVERY);
    },
    stop() {
      stopped = true;
      clearTimeout(grace);
      cancel();
    },
  };
}
