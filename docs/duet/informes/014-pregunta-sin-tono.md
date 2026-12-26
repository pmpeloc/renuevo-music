# Informe 014: «¿Cómo cantó la gente?» también en las canciones sin tono

**Estado: revisada y en producción desde el 2026-12-26.** Lo que sigue es el informe como lo entregó Duet; la revisión está al final. Al entregarla: Rama `duet/014-pregunta-sin-tono`, desde `duet/013-recomendar-tono` en `1306075`. Sin mergear, sin publicar y sin aplicar migraciones.

## Resultado corto

Desde el día del servicio, la tarjeta muestra todas las canciones. En las que no tienen tono, primero se elige en cuál la cantaron y después se contesta. Ese tono queda solo en `song_answers`: el servicio no se toca.

La migración no cambió y el arreglo de la revisión en `FoundKey.tsx` sigue igual.

## Commits

| Commit | Qué trae |
|---|---|
| `5f7c559` | `feat: «¿Cómo cantó la gente?» también en las canciones sin tono, contando ahí en cuál la cantaron` |
| el siguiente | Documentación y este informe |

## Qué se ve

| Situación | En la tarjeta |
|---|---|
| Con tono en el servicio | Igual que antes |
| Sin tono, sin contestar | Botón «¿En qué tono la cantaron?». Fuerte, Normal y Le costó apagados, con «Primero elegí en qué tono la cantaron.» |
| Al tocar el botón | Hoja «¿En qué tono cantaron «…»?», sin ningún tono elegido. Se confirma con «La cantaron en Sol (G)» |
| Tono elegido, sin contestar | El tono y «Cambiar». No se guardó nada: al salir se pierde |
| Contestada, al volver a entrar | El tono y la respuesta. «Cambiar» guarda la misma respuesta con el tono nuevo |
| Después confirman el tono en el servicio | Manda ese. La respuesta se ve solo si es del mismo tono |

## Los tests

| | `1306075` | Esta rama |
|---|---|---|
| `npm test` | 804 | 812 de 812 |
| `npx tsc --noEmit`, `npm run lint`, `npm run build` | | Bien, con Node 26.15.1 (el build, con valores de prueba) |

- Nuevos: `tests/how-they-sang.test.mjs` (8). El de «solo de las que tienen tono» ahora pide todas, en el orden de la pantalla. Antes de tocar las pantallas fallaban los 4 que las miran.
- **Además, fuera del repo:** se montó la tarjeta en un DOM simulado (jsdom) con Supabase simulado y se tocaron los botones: elegir, contestar, volver a entrar, cambiar el tono, fallar al guardar, al cambiar el tono y al borrar, confirmar el tono con la hoja abierta y sin la migración. Las 8 escrituras fueron a `song_answers`. El foco vuelve al botón al confirmar. No quedó en el repo porque sumaría una dependencia.

## Para mirar primero

1. **A 360 px y con letra grande:** el botón baja a su propio renglón si no entra al lado del título. Está pensado así, pero nadie lo vio.
2. **Con muchas canciones:** el aviso «No se pudo guardar» sigue al pie de la tarjeta, como en la 013. Ahora la lista es más larga y puede quedar fuera de la vista.
3. **El servicio con otro celular mirando:** contar un tono no tiene que mover nada ahí.

## Decisiones

- **La hoja confirma con un botón**, en vez de guardar al tocar un tono: así se puede pasar de mayor a menor sin guardar uno de paso.
- **«Sin especificar»** viene con `KeyPicker` y deja la hoja sin tono: no se puede confirmar. No se tocó ese componente. Para sacar una respuesta, se la vuelve a tocar, como siempre.
- **Al borrar la respuesta, el tono queda a la vista** hasta salir, por si se quiere contestar otra cosa.
- **Archivos de más:** `src/lib/sing/heard.ts`, con la regla de qué tono vale, para probarla sin pantalla; y una línea en `docs/architecture.md`, que decía «en las canciones con tono».

## Lo que no se pudo probar

- Navegador y celulares reales, así que tampoco los desbordes ni el tamaño real de los botones. En el código, todos tienen 44 px de alto o de área táctil.
- Lector de pantalla real.
- La base real y dos celulares a la vez.

## Dudas

- Si dos personas recuerdan tonos distintos, queda el último. Es la misma duda de la 013 sobre quién contesta.

## Para el cierre

- **Falta:** la revisión de Claude Code y el OK de Misael para la migración `20261226120000_song_melodies.sql` y para publicar la 013 y la 014 juntas.
- Se actualizaron `docs/architecture.md`, `docs/qa.md` y la fila 014 de `docs/duet/README.md`.
- El repo no tiene `progress.md`, `CLAUDE.md` ni `AGENTS.md` en la raíz. Si se crean, el cierre de esta tarea va ahí también.

## Revisión de Claude Code (2026-12-26)

Revisada en la PC, con Chrome sin ventana a 360×740 y las respuestas simuladas: nada se escribió en la base. Sin mergear, migrar ni publicar.

**Corregido:** «No se pudo guardar» quedaba al pie de la tarjeta y, con 4 canciones, fuera de la vista. Ahora sale en la canción que se tocó, con un test.

**Bien:** el botón baja a su renglón y no desborda, tampoco con letra al 130 %; sin tono no se puede contestar; elegir el tono no guarda; contestar, cambiar el tono y volver a entrar; si falla, vuelve lo de antes; con tono en el servicio, igual que en la 013; en un servicio futuro o sin la migración, la tarjeta no aparece. La única escritura fue a `song_answers`, así que el servicio que mira otro celular no cambia.

**Falta:** celulares reales, dos a la vez, y la base real con la migración aplicada.
