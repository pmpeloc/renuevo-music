# Informe 013 — Recomendar el tono para que cante toda la iglesia

**Rama:** `duet/013-recomendar-tono`, desde `main` (`59ec808`), que ya tiene la 011. Se empezó sobre `duet/011-tono-con-la-voz` (`e0adaaa`) y se pasó a `main` antes de subirla: entre una y otra solo cambia una línea de `docs/duet/README.md`. Hecho por Claude Duet el 2026-12-26 en una
computadora en la nube, con Node 26.15.1. **Estado: PENDIENTE DE REVISIÓN POR CLAUDE CODE.** No se mergeó a `main`, no se cambió la rama 011 y no se tocó Vercel, Supabase ni producción.

## Resultado corto

- Al elegir el tono de una canción, la app recomienda uno en que cante toda la congregación, y dice si el elegido queda alto o bajo. **Nunca lo cambia sola.**
- Aprende de «¿Cómo cantó la gente?», una pregunta por canción en la pantalla del servicio, desde ese día.
- La melodía se carga cantándola una vez en Registro vocal o a mano. **Hoy no hay ninguna cargada:** al principio, en casi todas va a decir «Todavía no conozco esta melodía».
- `npm test` (804/804; 754 en la 011), `npm run lint`, `npx tsc --noEmit` y `npm run build` en verde. Sin dependencias nuevas.
- **Hay una migración y no se aplicó.** Va antes de desplegar. La de la 011 ya está aplicada, según `docs/duet/README.md`.
- **No se probó en un navegador, en un celular ni con Supabase real**, y nadie comprobó todavía con la congregación si los tonos aciertan.

## Commits de la rama

| Commit | Mensaje |
| :- | :- |
| `a0f4ffc` | `feat: en qué tono canta más fuerte toda la iglesia, la regla y sus textos` |
| `26f552a` | `feat: dónde se guarda la melodía de cada canción y cómo cantó la gente` |
| `e9ccf8e` | `feat: tono recomendado para la congregación, melodía desde Registro vocal y «¿Cómo cantó la gente?»` |
| (este) | `docs: informe de la tarea 013 de Duet` |

## Qué se ve y dónde

| Pantalla | Qué hay de nuevo |
| :- | :- |
| Agregar o editar una canción de un servicio | Debajo de «Tono», el recomendado, «Usar…» y «Cargar la melodía». Mira la voz de quien la dirige |
| Modo ensayo, con el piano parado | Lo mismo, con la voz de quien está mirando |
| Después de «Sacar mi tono» | «Guardar la melodía», para todos |
| Registro vocal | «La voz de la iglesia»: hasta dónde llega y tres canciones para cantar primero, de las 20 más usadas |
| Servicio, desde su fecha | «¿Cómo cantó la gente?»: Fuerte, Normal o Le costó (alta o baja) |

## Los tests

Los archivos de prueba, corridos sobre el código de `main` y sobre esta rama:

| Archivo | Sobre `main` | En la rama |
| :- | :- | :- |
| `congregation` | no arranca: falta `sing/congregation.ts` | 19/19 |
| `congregation-text` | no arranca: falta `sing/congregationText.ts` | 10/10 |
| `song-melodies-migration` | no arranca: falta `melodyStore.ts` | 11/11 |
| `congregation-screens` | no arranca: faltan las pantallas | 9/9 |
| `voice-key` | no arranca: falta `pitches` | 12/12 |
| `voice-screens` | 8 de 9 | 9/9 |

La regla, los textos y los datos se escribieron con sus tests. `congregation-screens` se escribió **después** de las pantallas y solo lee el código: no las dibuja.
Aparte, `KeyAdvice` y `SaveMelody` se dibujaron con React en el servidor, fuera del repo, para leer los textos en ocho situaciones.

## Para mirar primero

1. **Que no confunda:** la tarjeta debajo de «Tono», a 360 px, con el teclado abierto y con la letra agrandada.
2. **Una canción conocida:** sacar el tono, guardar la melodía y ver si el recomendado suena razonable con mujeres y varones cantando juntos.
3. **«Usar…» en Modo ensayo** cuando esa persona dirige la canción en un próximo servicio: tiene que seguir siendo una prueba, sin avisar a nadie hasta «Voy a cantar en…».
4. **Contestar «¿Cómo cantó la gente?»** con otro celular mirando el mismo servicio: el tono, el historial y los avisos no se tienen que mover.
5. **Sin la migración:** no tiene que aparecer nada de esto.

## Migración

`supabase/migrations/20261226120000_song_melodies.sql` solo agrega dos tablas, `song_melodies` y `song_answers`. Necesita `musical_keys()`.

En un Postgres 16 descartable se aplicó después de `schema.sql` y las demás, y una segunda vez sin errores. Rechaza tonos que no existen, una nota grave más alta que la aguda y respuestas inválidas.
Contestar deja `rev` de `service_songs` como estaba. Borrar un servicio borra sus respuestas y conserva la melodía; borrar la canción borra las dos.
La de Modo Escucha no se pudo aplicar entera ahí, porque ese Postgres no tiene el Storage de Supabase.

Los permisos son `allow_all`, como los demás: quien use la app puede leer y cambiar las melodías y las respuestas.

## Diferencias con la propuesta

- **No se guarda en qué parte está el coro.** Se usa la nota más aguda de toda la melodía. Por eso, al guardar, pregunta si se cantó también la parte más aguda.
- **Los límites aprendidos no se guardan: se calculan** con las respuestas. Si se corrige una, el límite vuelve atrás solo.
- **«Normal» no mueve nada.** Queda anotado.
- **Si cambia el tono después de contestar,** la respuesta deja de mostrarse, pero la fila sigue contando para el tono en que se contestó, hasta que se conteste de nuevo.
- **Borrar un servicio borra lo que se aprendió de él.**

## Decisiones

- **Los límites de partida, La (A3) y Re agudo (D5), y los pesos de la regla son propuesta de Duet,** a partir de estudios y guías de otras iglesias. No salen de medir a esta congregación.
- **Contra una lista publicada de tonos para congregaciones,** la regla cayó dentro del rango en 12 de 16 canciones y a un semitono o menos en 14. Esa lista usa límites parecidos: coincidir no prueba que se cante más fuerte. La que más falla, «Here I Am to Worship», se va 3 semitonos.
- **Una canción que no entra en ningún tono** lo dice y muestra dónde cuesta menos.
- **Cualquiera del equipo puede contestar** y cargar la melodía; queda la última. El audio no se guarda ni sale del celular.
- **Una melodía cantada en mayor no recomienda tonos menores**, ni al revés.

## Cruces con la 012 (percusión)

- El número 012 quedó reservado para ella. Las dos tocan `src/components/sing/SingScreen.tsx`, `docs/architecture.md`, `docs/qa.md` y la tabla de `docs/duet/README.md`: la que llegue segunda va a tener que acomodar esas partes.
- Esta tarea no tocó el motor del piano, los volúmenes, «Sonido» ni `song_tempo`.

## Comandos

| Comando | Resultado |
| :- | :- |
| `npm ci` | bien, sin cambios en `package.json` ni en el lock |
| `npm test` | 804 de 804 |
| `npm run lint` | sin errores ni avisos |
| `npx tsc --noEmit` | sin errores |
| `npm run build` | bien, con valores de prueba y claves VAPID descartables, sin secretos |

## Lo que no se pudo probar

- Navegador, celulares, lector de pantalla, micrófono y Supabase real.
- Si la nota más grave y la más aguda que salen de una voz real son las de la melodía. Quien canta otra voz, o salta de octava, guarda otra cosa.
- Si los tonos aciertan con la congregación. Para eso está la pregunta después de cada servicio.

## Dudas

1. **¿Quién debería contestar «¿Cómo cantó la gente?»** Hoy, cualquiera, y queda la última respuesta. Si después opinan varios, habría que guardar una por persona.
2. **¿Conviene mostrar la tarjeta cuando no hay melodía?** Se dejó, porque es la forma de cargarla. Al principio va a salir en casi todas.

## Para el cierre

- **Le toca a Claude Code:** revisar la rama, probarla en navegador y celulares, aplicar la migración **con el OK de Misael**, recién después publicar, y actualizar la tabla de `docs/duet/README.md`.
- **Queda pendiente:** que Modo Escucha guarde la melodía de la grabación. La tabla ya lo acepta; está en `docs/pendientes.md`.
- Se actualizaron `docs/architecture.md`, `docs/operations.md`, `docs/qa.md`, `docs/pendientes.md` y la skill de QA. `DESIGN.md` no cambió: se usaron los componentes que ya había.
- El repo no tiene `progress.md`, `CLAUDE.md` ni `AGENTS.md` en la raíz. Si se crean, el cierre de esta tarea va ahí también.

## Revisión de Claude Code (2026-12-26)

Leído el código y probado en Chrome a 360 px con voces grabadas. Lecturas reales de Supabase; las dos tablas nuevas, simuladas en memoria. No se escribió nada en la base ni se aplicó la migración.

**Corregido en esta rama**

- Con el tono en duda («Puede ser…») se podía guardar la melodía para todos. En «Mírenlo» (Do, leída como Sol) recomendaba Mib en vez de Lab. Ahora pide anotar antes el tono real del teclado.

**Comprobado**

- Sin la migración, contra la base real: no aparece nada nuevo ni hay errores en servicio, editar canción, Registro vocal y Modo ensayo.
- Cargar la melodía a mano, el aviso si falla, «Usar…», letra al 130 % y pantalla baja como con el teclado abierto: sin desbordes.
- «Usar…» en Modo ensayo es una prueba: no escribe en el servicio ni avisa, y al salir pregunta. Si el recomendado es el tono con que se abre la canción, no pregunta, igual que en la 011.
- Quien dirige: corre el tono si a su voz le queda alto, y lo dice si no hay arreglo.
- «¿Cómo cantó la gente?» solo escribe en `song_answers`. Si falla, vuelve atrás y avisa. Con cinco respuestas en tres canciones o más corrió el límite, y al borrar una volvió.

**Para decidir**

- La pregunta sale solo en canciones con tono confirmado. Los servicios del 26 y del 27 de diciembre no tienen ninguno: ahí no aparecería.
- Si se canta solo una estrofa, la melodía queda corta y el tono recomendado puede salir demasiado alto. Hoy solo lo previene la pregunta por la parte más aguda.

**Falta:** celulares reales, dos celulares a la vez, la migración en la base real y comprobar los tonos con la congregación.
