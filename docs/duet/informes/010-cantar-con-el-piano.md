# Informe 010 — Cantar con el piano, en prueba

**Rama:** `duet/010-cantar-con-el-piano` desde `duet/009-motor-del-tono`. Hecho por Claude Duet el 2026-12-24 en una computadora en
la nube, con Node 26.15.1. **Estado: PENDIENTE DE REVISIÓN POR CLAUDE CODE.** No se mergeó a `main` y no se tocó Vercel, Supabase
ni producción.

## Resultado corto

- Las Tareas 1 a 4 del plan (Bloque A) están programadas, sin dependencias nuevas: `/cantar`, la tarjeta en Inicio, «Corregir tiempos» y la tabla `song_tempo`.
- `npm ci`, `npm test` (637/637; 547 en la rama de la 009), `npm run lint`, `npx tsc --noEmit` y `npm run build` en verde.
- **Hay una migración y no se aplicó.** Primero la migración, después desplegar. Con la tabla vacía, o sin la tabla, se canta igual: 72 BPM, «estimado».
- **Nadie lo escuchó todavía.** No se probó en un navegador, ni en un celular, ni con Supabase real. El sonido sigue los números de la maqueta, pero solo se revisó con un audio de mentira.

## Commits de la rama

| Commit | Mensaje |
| :- | :- |
| `25fc55e` | `feat: pasar los acordes a compases para cantar` |
| `2355f44` | `feat: tempo y tiempos de cada canción` |
| `19671da` | `feat: piano, pad y metrónomo para cantar` |
| `01ef2ee` | `feat: cantar con el piano, en prueba` |
| (este) | `docs: informe de la tarea 010 de Duet` |

## Los tests, primero fallando

| Tarea | Corrida antes de escribir el código | Después |
| :- | :- | :- |
| 1 | `sing-arrange`: 0 de 1, `ERR_MODULE_NOT_FOUND …/src/lib/sing/arrange.ts` | 19/19 |
| 2 | `song-tempo-migration`: 0 de 1, `ERR_MODULE_NOT_FOUND …/src/lib/tempoStore.ts` | 8/8 |
| 3 | `sing-band` y `service-worker`: 12 de 14; fallan `ERR_MODULE_NOT_FOUND …/src/lib/sing/band.ts` y «las notas del piano quedan guardadas la primera vez y no se piden de nuevo» | 35/35, y `service-worker` completo |
| 4 | `sing-screen`: 0 de 1, `ERR_MODULE_NOT_FOUND …/src/lib/sing/choose.ts` | 27/27 |

Cuando falta el módulo, el archivo entero cuenta como un solo test. Después de esa primera corrida se agregaron o corrigieron casos
en los cuatro. En la Tarea 4, tres correcciones fueron errores del propio test (siglas del recorrido, un tipo que se llama
`PushSubscription`, el cliente de prueba). También se rompió el código a propósito en los puntos delicados, para ver que algún test lo notara.

## Para mirar primero

1. **Escucharlo al lado de la maqueta**, con parlante y con auriculares: volumen del piano, pad y metrónomo.
2. **En un iPhone:** que «Empezar» suene la primera vez, y qué pasa con una llamada, el bloqueo, «Atrás» y al volver. Tiene que callarse y poder empezar de nuevo.
3. **En un celular de 360 px:** la pantalla con «Sonido» abierto, y «Corregir tiempos» con una línea de muchos acordes.
4. **Con una canción real:** si el momento en que cambia la marca es cómodo para cantar.
5. **Salir de «Corregir tiempos» con cambios sin guardar**, con «Atrás»: usa el mismo aviso que el editor de acordes.

## Migración

`supabase/migrations/20261224000000_song_tempo.sql` solo agrega la tabla `song_tempo`, y también está en `schema.sql`. Se probó en un
Postgres local descartable, en una base nueva y sobre el esquema anterior: la tabla queda igual en los dos casos. Las políticas son
`allow_all`, como las demás: cualquiera puede corregir.

`updated_at` lo pone la app, sin trigger. Si dos personas corrigen la misma canción a la vez queda lo último que se guardó, pero el
tempo y los tiempos van por separado: cambiar uno no pisa el otro.

## Diferencias con la maqueta

La pantalla, los textos, los tiempos y los números del sonido son los de la maqueta, salvo esto:

- **Tocar la primera línea** da la cuenta directa de 3, como las demás. En la maqueta equivalía a empezar de cero.
- **Las sílabas** se cuentan solo en palabras. La maqueta sumaba 0,3 por cada espacio o signo suelto.
- **Los acordes con bajo** (`G/B`) usan ese bajo. La maqueta tocaba siempre la fundamental.
- **La marca de una línea que entra al comienzo de un compás** también se adelanta medio pulso a tempo lento.
- **La nota de adorno del bajo** en el pulso 2 es la del acorde más cercana a la quinta. Así no desentona en acordes con otro bajo o disminuidos.
- **«Parar» apaga en 0,1 s**, y el sonido se abre al empezar y se cierra al parar. Es para que en iPhone no choque con el micrófono de la 011.
- **«Más lento» y «Más rápido»** paran justo en el tempo original al cruzarlo. Si el original está fuera de 45–112, ese es el límite.
- **Tono y tempo se ven desde que abre**, y no solo después de empezar, como pide el plan. La explicación queda debajo hasta el primer comienzo.
- **El crédito del piano** está dentro de «Sonido», como pide el plan. En la maqueta estaba siempre a la vista.
- **Hay un enlace «Elegir otra» arriba**, que la maqueta no tenía.

## Decisiones

- **El recorrido es el habitual de la canción**, también si en el próximo servicio se cambió. La spec habla del recorrido de la canción.
- **Un tono en menor para una canción en mayor (o al revés) no se usa:** se pasa al siguiente de la lista, también si vino en `&tono=`.
- **Si no se puede leer en qué tono la canta la persona**, abre con lo que haya y lo avisa.
- **«Menos de 4 acordes»** cuenta los que se entienden y suenan en el recorrido. Con menos de 4, o sin letra, dice «A esta canción le faltan acordes o letra» y ofrece los mismos dos enlaces.
- **Un acorde que no se entiende** deja sonando el anterior. Si es el primero, se alarga la entrada.
- **En «Corregir tiempos»** una parte repetida aparece cada vez que se canta y comparte los tiempos. Las líneas sin letra también se pueden corregir. Cualquier cambio corta el sonido: se vuelve a escuchar con «Escuchar desde acá».
- **Si no se pudieron leer los tiempos guardados**, no deja corregir hasta reintentar, para no borrar lo de otra persona.
- **«Guardar para todos» manda solo lo que cambió.** El 72 estimado no se guarda si nadie lo escribió.
- **Si cambiaron los acordes**, los tiempos viejos no se usan y «Corregir tiempos» lo dice.
- **Una versión nueva de la app no recarga en `/cantar`**, igual que en `/tocar`.

**Archivos fuera de la lista del plan:** `src/lib/sing/sound.ts`, `choose.ts`, `mix.ts` y `fix.ts`; `src/lib/singStore.ts` (solo lecturas);
`src/lib/scroll.ts`, que salió de `ListView.tsx` sin cambios; `useWakeLock`, que ahora acepta si está activo; `ServiceWorkerRegister` y
`AppShell` (Inicio queda marcado en `/cantar`).

## Dudas

1. **Una sección escrita entera sin acordes** se amontona al final del último compás anterior: la letra está, pero la marca pasa muy rápido. ¿Alcanza con que alguien le cargue los acordes?
2. **«Usar este tono»** no está en el Bloque A, así que no se agregó. Hoy la persona encuentra su tono y lo carga a mano en el servicio.
3. **Los cambios de tono y tempo** tocados en los últimos 0,35 s de un compás entran un compás después. Igual que en la maqueta.
4. **El piano pesa unos 780 KB** y se baja con el primer «Empezar»; después sale de la caché. Con datos lentos, esa primera vez tarda.
5. **La QA contra producción:** guardar tiempos de una canción real no se puede deshacer desde la pantalla. En `docs/qa.md` quedó dicho que se pruebe solo con la canción QA.

## Qué se verificó y qué no

**Sí:** los cinco comandos. La build usó valores de prueba en una copia fuera del repo; con `next start`, `/cantar`, `/home`, `/tocar`,
`/sw.js` y una nota del piano responden 200. Aparte, la pantalla se montó en un navegador simulado, con datos y audio de mentira:
elegir canción, tono al abrir, cuenta, avance de líneas, tono y tempo, volúmenes, corregir, fallar al guardar y no perder lo
cambiado, guardar, y sonido cerrado al salir. En todo ese recorrido lo único que se escribió fue `song_tempo`. Esa prueba no está en el repo.

**No:** navegador real, celulares, lector de pantalla, cómo suena, llamadas y bloqueo de verdad, Supabase real y el service worker instalado.

## Documentos actualizados

`docs/architecture.md`, `docs/operations.md` (la migración) y `docs/qa.md` (qué probar en `/cantar`). La tabla de
`docs/duet/README.md` no se tocó: la actualiza Claude Code. El repo no tiene `progress.md` ni `CLAUDE.md`.
