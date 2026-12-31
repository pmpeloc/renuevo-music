# Motor de audio propio: plan de implementación

> **Para quien lo ejecute:** usar `superpowers:executing-plans`, tarea por tarea. Lo hace Claude Code, sin Duet (Misael, 2026-12-31).

**Objetivo:** que Modo ensayo suene sin cortes en celulares de gama baja, sin interruptores nuevos y sin perder funciones.

**Arquitectura:** `band.ts` sigue decidiendo qué suena y cuándo. En lugar de armar nodos de Web Audio, le manda eventos con hora a un motor propio que corre en un Worker. El Worker calcula bloques por adelantado y se los pasa a un AudioWorklet, que solo los suma, aplica volúmenes y limita.

**Tecnologías:** TypeScript sin dependencias nuevas, Web Worker, AudioWorklet, `node --test`. Sin Rust ni WASM: en JavaScript simple el prototipo ya gastó 2,7 % contra 21 %.

**Origen:** conversación con Misael del 2026-12-31. Casos: Nataly (se corta solo con el piano, 25/12), ZTE Blade A54 y Redmi 14C de Benja (empieza bien y se traba a los 20 segundos).

## Lo que se midió (i5-8350U, PC con carga, un núcleo)

| Motor | Medio |
|---|---|
| Hoy, piano | 21–24 % |
| Hoy, piano sin eco | 10–12 % |
| Hoy, con percusión y reverb | 26–33 % |
| Prototipo propio, 24 voces y eco de 8 líneas | 2,7 % |
| Prototipo propio, 48 voces y eco | 4,0 % |

El prototipo no tiene compresores ni toda la ecualización, y se midió en Node. El gasto de hoy no crece con los segundos (70 s medidos).

## Reglas para todas las tareas

- La interfaz `Band` y `BandOptions` no cambian, salvo lo que agrega la tarea 5.
- Ningún interruptor nuevo en la pantalla.
- Volúmenes y metrónomo: al instante (menos de 0,1 s). Tono y tempo: en el compás siguiente. Callar la percusión: en el compás siguiente, aunque ya esté calculado.
- La letra, la cuenta y los compases siguen el reloj del sonido: si falta un bloque hay silencio, pero nunca se corre la canción.
- **Presupuesto:** el motor completo gasta como mucho un tercio de lo que gasta el actual, medido en la misma PC y en la misma corrida.
- **Colchón:** 0,5 s calculados por delante, además de la reserva de Chrome. `AHEAD` pasa de 0,6 a 0,9 s: hay que conocer las notas antes de calcularlas.
- Nada de reservar memoria dentro de los ciclos de audio, ni en el Worker ni en el Worklet.
- Las muestras se guardan en 16 bits: el piano, el pad y el fondo pasan de unos 78 MB a unos 39 MB.
- Los `.ts` del motor se importan con extensión y sin sintaxis que Node no pueda quitar (`enum`, `namespace`).
- Tests con Node de `.nvmrc` puesto en el `PATH`, nunca `nvm use`. La suite completa, partida en grupos, una vez al cierre.

## Qué puede salir mal y nadie prueba solo

1. **El Worker se demora más que el colchón:** silencio corto con bajada suave, sin chasquido, y sigue en su lugar. → tarea 3.
2. **Tocar otra línea o parar con medio segundo ya calculado:** eso no se oye. → tarea 3.
3. **Parar mientras cargan las muestras, o salir de la pantalla:** no queda un Worker vivo. → tarea 4.
4. **Celular a 44,1 kHz y otro a 48 kHz:** misma altura y mismo tempo. → tarea 2.
5. **Sin internet, con la app ya usada:** el Worker y el Worklet salen de la copia guardada. → tarea 4.

## Archivos

| Archivo | Qué hace |
|---|---|
| `src/lib/sing/engine/types.ts` | Eventos y mensajes |
| `src/lib/sing/engine/dsp.ts` | Filtro biquad, compresor y eco |
| `src/lib/sing/engine/engine.ts` | Voces y mezcla por grupo. Puro: ni navegador ni relojes |
| `src/lib/sing/engine/feeder.ts` | Cuánto calcular por delante, qué descartar, y la medida de la carga. Puro |
| `src/lib/sing/engine/engine.worker.ts` | Une `engine` y `feeder` con los mensajes |
| `public/engine-worklet.js` | Cola de bloques, volúmenes, limitador y conteo de huecos |
| `src/lib/sing/engine/remote.ts` | `createSound` nuevo: la misma forma que usa `band.ts`, pero manda eventos |
| `scripts/audio/` | Referencia del motor actual, comparación y presupuesto, en Chrome |
| `src/lib/sing/sound.ts`, `percussionSound.ts` | Quedan la carga de muestras y los números; se van los nodos |

---

## Entrega 1: el motor

### Tarea 1: la referencia de cómo suena y cuánto gasta hoy

**Archivos:** crear `scripts/audio/measure.mjs`, `scripts/audio/page.js`, `scripts/audio/reference.json`; script `audio:check` en `package.json`.

**Entrega:** `node scripts/audio/measure.mjs --save`, que toca con el motor actual en Chrome sin ventana y guarda, por caso, volumen RMS y pico en 6 bandas (63, 200, 630, 2000, 6300 y 12000 Hz) cada 0,5 s. Parte del medidor ya usado el 31/12.

- [ ] Casos de 12 s con volúmenes de fábrica: `piano`, `pad`, `organ`, `clicks`, `cajon`, `shaker`, `reverb-more`, `all`; y las colas: una nota sola y un golpe solo, 6 s.
- [ ] Azar con semilla en el medidor, para que dos corridas den lo mismo. Comprobarlo: diferencia menor a 0,1 dB.
- [ ] Guardar `reference.json` y, fuera del repo, los WAV del motor actual.
- [ ] Tope de 60 s por corrida; cierra su Chrome aunque falle.
- [ ] Commit: `test: referencia de volumen y gasto del motor de audio actual`.

### Tarea 2: el motor, sin navegador

**Archivos:** crear `engine/types.ts`, `engine/dsp.ts`, `engine/engine.ts`; tests `tests/audio-dsp.test.mjs`, `tests/audio-engine.test.mjs`.

**Produce:**

```ts
export const STEMS = ['music', 'pad', 'clickStart', 'clickAlways', 'cajon', 'shaker', 'cajonRoom', 'shakerRoom'] as const;
export type Stem = (typeof STEMS)[number];
export type Bank = 'piano' | 'pad' | 'drone' | 'organ' | 'kit';
/** Horas en segundos del AudioContext. `id`: para soltar o sacar ese sonido después. */
export type EngineEvent =
  | { type: 'note'; id: number; midi: number; time: number; length: number; strength: number }
  | { type: 'organ'; id: number; midi: number; time: number; length: number; strength: number }
  | { type: 'pad'; notes: [midi: number, strength: number][]; time: number; length: number }
  | { type: 'hold'; tonic: number; time: number }
  | { type: 'release'; time: number }
  | { type: 'click'; time: number; accent: 'strong' | 'half' | 'weak'; counting: boolean }
  | { type: 'hit'; id: number; take: number; time: number; rate: number; gain: number; chain: 'low' | 'dry' | 'open' | 'tips' | 'shaker' }
  | { type: 'swell'; from: number; to: number; time: number; length: number }
  | { type: 'off'; id: number; time: number };
export type Sample = { left: Int16Array; right: Int16Array; rate: number; loop?: [start: number, end: number] };

export function createEngine(sampleRate: number): {
  load(bank: Bank, samples: Map<number, Sample>): void;
  push(event: EngineEvent): void;
  /** Suma en `out` (por grupo: izquierda y derecha) los cuadros desde `frame`. Siempre hacia adelante. */
  render(frame: number, out: Record<Stem, [Float32Array, Float32Array]>, frames: number): void;
  /** Olvida todo lo que suena y las colas de los ecos. */
  reset(): void;
  readonly voices: number;
};
```

**Números:** los de `sound.ts` y `percussionSound.ts`, sin cambiarlos. Los ecos van con redes de 8 líneas en lugar de convolución: el del piano cae 60 dB en 5,6 s, el de la percusión en 1,0 s, con 16 ms de espera y los primeros rebotes de `ROOM.echoes`. Un eco sin entrada y ya apagado no se calcula. El compresor lleva la compensación automática de volumen de Web Audio.

- [ ] Tests de `dsp`: cada filtro coincide con la fórmula de Web Audio a 0,1 dB en 5 frecuencias; los ecos caen 60 dB en su tiempo ±10 %, a 44,1 y a 48 kHz; tras 10 minutos de silencio no quedan números denormales ni `NaN`.
- [ ] Tests del motor: una nota empieza en su cuadro exacto, aunque caiga en medio de un bloque; el resultado es idéntico en bloques de 128 y de 1024; La4 da 440 Hz ±1 a las dos frecuencias; `off` suelta el órgano sin salto (diferencia entre muestras menor a 0,05); la vuelta del pad no hace chasquido; 64 voces como máximo, y al pasarse se va la más débil; un evento atrasado suena desde donde le tocaría ir, no desde el comienzo.
- [ ] Verlos fallar, implementar, verlos pasar: `node --test tests/audio-dsp.test.mjs tests/audio-engine.test.mjs`.
- [ ] Commit: `feat: motor de audio propio, sin navegador`.

### Tarea 3: el colchón y la salida

**Archivos:** crear `engine/feeder.ts`, `engine/engine.worker.ts`, `public/engine-worklet.js`; test `tests/audio-feeder.test.mjs`.

**Produce:**

```ts
export const CUSHION = 0.5;
export const BLOCK = 1024;
export type Block = { turn: number; frame: number; data: Float32Array }; // STEMS × 2 canales × BLOCK
/** `load`: segundos calculando por segundo de sonido. */
export type Health = { seconds: number; gaps: number; gapSeconds: number; load: number; peakLoad: number; lowest: number };
export function createFeeder(o: { engine: Engine; sampleRate: number; now(): number; send(block: Block): void }): {
  start(turn: number, frame: number): void;
  /** `played`: el cuadro que está saliendo. Calcula hasta CUSHION por delante. */
  pump(played: number): void;
  stop(): void;
};
```

El Worklet recibe `{ type: 'gain', stem, value, slow, time? }`, `{ type: 'turn', turn }` y `{ type: 'fade', seconds }`; devuelve los bloques usados para reutilizarlos e informa cada 0,1 s el cuadro que suena y sus huecos. Descarta bloques de otro `turn`. Los volúmenes se aplican acá: por eso cambian al instante. Para callar la percusión se le manda la ganancia con la hora del compás.

- [ ] Tests con reloj falso y un motor que tarda lo que se le diga. Celulares simulados: `normal` (carga 0,05), `gama baja` (0,35), `gama baja que baja la velocidad a los 20 s` (0,25 → 0,6) y `se distrae 0,4 s cada 5 s`. Los cuatro: cero huecos en 60 s.
- [ ] Con carga 1,3: hay huecos, se cuentan, cada uno baja y sube en 5 ms, y lo que sigue suena en su hora.
- [ ] Cambiar de `turn` con medio segundo calculado: no sale ni una muestra del anterior después de la bajada.
- [ ] Callar a 0,1 s del compás: ese golpe no se oye.
- [ ] El limitador vive en el Worklet, después de sumar los grupos: con todo al máximo nunca deja pasar 0,95.
- [ ] El Worklet se prueba cargándolo con un `AudioWorkletProcessor` de mentira, igual que se hace con el grabador.
- [ ] Commit: `feat: el sonido se calcula medio segundo por delante, en un hilo aparte`.

### Tarea 4: conectarlo a Modo ensayo

**Archivos:** crear `engine/remote.ts`; modificar `sound.ts`, `percussionSound.ts`, `band.ts`; tests `sing-band`, `percussion`, `voice-audio`, `sing-screen`.

**Produce:** `createSound(context, samples): Promise<Sound>`, con los mismos métodos de hoy (`note`, `organ`, `swell`, `pad`, `hold`, `release`, `click`, `percussion`, `mix`, `open`, `fade`), más `close()` y `health(): Promise<Health>`.

- [ ] Las muestras se decodifican de a una, pasan a 16 bits y se transfieren al Worker sin copiarlas. Viven ahí mientras la pantalla esté abierta: volver a tocar no las baja ni las pasa de nuevo.
- [ ] El Worker se abre con `new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' })` y se cierra en `band.close()`.
- [ ] `AHEAD = 0.9`; `RESERVE` queda en 0,25. La hora que se escucha sigue siendo `currentTime - outputLatency`.
- [ ] En `sing-band.test.mjs`, el navegador de mentira anota los eventos en lugar de los nodos. **Los tests de música, cuentas, líneas, percusión y cortes conservan lo que afirman**; solo se reescriben los que miran nodos (`convolvers`, filtros por golpe, reserva).
- [ ] Tests nuevos: parar durante la carga y `close()` terminan el Worker; si el Worker o el Worklet no abren, avisa `blocked`; diez «tocar y parar» seguidos dejan un solo Worker.
- [ ] Borrar los nodos viejos y sus ayudas. No queda el motor anterior como alternativa: para volver atrás se publica la versión anterior.
- [ ] `node --test tests/sing-band.test.mjs tests/percussion.test.mjs tests/voice-audio.test.mjs tests/sing-screen.test.mjs`, `npx tsc --noEmit`, `npm run lint`, `npm run build`.
- [ ] En Chrome con el build: tocar, parar, saltar de línea, cambiar tono, tempo y volúmenes, callar la percusión, esconder la página, y tocar sin internet habiéndola abierto una vez.
- [ ] Commit: `feat: Modo ensayo suena con el motor propio`.

### Tarea 5: que suene igual, que gaste poco, y publicarlo

**Archivos:** `scripts/audio/measure.mjs`, `docs/architecture.md`, `docs/qa.md`, `docs/operations.md`.

- [ ] `npm run audio:check` compara contra `reference.json`: cada caso a ±1,5 dB por banda, las colas a ±3 dB, el pico por debajo de 0,95. Falla si gasta más de un tercio del motor anterior, que se toma de git en la misma corrida.
- [ ] Ajustar solo niveles y tono del eco hasta cumplirlo.
- [ ] **Oído de Misael:** dos audios de 30 s de la misma canción, el de antes y el nuevo. Los números no prueban que suene bien, y es lo único del cambio que van a notar todos. No frena a nadie más: no hay página de prueba.
- [ ] Suite completa en grupos simultáneos, tipos, lint y build.
- [ ] Con el OK de Misael, publicar en `main` y comprobar en producción que toca.
- [ ] Mensaje para Nataly y Benja con los pasos: misma canción, un minuto completo, sin y con cajón.
- [ ] Commit: `docs: el motor de audio propio, cómo se mide y cómo se prueba`.

---

## Entrega 2: saber qué celular está al límite

### Tarea 6: guardar cómo le fue a cada celular

**Archivos:** migración `supabase/migrations/20270101000000_audio_health.sql`; crear `src/lib/audioHealth.ts`; modificar `band.ts` (`onHealth?(health: Health): void`, al parar y si sonó 10 s o más) y `SingScreen.tsx`; test `tests/audio-health.test.mjs`.

Tabla `audio_health`: `id`, `created_at`, `profile_id` (se vacía si se borra el perfil), `model`, `system`, `browser`, `cores`, `memory_gb`, `sample_rate`, `base_latency`, `seconds`, `gaps`, `gap_seconds`, `load`, `peak_load`, `lowest_cushion`, `percussion`, `song_id`, `app_version`. Permisos iguales a los de `listen_jobs`. Sin audio ni ubicación.

Los huecos los cuenta nuestro Worklet: funciona en cualquier Chrome y también en iPhone, sin esperar a `playbackStats`. El modelo se pide con `userAgentData.getHighEntropyValues`; en iPhone queda vacío.

- [ ] `statusOf(health): 'ok' | 'limit' | 'cuts'`. `cuts`: algún hueco. `limit`: `peakLoad` de 0,5 o más, o `lowest` menor a 0,15 s. Si no, `ok`. Tests en los bordes.
- [ ] Guardar nunca frena ni avisa: si falla o no hay red, se pierde esa fila. Sin tabla, nada se rompe.
- [ ] Commit: `feat: guardar cómo le fue al sonido en cada celular`.

### Tarea 7: verlo en Métricas

**Archivos:** crear `src/components/metrics/AudioDevices.tsx`; modificar `src/app/metricas/page.tsx`; test `tests/audio-devices.test.mjs`; `docs/qa.md`.

- [ ] Tarjeta «Sonido por celular», últimos 30 días, una fila por persona y modelo con su peor estado: «Se corta», «Al límite» o «Bien», cuántas veces tocó y cuándo fue la última. Primero los que se cortan.
- [ ] Sin datos: «Todavía nadie tocó con esta versión.» Si no se pudo leer, el resto de Métricas sigue igual.
- [ ] Aplicar la migración con respaldo y el OK de Misael; después publicar.
- [ ] Commit: `feat: Métricas muestra en qué celulares el sonido va justo`.

## Fuera de este plan

- SolidJS y app nativa: no cambian el gasto del audio.
- Firebase Test Lab: prueba apps instalables, no webs. Los celulares simulados de la tarea 3 y las medidas reales de la 6 cubren esto.
- La letra pintada por sílaba: si con el motor nuevo Benja sigue teniendo cortes, es lo primero a revisar, con los datos de la tarea 6.
