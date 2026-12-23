import { READ_EVERY, READ_LIMIT, type LiveState } from './liveSongs.ts';

/** Copiar una lista manda un aviso por canción, todos juntos: alcanza con leer una vez. */
export const NOTICES_WAIT = 100;

/** Por qué lo que se ve puede ser viejo. `null`: no hay nada que avisar. */
export type ServiceNotice = Exclude<LiveState, 'live'> | null;
export type ServiceStatus = {
  notice: ServiceNotice;
  /** Ya se leyó algo: desde acá, una lectura que falla no borra nada. */
  loaded: boolean;
  /** Falló la primera carga: no hay nada para mostrar. */
  failed: boolean;
};
export type ServiceWatch = ReturnType<typeof createServiceWatch>;

type ServiceWatchOptions<T> = {
  /** Lee todo lo del servicio. Si algo no se pudo leer, falla. */
  read: (signal: AbortSignal) => Promise<T>;
  /** Lo recién leído. Una respuesta vieja, o que tardó de más, no llega acá. */
  onData: (data: T) => void;
  onChange: (status: ServiceStatus) => void;
};

/**
 * Decide cuándo releer un servicio y cuándo avisar que lo que se ve puede ser viejo.
 *
 * Las lecturas se numeran al empezar. Se usa una respuesta solo si es más nueva que la última usada, y saca el aviso solo
 * si empezó después de lo que lo puso: un corte, quedarse sin red, volver a la app o una lectura que falló.
 *
 * A diferencia de «Tocar» (`liveSongs.ts`), que no haya aviso no quiere decir que el tono esté confirmado.
 */
export function createServiceWatch<T>({ read, onData, onChange }: ServiceWatchOptions<T>) {
  let notice: ServiceNotice = null;
  let loaded = false;
  let failed = false;
  let started = 0; // la última lectura que empezó
  let used = 0; // la última que se usó
  let doubted = 0; // la última que había empezado cuando algo puso en duda lo que se ve
  let channel: 'connecting' | 'on' | 'cut' = 'connecting';
  let visible = true;
  let stopped = false;
  let next: ReturnType<typeof setTimeout> | undefined;
  let soon: ReturnType<typeof setTimeout> | undefined;
  const reading = new Set<() => void>(); // cómo cortar cada lectura en curso

  function update(change: Partial<ServiceStatus>) {
    const before = { notice, loaded, failed };
    const after = { ...before, ...change };
    if (stopped || (after.notice === notice && after.loaded === loaded && after.failed === failed)) return;
    ({ notice, loaded, failed } = after);
    onChange(after);
  }

  function doubt(why: ServiceNotice) {
    doubted = started;
    update({ notice: why });
  }

  /** Sin el canal no llegan los cambios, y tras una lectura fallida nadie más vuelve a leer: se relee cada tanto. */
  function schedule() {
    clearTimeout(next);
    if ((channel !== 'on' || notice === 'offline') && visible && !stopped) next = setTimeout(start, READ_EVERY);
  }

  function cancel() {
    clearTimeout(next);
    clearTimeout(soon);
    soon = undefined;
    for (const stop of reading) stop();
    reading.clear();
  }

  function start() {
    if (stopped || !visible) return;
    schedule();
    const mine = ++started;
    const began = Date.now();
    const controller = new AbortController();
    const limit = setTimeout(() => end(null), READ_LIMIT);
    const stop = () => {
      clearTimeout(limit);
      controller.abort();
    };
    reading.add(stop);

    function end(answer: { data: T } | null) {
      if (!reading.delete(stop)) return;
      stop();
      // Con el teléfono dormido los temporizadores no corren: el tope se mira también al llegar la respuesta.
      if (!answer || Date.now() - began > READ_LIMIT) {
        if (mine !== started) return; // decide la más nueva
        doubt('offline');
        update({ failed: !loaded });
        schedule();
        return;
      }
      if (mine <= used) return;
      used = mine;
      onData(answer.data);
      update({ loaded: true, failed: false, notice: mine > doubted ? null : notice });
      if (channel === 'on' && !notice) clearTimeout(next);
    }

    read(controller.signal).then(
      (data) => end({ data }),
      () => end(null),
    );
  }

  /** Lo que se ve puede ser viejo: se dice, y se lee de nuevo. */
  function check() {
    doubt('confirming');
    update({ failed: false });
    start();
  }

  return {
    start,
    retry: check,
    online: check,
    offline: () => doubt('offline'),
    /** La base avisó un cambio. */
    refresh() {
      if (stopped || !visible) return;
      soon ??= setTimeout(() => {
        soon = undefined;
        start();
      }, NOTICES_WAIT);
    },
    /** Se guardó algo desde este teléfono y ya se ve: lo que se estaba leyendo es de antes. */
    saved() {
      used = started;
      start();
    },
    subscribed() {
      channel = 'on';
      clearTimeout(next);
      // Al abrir el canal se conecta enseguida: ahí se relee sin avisar nada.
      if (notice === 'offline') check();
      else start();
    },
    /** Supabase lo repite cada vez que no puede reconectar: el corte es uno solo. */
    dropped() {
      if (channel === 'cut') return;
      channel = 'cut';
      doubt('offline');
      schedule();
    },
    hide() {
      visible = false;
      cancel();
      doubt('confirming'); // lo primero que se ve al volver ya dice que se está comprobando
    },
    show() {
      visible = true;
      check();
    },
    stop() {
      stopped = true;
      cancel();
    },
  };
}
