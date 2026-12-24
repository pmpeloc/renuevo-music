# Cantar con el piano y sacar el tono: plan

> El Bloque A es la tarea 010 de Duet y el Bloque B la 011, con el circuito de `docs/duet/README.md`. El Bloque C es de Claude Code.

**Goal:** que quien no toca ningún instrumento cante cada canción con un piano, en su tono y a su tempo, y que la app le diga cuál es ese tono con solo escucharlo.

**Architecture:** una función pura convierte acordes, recorrido y tiempos en compases y entradas de cada línea. Un reproductor de Web Audio los programa de a uno, y así tono y velocidad
cambian mientras suena. El motor de la 009 calcula el tono y abre la misma pantalla.

**Tech Stack:** el actual, más Web Audio. Sin dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-12-23-cantar-con-el-piano-design.md`. **Maquetas:** `docs/duet/maquetas/cantar-con-piano.html` (manda en pantalla, tiempos y sonido) y
`docs/duet/maquetas/tono-cantando.html` (solo para grabar, medir la voz y los errores).

## Global Constraints

- El audio grabado nunca sale de la memoria: ni red, ni `localStorage`, ni caché, ni registros.
- En prueba: no escribe en `service_songs` ni en `song_key_history`, y no manda avisos push.
- El piano es la referencia: ningún otro sonido lo tapa con los volúmenes de fábrica.
- El tono nunca cambia solo. La app no opina sobre cómo canta nadie.
- `src/lib/voice/*` y `src/lib/sing/*` sin React ni Supabase, con import relativo y extensión `.ts`.
- Tonos y transporte: `src/lib/chords.ts` y `MUSICAL_KEYS`. Recorrido: `src/lib/route.ts`. Acordes: `loadChart`. «Quién soy»: `useActiveProfile`.
- Desde 360 px. Botones de 44 px, teclado, contraste AA, `prefers-reduced-motion`. Voseo. Tokens de `globals.css` y componentes de `src/components/ui`.
- Las migraciones solo agregan y Duet no las aplica. Ninguna letra de terceros en el repo: usar la de la maqueta.
- Salamander Grand Piano, de Alexander Holm (CC BY 3.0): el crédito se ve en el panel «Sonido».

## Review Focus

1. **Queda música sonando entre dos partes:** el recuadro espera en la última línea cantada; no salta cuando empieza el acorde. (Tarea 1)
2. **Tocan una línea varias veces seguidas, o mientras carga el piano:** suena una sola vez, desde la última. (Tarea 3)
3. **Entra una llamada, se bloquea el celular o tocan «Atrás»:** se calla todo, y al volver se puede empezar de nuevo. (Tareas 3 y 4)
4. **Editan los acordes después de corregir los tiempos:** no se aplican tiempos al acorde equivocado. (Tarea 1)
5. **En iPhone, recién usado el micrófono:** el piano sale por el parlante y a volumen normal. (Tarea 6)

---

## Bloque A: cantar con el piano (Duet 010)

### Tarea 1: De los acordes a los compases

**Files:** crear `src/lib/sing/arrange.ts`, `tests/sing-arrange.test.mjs`.

**Produces:**

```ts
type SingChord = { root: number; steps: number[]; bass: number }; // desde la tónica, en semitonos; steps desde la raíz (usar `triad` de voice/key.ts)
type Entry = { line: number; beat: number };                      // en qué pulso del compás se empieza a cantar esa línea; con decimales
type Bar = { chord: SingChord; beats: number; entries: Entry[] };
type SingLine = { text: string; part: string | null };            // part: el nombre de la sección, solo en su primera línea
type Arrangement = { bars: Bar[]; lines: SingLine[]; signature: string };
type Timing = { signature: string; beats: Record<string, number> }; // clave: «índice del acorde en el texto guardado», valor: 1 a 32 pulsos
arrange(chart: Chart, original: MusicalKey, route: string[], timing: Timing | null): Arrangement | null // null: menos de 4 acordes o sin letra
startAt(a: Arrangement, line: number | null): { bar: number; skip: number; lead: number }
// null: desde el comienzo, con dos compases de entrada. Una línea: exactamente 3 pulsos enteros antes. skip: pulsos que se saltean de ese compás; lead: pulsos de cuenta
```

- `bars[0]` y `bars[1]` son la entrada, con el primer acorde. Un acorde que no se entiende alarga el anterior.
- Cada acorde vale 4 pulsos, o lo que diga `timing` si su `signature` (los acordes del texto guardado, en orden) coincide; si no, se ignora entera.
- El índice de un acorde es el del texto guardado, no el del recorrido: corregir el Coro lo corrige en todas sus vueltas.
- Las palabras que siguen a un acorde en su misma línea arrancan con él. Las que ya son de la línea siguiente se cantan al final del compás, justo antes del próximo acorde, a 0,4 pulsos
  por sílaba o menos si no entran. Ver `entry` en la maqueta.
- Líneas sin letra: suenan y no se muestran.

- [ ] Tests primero, con la canción de la maqueta: entradas de cada línea; un acorde de 8 pulsos deja la línea siguiente en el 8 y no en el 0; una línea que empieza antes de su acorde entra al final del
      compás anterior; recorrido `V1 V1 C`; `timing` con otra `signature` no cambia nada; un acorde raro alarga el anterior; `startAt` con entradas en los pulsos 0, 0.8, 2.1 y 3.9 da siempre `lead: 3`, y la
      primera sílaba cae como mucho un pulso después de la cuenta.
- [ ] Verlos fallar, implementar, verlos pasar. Commit: `feat: pasar los acordes a compases para cantar`.

### Tarea 2: Tempo y tiempos en la base

**Files:** crear `supabase/migrations/20261224000000_song_tempo.sql`, `src/lib/tempoStore.ts`, `tests/song-tempo-migration.test.mjs`; modificar `src/types/index.ts`, `supabase/schema.sql`.

- Tabla `song_tempo`: `song_id` clave primaria con borrado en cascada; `bpm numeric(5,1)` entre 40 y 220, puede faltar; `timing jsonb`, puede faltar; `updated_by` (perfil, `on delete set null`); `updated_at`.
  Permisos como `song_charts`. No va a Realtime.
- `loadTempo(songId): Promise<SongTempo | null>`; `saveTempo(songId, change: { bpm?: number | null; timing?: Timing | null }, profileId): Promise<boolean>`, sin pisar el campo que no cambia.

- [ ] Tests como `tests/song-charts-migration.test.mjs`, y de `saveTempo` con un cliente de mentira. Verlos fallar, escribir, verlos pasar. Commit: `feat: tempo y tiempos de cada canción`.

### Tarea 3: Piano, pad y metrónomo

**Files:** mover `docs/duet/maquetas/piano/*` a `public/piano/`; crear `src/lib/sing/voicing.ts`, `src/lib/sing/band.ts`, `tests/sing-band.test.mjs`.

**Produces:**

```ts
voicing(chord: SingChord, tonic: number, previous: number[] | null): { bass: number; upper: number[] } // midi; las voces se mueven lo menos posible
type Mix = { pad: number; click: number; clickAlways: boolean }; // 0 a 10; de fábrica 6, 6 y false
type BandState = { key: MusicalKey; bpm: number; mix: Mix };
createBand(o: { onLine(line: number): void; onCount(n: 3 | 2 | 1 | 'listen' | null): void; onEnd(): void; onProblem(p: 'load' | 'blocked'): void }): {
  play(a: Arrangement, line: number | null, state: BandState): Promise<void>; // corta lo anterior
  update(change: Partial<BandState>): void; // tono y tempo, desde el compás siguiente; volúmenes, al instante
  stop(): void; close(): void;
}
```

- Los números del sonido salen de la maqueta: notas y volúmenes de cada compás, filtros, compresor, limitador, reverberaciones, pad de tónica y quinta, y clic. Se puede ordenar el código, no cambiar cómo suena.
- Se programa un compás por vez, hasta 0,35 s antes. `stop` baja el volumen en 0,1 s: nada de cortes secos.
- `audioSession('playback')` (`voice/player.ts`) antes de sonar. Esconder la página o perder el contexto llama a `onEnd`.
- `/piano/*.mp3` se guarda en la caché del service worker la primera vez, para cantar sin internet.

- [ ] Tests con un contexto de mentira: cuenta 3, 2, 1 y clic en los pulsos justos; el clic se calla al entrar, salvo `clickAlways`; cambiar el tono vale desde el compás siguiente; tres `play` seguidos dejan uno solo; `stop` y `close` no
      dejan nada sonando; falla al bajar una nota da `load`; `voicing` da las notas del acorde y no salta más de una quinta.
- [ ] Verlos fallar, implementar, verlos pasar. Commit: `feat: piano, pad y metrónomo para cantar`.

### Tarea 4: Pantalla `/cantar`

**Files:** crear `src/app/cantar/page.tsx`, `src/components/sing/*`, `tests/sing-screen.test.mjs`; modificar `src/app/home/page.tsx`, `docs/architecture.md`, `docs/qa.md`.

- Sin parámetros: «Tus próximas canciones» (las que la persona canta desde hoy, sin repetir) y `SongSearch`. Con `?cancion=<id>`, y `&tono=` si viene, la canción. Sin `tono`: el que tiene en su próximo servicio, si no el último que usó, y
  si no el original.
- La maqueta, con título, tono y tempo arriba. «Sonido» abre los volúmenes, que se recuerdan en el dispositivo, y muestra el crédito del piano.
- «Corregir tiempos», en el mismo panel: con la canción parada, cada línea muestra sus acordes y cuántos pulsos dura cada uno, con − y +, y el tempo original. «Escuchar desde acá» y «Guardar para todos». Si falla, lo dice y no pierde lo cambiado.
- La pantalla no se apaga mientras suena (`useWakeLock`). La lista de líneas se puede desplazar con el dedo, y vuelve a la línea actual al cambiar de línea.
- Sin acordes: «Esta canción todavía no tiene acordes», con enlace a cargarlos y otra para elegir.
- En Inicio, debajo del próximo servicio, una tarjeta: «Cantar con el piano», «Elegí una canción y encontrá tu tono», con la etiqueta «En prueba».

- [ ] Tests: qué tono elige al abrir; no importa nada que escriba en servicios, historial ni avisos; al salir llama a `close`; cada línea es un botón con nombre. Verlos fallar, implementar, verlos pasar.
- [ ] `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build`. Commit: `feat: cantar con el piano, en prueba`.

## Bloque B: sacar el tono y el registro vocal (Duet 011)

### Tarea 5: Registro vocal e intentos en la base

**Files:** crear `supabase/migrations/20261225000000_voice_range.sql`, `src/lib/voiceStore.ts`, `tests/voice-range-migration.test.mjs`; modificar `src/types/index.ts`, `supabase/schema.sql`.

- `profiles`: `voice_low` y `voice_high text` (formato `^[A-G][#b]?[2-6]$`), `voice_measured_at timestamptz`. Pueden faltar.
- `key_attempts`: `id`; `profile_id` y `song_id` con borrado en cascada; `status` (`listened`, `sung`, `quiet`, `short`, `drift`); `take`, `hints` y `options jsonb`; `used` (el tono con que terminó cantando) y `real_key`, tonos de
  `musical_keys()` o vacíos; `version text`; `created_at`. Ninguna columna para audio. Permisos como `song_charts`.
- `saveRange`, `clearRange`, `saveAttempt` (devuelve el id o `null`) y `updateAttempt`.

- [ ] Tests primero, verlos fallar, escribir, verlos pasar. Commit: `feat: registro vocal y registro de la prueba`.

### Tarea 6: Grabar y seguir en `/cantar`

**Files:** crear `src/components/sing/FindKey.tsx`, `src/components/sing/MeasureVoice.tsx`, `src/lib/sing/fit.ts`, `tests/sing-fit.test.mjs`, `tests/find-key.test.mjs`; modificar `src/app/cantar/page.tsx`, `src/app/perfil/page.tsx`, `docs/architecture.md`,
`docs/operations.md`, `docs/qa.md`; borrar `src/lib/voice/backing.ts`, `createPlayer` de `src/lib/voice/player.ts` y sus tests, que ya no se usan.

**Produces:** `fitText(sung: VoiceRange, sungIn: MusicalKey, key: MusicalKey, range: VoiceRange | null): { text: string; suggested: MusicalKey | null }`, sobre `advise`.

- En `/cantar`, «No sé mi tono» abre la grabación de la maqueta vieja, con la letra a la vista si hay acordes: canta, «Listo» desde los 10 s de voz clara, corte a los 90 s. Analiza con `listenInParts` y `readKey`.
- Al terminar abre el piano en la primera opción. Con `clear`: «Cantaste en F». Sin `clear`: «Puede ser F. Probalo con el piano», y las otras opciones como botones chicos.
- Debajo, el registro: `fitText` se actualiza al cambiar el tono; la sugerencia es un botón. Sin registro medido, «Medir mi voz». Medir es como en la maqueta vieja: grave y aguda, 2 s cada una, con al menos 5 semitonos entre las dos.
- En Perfil, «Mi voz»: las dos notas, «Medir de nuevo» y «Borrar».
- Sin acordes cargados: `practice(key, null)` de `backing.ts` se muda a `arrange.ts` como arreglo de 8 compases sin letra.
- «¿Alguien tiene un teclado? Anotá el tono real», plegado, guarda `real_key`. Guardar un intento nunca frena la pantalla.
- Errores del micrófono: los textos de la spec anterior.

- [ ] Tests: el micrófono está apagado antes de que suene el piano; se va a mitad de la grabación y se descarta; `fitText` cómodo, justo arriba, justo abajo, los dos y sin registro; cantó en G y mira F: las notas bajan 2;
      falla al guardar y sigue; ningún pedido lleva muestras de audio.
- [ ] Verlos fallar, implementar, verlos pasar. Los cuatro comandos en verde. Commit: `feat: sacar el tono con la voz, en prueba`.

## Bloque C: Claude Code

- [ ] Buscar el tempo de las canciones, empezando por las más usadas, y pasarle la lista a Misael antes de cargarla.
- [ ] Al recibir la 010: navegador, 360 px, acostado, sin red, tocar líneas seguidas, volumen medido contra la maqueta. Migración con respaldo y OK, y después publicar con OK. Guía para el equipo.
- [ ] Al recibir la 011: el audio de Misael como micrófono (tiene que dar F), pedidos de red sin audio, y lo mismo de arriba.
- [ ] iPhone y Android reales, con el equipo. Ensayo con Rodrigo y teclado: anotar el tono real.
- [ ] Con 10 intentos confirmados de 4 personas o más, medir contra las metas y ajustar. Después, la integración en «Agregar canción» y «Editar canción».
