# Informe 005 — Fuentes de acordes: La Cuerda y Cifra Club

**Rama:** `duet/005-fuentes-de-acordes` desde `main` (`c99918c`). Hecho por Claude Duet el 2026-12-23 en una computadora
en la nube, con Node 26.15.1. **Estado: PENDIENTE DE REVISIÓN POR CLAUDE CODE.** No se mergeó a `main`, no se aplicaron
migraciones, no se corrió la carga y no se tocó Vercel, Supabase ni producción.

## Resultado corto

- Tareas 7 y 8 del plan (Bloque C) programadas, un commit por tarea. Sin dependencias nuevas.
- `npm ci`, `npm test` (365/365; 298 en la 004), `npm run lint`, `npx tsc --noEmit` y `npm run build` en verde.
- **Ninguna pantalla se vio en un navegador.**
- **La lectura de La Cuerda está sin confirmar contra una página real.** La red de la nube no deja llegar al sitio.
- Pedidos a La Cuerda: **1 de 5**, a `robots.txt`, y no llegó: lo frenó el proxy de la nube. Pedidos a Cifra Club: **0**.

## Commits de la rama

| Commit | Mensaje |
| :- | :- |
| `bfd7954` | `feat: acordes de La Cuerda como respaldo` |
| `2f4b841` | `feat: enviar acordes desde Cifra Club y completar el catálogo` |
| `74f47b4` | `docs: informe de la tarea 005 de Duet` |
| (este) | `docs: resultados con Node 26 en el informe de la 005` |

Todos llevan el trailer `Made-by: Claude Duet`.

## Para mirar primero

### 1. Leer una página real de La Cuerda antes de cualquier carga

`parseArtistIndex`, `parseVersions` y `parseVersion` (`src/lib/lacuerda.ts`) salen de la forma que describe el plan. Las
páginas de los tests son inventadas. Alcanza con tres pedidos: un artista, una canción y una versión. Si el formato es
otro, el resultado va a ser «no está» en todas, no un error. Mirar también su `robots.txt`, que no se pudo leer.

### 2. El botón en Cifra Club

Se probó en una página de mentira. Hay que ver, tocándolo una persona, que tome la canción entera, que el sitio no lo
bloquee y que el título de la página coincida como para guardar solo.

### 3. «Compartir» en Android

Hay que tener la app instalada, y Android puede tardar en tomar el manifest nuevo o pedir reinstalarla. Si el service
worker no está activo, ese `POST` llega al servidor: responde la página con 200, el texto se pierde y se ve «No hay nada
para recibir».

## Decisiones

**La Cuerda**

- Los 5 segundos se cuentan desde que termina el pedido anterior. Ante un 403 o un 429 no se pide más por una hora.
- **La espera es por instancia del servidor.** Si Vercel levanta dos, cada una lleva su cuenta. Asegurarlo del todo pide
  guardarlo en la base, y esta tarea no lleva migraciones.
- Una redirección no se sigue: cuenta como «no está».
- La ruta corta a los 25 segundos y muestra las versiones que llegó a leer. Guarda en caché el índice 7 días y las páginas 1.
- Un título parecido se acepta solo si uno está entero adentro del otro y hay un único candidato. En `/acordes` se avisa;
  en la carga queda como «dudosa» y no se guarda.
- La carga marca «revisar», sin guardar, lo que tenga un renglón de acordes que no se reconoce entero.

**Enviar y recibir**

- El botón manda el texto y nada más que la dirección, el título y los renglones de tono y capo.
- `/recibir` borra el texto de la dirección apenas lo lee. Lo deja en `sessionStorage` hasta guardar o descartar, porque la
  app se recarga sola al actualizarse y se perdería.
- Un origen que no es Cifra Club se guarda como `manual`, también si es La Cuerda: el tipo de «Produces» no admite otro.
- Sin título, o si no coincide, pregunta. Reemplazar deja los anteriores en «Versiones anteriores».
- En iPhone no hay «Compartir» hacia una app web. La pantalla indica copiar y pegar, y suma «Copiar el código» para quien
  quiera armar el favorito a mano. Ese botón no estaba en el plan.

**Completar y revisar**

- **Lo de Cifra Club cuenta en el avance aunque diga «Sin revisar».** El plan define «falta» como «sin cifrado de Cifra
  Club ni revisado», y a la vez pide mostrar los tres estados. Así, «34 de 211» no es la cantidad de «Lista».
- «Está bien» guarda lo mismo con `reviewed` en verdadero, solo si nadie guardó otra cosa. Suma una versión al historial.
- En `/tocar` el aviso ocupa un renglón de 44 px mientras la canción esté sin revisar. Acostado, le saca lugar a la letra.
- El buscador de Canciones salió a `SongSearch` para usarlo en las tres pantallas. El de Canciones se ve igual.
- `completion.ts`, `SongSearch` y `LaCuerdaPicker` no están en la lista de archivos del plan.

## Salida de los comandos (Node 26.15.1)

| Comando | Resultado |
| :- | :- |
| `npm ci` | Sin errores, 0 vulnerabilidades |
| `npm test` | 365 pruebas, 365 bien, 0 mal |
| `npm run lint` | Sin errores ni avisos |
| `npx tsc --noEmit` | Sin errores |
| `npm run build` | Compiló, 18 páginas; `/completar` y `/recibir` son estáticas. Valores de prueba, sin secretos |

Con esa build en `next start`, `/completar`, `/recibir`, `/canciones`, `/acordes` y `/sw.js` responden 200, el manifest trae
`share_target` y `/api/lacuerda` sin título responde 400. No se la llamó con una canción, para no gastar pedidos. Las
lecturas y escrituras de la base se probaron con un cliente de Supabase simulado.

## Lo que no se pudo probar

- **Navegador:** ninguna pantalla se vio. Falta 360 px, acostado y compu; teclado y foco; y arrastrar el botón a favoritos.
- **Supabase real:** guardar desde `/recibir`, «Está bien» y la lista de `/completar`.
- **La carga:** `importar-lacuerda.mjs` se probó solo con datos de mentira. No se corrió, ni siquiera sin `--guardar`.
- **Cifrados reales** de las dos páginas.

## Dudas

- ¿El avance debería contar solo lo revisado? Cambia una línea de `completionList`.
- Si dos personas buscan a la vez en La Cuerda, la segunda espera su turno y puede llegar al límite de 25 segundos.

## Para el cierre

- `docs/architecture.md` y `docs/operations.md` están actualizados. `README.md` y `DESIGN.md` no describen nada que haya
  cambiado.
- La tabla de `docs/duet/README.md` no se tocó: la actualiza Claude Code al revisar.
- El repo no tiene `progress.md`, `CLAUDE.md` ni `AGENTS.md`, así que no hubo nada que actualizar ahí.
- No se empezó la tarea 006.

## Revisión de Claude Code (2026-12-23)

**Aprobada con arreglos y publicada con el OK de Misael.** No lleva migraciones.

- **La Cuerda real:** el lector funciona con páginas verdaderas (dos artistas, dos canciones, dos formatos distintos) y
  también desde la pantalla de acordes. Un artista con el nombre mal escrito en el catálogo da «no está», como corresponde.
- **Arreglos en `chartImport.ts`:** descarta tablaturas que empiezan con `|`, y lee como sección los títulos entre guiones
  (`-----INTRO-----`, `== CORO ==`, `-- CORO PARA TERMINAR --`). Con tests.
- **Arreglo en `LaCuerdaPicker.tsx`:** el texto de espera dice que puede tardar hasta medio minuto.
- **Navegador, con base de prueba:** «Completar acordes» en 360 px y en compu, el botón «Enviar a Music» en una página de
  mentira, recibir, elegir la canción, reemplazar, «Compartir» con el service worker, «Sin revisar» y «Está bien».
- 367/367 pruebas, tipos, lint y build en verde.

Sin probar: el botón en Cifra Club de verdad (lo tiene que tocar una persona), «Compartir» en un Android real y la carga
completa de La Cuerda, que primero se corre sin guardar. Queda un caso menor: una letra suelta arriba de una tablatura, que
nombra la cuerda, se lee como acorde y puede cambiar el tono propuesto.

**Cifra Club de verdad (2026-12-23):** cinco canciones desde el Chrome de Misael, corriendo en la página el código del botón.
Las cinco llegaron enteras, con su tono y sin avisos; cuatro se guardaron solas y una pidió confirmar el título. El toque en la
barra de favoritos no se probó. A pedido de Misael, el botón pasó a llamarse «Enviar a Renuevo Music».
