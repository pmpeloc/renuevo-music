# Informe 005 — Fuentes de acordes: La Cuerda y Cifra Club

**Rama:** `duet/005-fuentes-de-acordes` desde `main` (`c99918c`). Hecho por Claude Duet el 2026-12-23 en una computadora
en la nube, con Node 22. **Estado: PENDIENTE DE REVISIÓN POR CLAUDE CODE.** No se mergeó a `main`, no se aplicaron
migraciones, no se corrió la carga y no se tocó Vercel, Supabase ni producción.

## Resultado corto

- Tareas 7 y 8 del plan (Bloque C) programadas, un commit por tarea. Sin dependencias nuevas.
- **Los criterios de cierre no están cumplidos todavía: `npm ci`, `npm run lint`, `npx tsc --noEmit` y `npm run build` no
  se corrieron.** Faltaba el visto bueno para instalar Node 26 y las dependencias en esa computadora.
- Las pruebas se corrieron en Node 22 sin dependencias: 347 bien y 2 archivos que no arrancan porque les falta un paquete.
- **La lectura de La Cuerda está sin confirmar contra una página real.** La red de la nube no deja llegar al sitio.
- Pedidos a La Cuerda: **1 de 5**, a `robots.txt`, y no llegó: lo frenó el proxy de la nube. Pedidos a Cifra Club: **0**.

## Commits de la rama

| Commit | Mensaje |
| :- | :- |
| `bfd7954` | `feat: acordes de La Cuerda como respaldo` |
| `2f4b841` | `feat: enviar acordes desde Cifra Club y completar el catálogo` |
| (este) | `docs: informe de la tarea 005 de Duet` |

Todos llevan el trailer `Made-by: Claude Duet`.

## Para mirar primero

### 1. Correr los cuatro comandos con Node 26

Es lo primero que puede fallar. `next build` y el lint nunca vieron estas pantallas. Los `.tsx` se revisaron con
TypeScript y tipos de mentira de React y Next: sirve para la lógica, no reemplaza a `tsc` de verdad.

### 2. Leer una página real de La Cuerda antes de cualquier carga

`parseArtistIndex`, `parseVersions` y `parseVersion` (`src/lib/lacuerda.ts`) salen de la forma que describe el plan. Las
páginas de los tests son inventadas. Alcanza con tres pedidos: un artista, una canción y una versión. Si el formato es
otro, el resultado va a ser «no está» en todas, no un error. Mirar también su `robots.txt`, que no se pudo leer.

### 3. El botón en Cifra Club

Se probó en una página de mentira. Hay que ver, tocándolo una persona, que tome la canción entera, que el sitio no lo
bloquee y que el título de la página coincida como para guardar solo.

### 4. «Compartir» en Android

Hay que tener la app instalada, y Android puede tardar en tomar el manifest nuevo o pedir reinstalarla. Si el service
worker no está activo, ese `POST` sí iría al servidor, que no tiene quien lo atienda.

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

## Salida de los comandos

| Comando | Resultado |
| :- | :- |
| `npm ci` | **No se corrió** |
| `node --test` (Node 22, sin dependencias) | 349 pruebas, 347 bien. `brand-identity` no arranca sin `sharp` ni `push-route` sin `web-push` |
| `npm run lint` | **No se corrió** |
| `npx tsc --noEmit` | **No se corrió.** Los archivos nuevos de `src/lib` pasan `tsc --strict` por separado |
| `npm run build` | **No se corrió** |

Para correr las pruebas, `@supabase/supabase-js` se reemplazó por un módulo vacío que no está en el repo. Las que leen y
escriben usan un cliente simulado.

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
