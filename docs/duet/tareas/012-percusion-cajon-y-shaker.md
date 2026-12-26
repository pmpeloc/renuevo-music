# Tarea 012 — Cajón y shaker en «Modo ensayo», en prueba

**Sin migración:** el ritmo de cada canción va adentro de `song_tempo.timing`, que ya existe; lo demás queda en cada celular.

**Repo:** `pmpeloc/renuevo-music`. Rama `duet/012-percusion`, desde el último `main`.
**Tamaño:** mediana a grande. Va después de la 011, que ya está en `main`. Se cruza con la 013 (tono recomendado) en `SingScreen.tsx` y en los documentos: la que se mergee segunda, junta las dos.

Un cajón y un shaker que acompañan al piano y siguen la canción: suaves en la estrofa, llenos en el coro, con un remate antes de cambiar de parte.
Misael ya eligió el sonido en una maqueta. Quedan afuera el bajo, el platillo, elegir cuánto toca el teclado, y escuchar o ver a la banda.

## Qué hacer

Con los tests primero y un commit por parte. Antes, leé `DESIGN.md` y todo `docs/duet/maquetas/percusion/`:

- `motor.mjs`: qué golpes tocan en cada compás. Es código de referencia, ya probado con canciones reales.
- `esperado.json`: lo que da ese código con cuatro canciones. Sirve de prueba.
- `frases.json`: los ritmos, tocados por bateristas. `percusion.bin` y `golpes.json`: los 93 golpes grabados. `sonido.mjs`: ecualización, reverb y volúmenes.
- `LICENCIA.md`: el texto de las licencias.

### 1. El motor: `src/lib/sing/percussion.ts`

- Pasá `motor.mjs` a TypeScript con el estilo del repo, sin React ni Supabase. Los nombres van en inglés; los números y las reglas, iguales. `frases.json` va al lado.
- En `arrange.ts`, cada `Bar` con `down` lleva también `part`, el nombre de su sección, y `Timing` y `Arrangement` suman `rhythm?: 'slow' | 'medium' | 'fast'`, que pasa como `feel` y `sound`.
- El test compara con `esperado.json`, con una tolerancia de 0,0001. Si algo no da igual, está mal el puerto: no cambies el esperado.

### 2. Los golpes grabados

- `percusion.bin` va a `public/piano/`, sin tocarle un byte, y `golpes.json` a `src/lib/sing/`. En `/piano/`, `public/sw.js` ya lo guarda para usarlo sin internet: **no cambies `sw.js`**.
- Pesa 505 KB. Se baja una sola vez, recién cuando alguien prende el cajón o el shaker; decodificado ocupa unos 6 MB, y se suelta en `close()` con el piano.
- Cada golpe es el MP3 entre `de` y `a`. Después de decodificarlo, buscá la primera muestra que pasa el 8 % de su pico: el golpe arranca `umbral` segundos antes de eso (nunca antes de 0). Sin ese recorte
  llega tarde, porque cada navegador agrega otro silencio.
- En `golpes.json`, cada tipo de golpe tiene sus capas, de suave a fuerte, y cada capa, sus tomas. Se elige con `capaDe` y `elegidor` (uno por cada `play`).

### 3. Cómo suena: `sound.ts`

- Para un golpe que cae en `t`: arranca en `t - ataque`, con el `tono` de `elegidor` como `playbackRate` y de ganancia `ganancia(golpe) × toma.ganancia × fuerza`. De ahí sigue el camino que dice `sonido.mjs`.
- Cinco cadenas de filtros para toda la canción, no una por golpe. La reverb se arma solo si hace falta: con percusión prendida y sin «Sin».
- Cuelga de `master`, así pasa por el limitador de siempre, y `fade` también la corta.
- El volumen usa la misma curva que el pad: `(v / 6) ** 1.6`.

### 4. Cuándo suena: `band.ts`

- Los compases se arman una vez por `play`, con `compasesDe` y el arreglo completo, **antes** de `entrance`. `entrance` recorta y agrega al principio, pero el final no cambia: alineá los pulsos contando desde el final.
- Suena desde el primer `Bar` que no es `quiet`: ni en la cuenta ni antes de la primera parte. Al empezar por la mitad de un compás, solo suenan los golpes que faltan.
- Un golpe cae en el pulso `desde + q × (pulsos de un compás de percusión) / 16`, más `corre` segundos. El compás de percusión tiene 4 pulsos, u 8 en las canciones rápidas.
- **Un `Bar` es un acorde y puede durar varios compases.** No programes todos sus golpes juntos: guardalos en una cola y que `tick()` suelte los que entran en `AHEAD`. Si no, «Callar» tarda en hacer efecto.
- El tono y el tempo cambian donde cambia el piano. Callar, volver, y prender o apagar el cajón o el shaker entran en el compás de percusión siguiente; los volúmenes, al instante. Lo que ya estaba programado de
  ese compás en adelante se cancela.
- El reloj es del piano: la percusión no frena al final ni corre nada.
- El metrónomo no cambia: suena en la cuenta o en toda la canción, según lo que prendió cada uno, y nunca aparece solo. La percusión no lo prende ni lo apaga. Donde la banda se calla un compás o más, toca la percusión.
- Si la percusión no se puede bajar o decodificar, el piano sigue igual y el panel lo avisa. Nunca llama a `fail`. Si se prende con la canción sonando, entra en el compás siguiente a estar lista.
- `onPercussion` avisa, con las `cues` de siempre, qué parte y qué instrumentos empiezan a sonar.

### 5. Qué toca en cada canción

Ya está resuelto en `motor.mjs`; acá, para revisarlo:

| La canción | Qué hace |
| :- | :- |
| Sin nada medido | Sigue los nombres de las partes: introducción suave, estrofa baja, pre-coro que crece, coro lleno, puente que crece y último coro al máximo. Un nombre que no conoce va entre la estrofa y el coro. No inventa pausas. |
| Con fuerza medida (`force`) | Lo medido manda: suave se toca como estrofa y fuerte, como coro. |
| Con cortes de la banda (`riff` vacío) | Si dura menos de un compás, calla y vuelve con ella. Si dura un compás o más, sigue tocando: es donde la banda la deja sola. |
| Con partes de largo raro | El compás que sobra se toca cortado. Si anuncia un cambio, suena el final del remate. |
| De más de 112 BPM | Cuenta a la mitad, para no llenar de golpes. |

- El ritmo sugerido sale de `ritmoDe`, siempre con el tempo **original**: no cambia porque alguien pruebe la canción más lenta.
  `play` lo recibe aparte, porque `state.bpm` es el que se está probando. El que se guarda reemplaza a lento, medio o movido; contar a la mitad se decide igual.
- Sin tempo cargado, en 6/8 o si no se pudo leer el tempo, no hay percusión. Los botones quedan a la vista, deshabilitados, con el motivo:
  «Para sumar percusión, marcá el tempo en «Corregir tiempos».» · «Por ahora la percusión toca solo en 4/4.» · «No se pudo leer el tempo. Volvé a abrir la canción.»

### 6. En la pantalla

**En Ajustes → «Sonido»,** debajo de los dos controles del metrónomo, que quedan como están, un grupo «Percusión»:

- Dos botones que se prenden y apagan, «Cajón» y «Shaker» (`aria-pressed`). La primera vez vienen apagados.
- Volumen «Percusión», de 0 a 10, como los otros. Empieza en 6.
- «Reverb»: Sin, Suave o Más. Empieza en Suave.
- «Ritmo, para todos»: Lento, Medio o Movido, con el sugerido marcado hasta que alguien elija otro.
- Mientras baja: «Preparando la percusión…». Si falla: «No se pudo cargar la percusión. El piano sigue igual.», con «Probar de nuevo».
- Si la canción no tiene los acordes completos, el piano toca una vuelta de acordes: ahí no hay partes que seguir, y el grupo no aparece.
- El crédito, debajo del del piano: «Ritmos: Groove MIDI Dataset, de Google (CC BY 4.0), adaptados. Cajón: Karoryfer. Shaker: FreePats.»

**Abajo, arriba de los botones de siempre,** una barra de una línea, solo mientras suena la canción con el cajón o el shaker prendidos:

- A la izquierda, qué suena y en qué parte: «Cajón y shaker» y, más chico, «Coro». A la derecha, un botón: «Callar» o «Que vuelva» (`aria-pressed`).
- Al tocarlo, el texto chico dice «Calla en el próximo compás» o «Vuelve en el próximo compás» hasta que pasa. Al parar la canción se olvida: la próxima vez suena.
- En la fila de `SingKeyBar`, cuando esa barra solo informa («Cantás en…»), la reemplaza. Si hay un tono para confirmar o un problema, se ven las dos: que en 360 × 640 la letra siga teniendo lugar.

### 7. Qué se guarda

- **En el celular:** cajón, shaker, volumen y reverb, en `Mix` (`renuevo:cantar`), validados uno por uno en `loadMix`. Lo que ya estaba guardado sigue valiendo.
- **Para todos:** solo el ritmo, en `timing.rhythm`, cuando alguien lo elige. `saveTempo` pisa `timing` entero: justo antes de guardar, volvé a leer con `loadTempo` y cambiá solo ese campo. Si no había `timing`, va
  `{ signature, beats: {}, rhythm }`. Si no se guardó, avisá y dejá el que estaba.
- En `fix.ts`, `tempoChange` arma `timing` de nuevo: sumá `rhythm` a lo que se conserva siempre, como `feel`. Si no, «Corregir tiempos» lo borra.

### 8. Documentos

`docs/architecture.md` y `docs/qa.md` en «Modo ensayo», `public/piano/LICENCIA.md` con lo de la percusión, y el estado de esta tarea en `docs/duet/README.md`.

## Cuidado

- **Con el cajón y el shaker apagados, todo suena y se ve como hoy.** No se baja ni se arma nada de la percusión.
- No cambies los avisos push ni nada de `public/sw.js`.
- No vuelvas a convertir ni recortes los golpes: son los que escuchó Misael. El primero lleva una etiqueta de origen adentro; dejala. `golpes.json` ya la cuenta.
- Los volúmenes de `sonido.mjs` son de la maqueta, contra una guitarra. Dejalos así: Claude Code los ajusta contra el piano.
- No apliques migraciones ni uses secretos reales. Para la build, valores de prueba como en la tarea 001.
- No bajes Chromium: las pruebas con navegador las hace Claude Code.
- Si algo te parece mejor de otra forma, anotalo en el informe y hacelo como está.

## Criterios

- `npm ci`, `npm test`, `npm run lint`, `npx tsc --noEmit` y `npm run build` en verde con Node 26, con su resumen en el informe.
- Sin dependencias nuevas. Lo que ya existe sigue funcionando igual.
- Con tests:
  - El motor da lo de `esperado.json`, y dos veces seguidas da lo mismo.
  - Entrando por cualquier línea, los golpes caen en los mismos pulsos que en la canción entera.
  - Con un acorde de 32 pulsos, «Callar» y «Que vuelva» hacen efecto en el compás siguiente.
  - Si cambia el tempo a mitad de camino, la percusión sigue junto al piano.
  - No suena en la cuenta, en los cortes cortos, en 6/8 ni sin tempo. En los largos suena, y el metrónomo sigue como lo eligió cada uno.
  - Si falla la descarga, el piano sigue. Sin internet y ya bajada, suena.
  - `percusion.bin` pesa 505.001 bytes, y cada golpe de `golpes.json` cae adentro.
  - Apagada, no hay ningún pedido de red ni nodo de audio de más.
  - Elegir el ritmo no pisa lo que otra persona corrigió recién, y «Corregir tiempos» no borra el ritmo.

## Lo que prueba Claude Code en el navegador

- El volumen contra el piano, midiendo. En la maqueta el cajón quedó entre 0 y 4 dB por debajo de la guitarra, y el shaker, entre 7 y 11 en los coros. Que el limitador no trabaje más que un instante.
- Cuánto procesador gasta, con reverb y sin ella, frenando el equipo como un celular. Si pasa lo de `docs/architecture.md` con el eco en vivo, se graba la reverb en vez de armarla.
- «¿A Quién Iré?», «Hay Libertad» (por los cortes) y una rápida, enteras. La pantalla en 360 × 640. Sin internet.

## Lo que solo puede decir Misael

- En un Android y en un iPhone, con auriculares: una canción entera, sin cortes ni golpes que lleguen tarde. Por el parlante del celular el golpe grave casi no se oye, y es normal.
- Si las rápidas quedan bien contadas a la mitad: «Digno eres tú» y «Toda Lengua y Toda Nación». Esto no estaba en la maqueta y nadie lo escuchó. El pre-coro y las partes cortadas, tampoco.
- En el templo, por la consola: empezar con la reverb en «Sin», porque el salón ya tiene la suya.

## Informe

`docs/duet/informes/012-percusion-cajon-y-shaker.md`, con «PENDIENTE DE REVISIÓN POR CLAUDE CODE», los commits, las decisiones que tomaste, lo que no pudiste probar y los cruces con la 013.
