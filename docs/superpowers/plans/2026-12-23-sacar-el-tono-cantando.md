# Sacar el tono cantando, versión de prueba: plan

> Las Tareas 1 a 4 las programó Claude Duet en la 009. **Lo que seguía cambió:** ver `2026-12-23-cantar-con-el-piano.md`.

**Goal:** que quien canta sin tocar un instrumento sepa en qué tono canta y si le queda cómodo, y que el equipo lo pruebe con datos que permitan ajustarlo.

**Architecture:** el celular graba en memoria, y funciones puras pasan de muestras a notas, de notas a tonos y de tonos a una recomendación. La persona
confirma de oído con acordes sintetizados. A la base van solo textos: el rango de voz en el perfil y cada intento de la prueba.

**Tech Stack:** el actual, más Web Audio (`AudioWorklet`). Sin dependencias nuevas, salvo lo que permite la spec.

**Spec:** `docs/superpowers/specs/2026-12-23-sacar-el-tono-cantando-design.md`. **Maqueta aprobada:** `docs/duet/maquetas/tono-cantando.html` (manda en
pantallas, textos y orden; sus sonidos y su voz son de mentira).

## Global Constraints

- El audio nunca sale de la memoria: ni red, ni `localStorage`, ni caché, ni registros. Solo salen las notas, como texto.
- La versión de prueba no cambia ninguna lista, ningún `service_songs` ni `song_key_history`, y no manda avisos push.
- Nunca dice un tono como seguro: «El más probable» solo con ventaja clara, y la recomendación nunca se aplica sola.
- La app no opina sobre cómo canta nadie.
- `src/lib/voice/*` sin React ni Supabase, con import relativo y extensión `.ts`; solo `recorder.ts` y `player.ts` tocan el navegador.
- Tonos y transporte: `src/lib/chords.ts` y `MUSICAL_KEYS`. «Quién soy»: `getActiveProfileId()` / `useActiveProfile`.
- Desde 360 px. Botones de 44 px, teclado, contraste AA, `prefers-reduced-motion`. Voseo. Tokens de `globals.css` y componentes de `src/components/ui`.
- Números de la spec: 10 s de voz clara para habilitar «Listo»; corte a los 90 s; hasta 3 opciones; hasta 6 semitonos; nota del rango sostenida 2 s.
- La migración solo agrega. Duet no la aplica. Ninguna letra ni melodía de terceros en el repo.

## Review Focus

1. **En iPhone, después de usar el micrófono, el sonido sale bajito o por el auricular:** el micrófono se apaga del todo antes de reproducir. (Tarea 4)
2. **Entra una llamada o se bloquea el celular mientras canta:** se corta, se descarta y vuelve al paso 1; nunca analiza media grabación. (Tareas 4 y 7)
3. **Alguien canta desafinado parejo, un cuarto de tono arriba:** el tono es el más cercano y los acordes suenan corridos igual, sin chocar. (Tareas 1 y 3)
4. **Alguien toca «Atrás» mientras suena o graba:** se apagan el micrófono y el sonido. (Tarea 7)
5. **Se corta internet al terminar:** ve su tono igual, y no se le pide cantar de nuevo porque falló guardar el intento. (Tarea 6)

---

## Bloque A: motor (Duet 009)

### Tarea 1: De la voz a las notas

**Files:** crear `src/lib/voice/notes.ts`, `tests/voice-notes.test.mjs`, `tests/helpers/sing.mjs`.

**Produces:**

```ts
type SungNote = { midi: number; start: number; duration: number }; // midi con decimales (A4 = 69), sin corregir la afinación; segundos
type Take = { notes: SungNote[]; voiced: number; tuning: number; drift: number };
// voiced: segundos de voz clara. tuning: corrimiento general en semitonos, de -0.5 a 0.5. drift: cuánto se corrió del principio al final, en semitonos.
listen(samples: Float32Array, sampleRate: number): Take
heldNote(samples: Float32Array, sampleRate: number): number | null // la nota sostenida 2 s, redondeada; null si no la hubo
noteName(midi: number): string        // 45 → 'A2', 63 → 'Eb4', con los nombres de MUSICAL_KEYS
parseNote(name: string): number | null
```

`tests/helpers/sing.mjs` exporta `sing(notes, { sampleRate = 48000, cents = 0, drift = 0, vibrato = 0, noise = 0, seed = 1 }): Float32Array`, con armónicos como los de una
voz, y ruido repetible.

- [ ] Tests primero. Una escala de A2 a C6 da cada nota con error menor a 0.3 semitonos, sin saltos de octava, a 44100 y a 48000. Una nota repetida con
      un silencio en el medio son dos. Vibrato de ±0.5 semitonos a 5.5 Hz es una sola nota. `cents: 40` da `tuning` entre 0.3 y 0.5. Subir 1 semitono de a poco da
      `drift` mayor a 0.7; cantar parejo, menor a 0.2. Silencio o ruido solo: `notes` vacío y `voiced` menor a 0.5. `heldNote`: 2 s de E4 da 64; 1 s, `null`; un
      barrido, `null`. `noteName` y `parseNote` van y vuelven de C2 a C6; `parseNote('H2')` es `null`.
- [ ] Verlos fallar: `node --test tests/voice-notes.test.mjs`.
- [ ] Implementar. Voz entre 65 y 1100 Hz. 90 s se analizan en menos de 5 s en Node.
- [ ] Verlos pasar, y commit: `feat: detectar las notas cantadas`.

### Tarea 2: De las notas al tono y a la recomendación

**Files:** crear `src/lib/voice/key.ts`, `src/lib/voice/advice.ts`, `tests/voice-key.test.mjs`, `tests/voice-advice.test.mjs`.

**Consumes:** `SungNote`, `Take`, `noteName` (Tarea 1); `shiftKey`, `isMinor`, `parseChord` (`chords.ts`).

**Produces:**

```ts
const ANALYSIS_VERSION: string; // empieza en '1'; cambia con cada ajuste del cálculo
type Hints = { original: MusicalKey; chords: string[] } | null; // de los acordes cargados
type KeyOption = { key: MusicalKey; score: number };            // de mayor a menor, de 0 a 1
type Reading =
  | { ok: true; options: KeyOption[]; clear: boolean; low: number; high: number } // de 1 a 3; low y high en midi redondeado
  | { ok: false; reason: 'quiet' | 'short' | 'drift' };
readKey(take: Take, hints?: Hints): Reading

type VoiceRange = { low: number; high: number };
type Advice =
  | { fit: 'ok'; key: MusicalKey }
  | { fit: 'high' | 'low' | 'both'; key: MusicalKey; suggested: MusicalKey; shift: number; fits: boolean }
  | { fit: 'unknown'; key: MusicalKey };
advise(key: MusicalKey, sung: { low: number; high: number }, range: VoiceRange | null): Advice
```

`readKey` recibe solo notas y números: así se puede recalcular un intento guardado. `quiet`: menos de 3 s de voz; `short`: menos de 10; `drift`: más de 0.7 semitonos.
`low` y `high` salen de notas que suman 0.3 s o más, para que un grito o un error suelto no cuente.

`advise`: gana el corrimiento más chico en el que entra; a igual distancia, el tono de `D B A C E G` (con sus relativos menores), y si no, el más grave. Si no
entra en ninguno (`fits: false`), el que menos se pasa arriba, después abajo, después el más cercano.

- [ ] Tests de `key`. Cuatro melodías inventadas (dos mayores y dos menores, que terminen en la tónica y con forma de estrofa y coro), en los 12 tonos, pasando por
      `sing` y `listen`: el correcto está entre las opciones siempre, y primero en 9 de cada 10. Lo mismo con `cents: 40` y con vibrato. Con `hints` en mayor, ninguna opción es menor.
      Con acordes cargados, el puntaje del tono correcto no baja. `clear` es falso en una melodía de tres notas que sirve para dos tonos. Cada `reason`.
- [ ] Tests de `advise`, con rango A2–E4 (45–64). Cantó 48–62: `ok`. Cantó en G 48–66: `high`, sugiere F, `shift: -2`, `fits: true`. Cantó en C 43–60: `low`, `shift: 2`. Cantó 40–70:
      `both`, `fits: false`, y se pasa menos arriba que abajo. Sin rango: `unknown`. Nunca más de 6 semitonos. El modo se conserva.
- [ ] Verlos fallar, implementar, verlos pasar. Commit: `feat: sacar el tono y recomendar uno cómodo`.

### Tarea 3: Los acordes que acompañan

**Files:** crear `src/lib/voice/backing.ts`, `tests/voice-backing.test.mjs`.

**Produces:**

```ts
type BackingChord = { midis: number[]; start: number; duration: number }; // midis con decimales: ya llevan la afinación de quien cantó
backing(notes: SungNote[], key: MusicalKey, tuning: number): BackingChord[]  // debajo de la grabación
practice(key: MusicalKey, chart: { original: MusicalKey; chords: string[] } | null): BackingChord[] // una vuelta de 8 acordes de 2 s
```

`backing` usa solo los básicos del tono (I, IV, V, vi; en menor i, iv, v, VI), elige el que más coincide con las notas de cada tramo de unos 2 s, y empieza y termina en la tónica.
`practice` usa los primeros acordes cargados, transpuestos; si no hay 4 que se entiendan, I–V–vi–IV (en menor, i–VI–III–VII).

- [ ] Tests: cubre toda la grabación sin huecos ni superposiciones. Una melodía en G acompañada en G coincide en más notas que acompañada en D o en C. `tuning: 0.4` corre todas las notas 0.4.
      `practice('F', …)` con acordes escritos en G los da dos semitonos abajo. Un acorde que no se reconoce se saltea. Sin notas, lista vacía.
- [ ] Verlos fallar, implementar, verlos pasar. Commit: `feat: acordes para confirmar el tono de oído`.

### Tarea 4: Micrófono y parlante

**Files:** crear `src/lib/voice/recorder.ts`, `src/lib/voice/player.ts`, `public/voice-worklet.js`, `tests/voice-audio.test.mjs`.

**Produces:**

```ts
type RecorderProblem = 'denied' | 'missing' | 'interrupted';
type Recorder = { stop(): Promise<{ samples: Float32Array; sampleRate: number }>; cancel(): void };
startRecorder(o: {
  onLevel(level: number): void;      // 0 a 1, unas 10 veces por segundo
  onVoiced(seconds: number): void;   // voz clara acumulada
  onProblem(problem: RecorderProblem): void;
  maxSeconds: number; onLimit(): void;
}): Promise<Recorder>
createPlayer(): {
  play(o: { recording?: { samples: Float32Array; sampleRate: number }; chords: BackingChord[]; loop?: boolean; onEnd?(): void }): Promise<void>;
  stop(): void; close(): void;
}
```

- Micrófono con `echoCancellation`, `noiseSuppression` y `autoGainControl` en `false`. `stop` y `cancel` apagan todas las pistas y cierran el contexto; `stop` termina cuando ya están apagadas.
- `interrupted`: la pista se corta o se silencia, el contexto queda `interrupted` o `suspended`, o la página se esconde. Descarta lo grabado y avisa una sola vez.
- Los acordes se sintetizan con osciladores y suenan más bajo que la voz. Un `play` nuevo corta el anterior.
- El análisis no puede trabar la pantalla más de 100 ms: por partes o en un worker, a criterio de Duet. Si agrega archivos, que el service worker no guarde nada nuevo.

- [ ] Tests con un micrófono y un contexto de mentira: los tres pedidos en `false`; permiso negado da `denied`; sin micrófono, `missing`; esconder la página da `interrupted` una vez y apaga
      las pistas; `stop` apaga antes de devolver; llega al máximo y llama a `onLimit`; `play` dos veces corta el primero; `close` corta todo.
- [ ] Verlos fallar, implementar, verlos pasar. Commit: `feat: grabar la voz y reproducirla con acordes`.

## Bloques B y C

Reemplazados por `2026-12-23-cantar-con-el-piano.md`.
