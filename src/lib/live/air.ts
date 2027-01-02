import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { readState, type LiveState } from './state.ts';

/** Cada cuánto se repite el estado entero, y desde cuándo su falta es «sin señal». */
export const BEAT = 2000;
export const QUIET = 7000;
/** Parada y sin noticias todo este tiempo, la transmisión se da por terminada. Si estaba sonando, se espera más: puede ser un corte de internet. */
const GONE = 30_000;
const LOST = 15 * 60_000;
const RETRY = 4000;
/** Cuántas veces se mide la ida y vuelta al entrar, y cada cuánto después. */
const ASKS = [300, 900, 2000];
const ASK_AGAIN = 30_000;
/** Al pasar de una pantalla a otra el canal sigue abierto un rato. */
const LINGER = 4000;

export const topicOf = (serviceId: string) => `multitrack-${serviceId}`;

/** `mine`: transmite este dispositivo. `quiet`: hace rato que no llega nada. */
export type Air = { live: LiveState | null; mine: boolean; quiet: boolean };
export type Given = Pick<LiveState, 'itemId' | 'songId' | 'title' | 'key' | 'bpm' | 'playing' | 'at' | 'speed' | 'line' | 'slide'>;
export const SILENT: Air = { live: null, mine: false, quiet: false };

type Client = Pick<SupabaseClient, 'channel' | 'removeChannel'>;
type Deps = { client: Client; me: string; now?: () => number };

/** La transmisión de un servicio: quién suena y por dónde va. Hay una sola por servicio; si empiezan dos, vale la última. */
export function createAir(serviceId: string, { client, me, now = () => Date.now() }: Deps) {
  const listeners = new Set<(air: Air) => void>();
  let channel: RealtimeChannel | null = null;
  let air: Air = SILENT;
  let heardAt = 0;
  let joined = false;
  /** Lo que se está transmitiendo desde acá. `read`: por dónde va en este momento. */
  let sending: { since: number; name: string; read: () => Given } | null = null;
  let timers: ReturnType<typeof setTimeout>[] = [];
  let closing: ReturnType<typeof setTimeout> | undefined;
  /** El canal anterior todavía se está cerrando: con el mismo nombre no se puede abrir otro hasta que termine. */
  let leaving: Promise<unknown> | null = null;

  function put(next: Air) {
    air = next;
    for (const listener of listeners) listener(air);
  }
  const post = (event: string, payload: object) => {
    if (joined) void channel?.send({ type: 'broadcast', event, payload }).catch(() => {});
  };

  function beat(extra: Partial<LiveState> = {}) {
    if (!sending) return;
    const { since, name, read } = sending;
    const state: LiveState = { v: 1, from: me, since, name, serviceId, ...read(), sentAt: now(), ...extra };
    post('estado', state);
    if (!extra.echo) put({ live: state, mine: true, quiet: !joined });
  }

  function hear(payload: unknown) {
    const state = readState(payload);
    if (!state || state.serviceId !== serviceId || state.from === me) return;
    if (sending) {
      // Empezó otro después: este deja de transmitir. Si el otro es más viejo, se entera con el próximo aviso de acá.
      if (state.over || state.since <= sending.since) return;
      sending = null;
    }
    if (air.live && !air.mine && air.live.from !== state.from && state.since < air.live.since && !air.quiet) return;
    if (state.over) {
      if (air.live?.from === state.from) put(SILENT);
      return;
    }
    heardAt = now();
    put({ live: state, mine: false, quiet: false });
  }

  function watch() {
    if (sending) return beat();
    if (!air.live || air.mine) return;
    const silent = now() - heardAt;
    if (silent > (air.live.playing ? LOST : GONE)) put(SILENT);
    else if (silent > QUIET && !air.quiet) put({ ...air, quiet: true });
  }

  const ask = () => {
    if (!sending) post('quien', { from: me, t: now() });
  };

  function connect() {
    const mine = client.channel(topicOf(serviceId), { config: { broadcast: { self: false, ack: false } } });
    channel = mine;
    mine
      .on('broadcast', { event: 'estado' }, ({ payload }) => hear(payload))
      .on('broadcast', { event: 'quien' }, ({ payload }) => {
        const { from, t } = Object(payload);
        if (sending && typeof from === 'string' && typeof t === 'number') beat({ echo: { to: from, t } });
      })
      .subscribe((status) => {
        if (mine !== channel) return;
        joined = status === 'SUBSCRIBED';
        if (joined) {
          beat();
          ask();
          timers.push(...ASKS.map((ms) => setTimeout(ask, ms)));
        } else if (status === 'CLOSED') {
          channel = null;
          timers.push(setTimeout(connect, RETRY));
        }
      });
  }

  function open() {
    if (leaving) void leaving.then(() => timers.length && !channel && connect());
    else connect();
    timers.push(setInterval(watch, BEAT), setInterval(ask, ASK_AGAIN));
  }
  function shut() {
    for (const timer of timers) clearTimeout(timer);
    timers = [];
    const old = channel;
    channel = null;
    joined = false;
    air = SILENT;
    if (!old) return;
    const gone = Promise.resolve(client.removeChannel(old)).catch(() => {}).then(() => {
      if (leaving === gone) leaving = null;
    });
    leaving = gone;
  }

  return {
    me,
    get now() { return air; },
    subscribe(listener: (air: Air) => void) {
      clearTimeout(closing);
      if (!listeners.size && !timers.length) open();
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        // Mientras transmite, el canal no se cierra aunque se cambie de pantalla.
        if (!listeners.size) closing = setTimeout(() => !listeners.size && !sending && shut(), LINGER);
      };
    },
    /** Empieza a transmitir, o cambia qué. */
    start(name: string, read: () => Given) {
      sending = { since: sending?.since ?? Math.max(now(), (air.live?.since ?? 0) + 1), name, read };
      beat();
    },
    /** Cambió algo: que se enteren ya. */
    tell: () => beat(),
    /** Se fue de la canción: queda parada, y sigue transmitiendo lo que abra después. */
    pause() {
      if (!sending) return;
      const last: Given = { ...sending.read(), playing: false, slide: null };
      sending = { ...sending, read: () => last };
      beat();
    },
    stop() {
      if (!sending) return;
      beat({ playing: false, over: true });
      sending = null;
      put(SILENT);
      if (!listeners.size) closing = setTimeout(() => !listeners.size && !sending && shut(), LINGER);
    },
  };
}
export type ServiceAir = ReturnType<typeof createAir>;
