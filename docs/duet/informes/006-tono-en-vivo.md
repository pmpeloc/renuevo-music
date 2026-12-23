# Informe 006 — Tono sincronizado y uso sin internet

**Rama:** `duet/006-tono-en-vivo` desde `main` (`fe458c2`). Hecho por Claude Duet el 2026-12-23 en una computadora en la
nube, con Node 26.15.1. **Estado: PENDIENTE DE REVISIÓN POR CLAUDE CODE.** No se mergeó a `main`, no se aplicaron
migraciones y no se tocó Vercel, Supabase ni producción.

## Resultado corto

- Tareas 9 y 10 del plan (Bloque D) programadas, un commit por tarea. Sin dependencias ni migraciones nuevas.
- `npm ci`, `npm test` (419/419; 367 en `main`), `npm run lint`, `npx tsc --noEmit` y `npm run build` en verde.
- **Ninguna pantalla se vio en un navegador y nada se probó contra Supabase real ni en un teléfono.** Sí se corrió la
  build de producción en jsdom, con una base y unos avisos de mentira.
- La parte de avisos push de `public/sw.js` quedó idéntica, desde su título hasta el final (comparada con `diff`).
- Pedidos a Cifra Club y a La Cuerda: **0**.

## Commits de la rama

| Commit | Mensaje |
| :- | :- |
| `074991d` | `feat: tono sincronizado para todo el equipo` |
| `5de1390` | `feat: acordes sin internet` |
| (este) | `docs: informe de la tarea 006 de Duet` |

Todos llevan el trailer `Made-by: Claude Duet`.

## Cómo se evita mostrar como confirmado un tono viejo

La regla está en `src/lib/liveSongs.ts`, sin React ni Supabase. El tono pasa a confirmado solo si se cumple todo esto:

1. La base ya está mandando los avisos. «Suscripto» no alcanza: Supabase puede decirlo antes de tiempo.
2. **Después** de eso, y de la última conexión, vuelta a la app o recuperación de la red, empezó una lectura completa.
3. Esa lectura terminó bien en menos de 5 segundos, y un latido fue y volvió por la conexión de los avisos. Al volver a la
   app esa conexión puede estar muerta mientras las lecturas andan.

Mientras no se cumpla, la barra lo dice, el tono pierde el color y no se puede cambiar. De cada canción vale la revisión
más alta, llegue en el orden que llegue. Lo guardado en el teléfono nunca confirma, y Supabase no pasa por el service worker.

**El límite que queda:** si se pierde un aviso con todo lo demás andando, el tono viejo figura como confirmado hasta la
próxima lectura, 25 segundos a lo sumo. Es el tope que pone el plan. Bajarlo es cambiar `READ_EVERY`, con más pedidos.

## Para mirar primero

1. **El evento `system` de Supabase real.** Es el que dice que los avisos ya andan. Si no llega, a los 5 segundos se da por
   hecho y se relee. Con la conexión abierta, tiene que confirmar en uno o dos segundos; si tarda más de 5, no está llegando.
2. **Volver a la app en iPhone y Android**, después de varios minutos bloqueado y cambiando el tono desde otro teléfono. Tiene
   que verse «Comprobando el tono…» y después el nuevo.
3. **Modo avión en `/tocar`:** recargar, pasar de canción y volver. Hay que haber abierto antes el servicio con la versión nueva.
4. **La pantalla de servicio no tiene este cuidado.** Muestra el tono como antes, sin decir si está confirmado, y después de
   estar en segundo plano puede quedar viejo. No estaba en la tarea y no se tocó (ver «Dudas»).

## Decisiones

**Tono en vivo**

- `useLiveService` devuelve lo de «Produces» y además `loaded`, `changes`, `dismissChanges`, `apply` y `retry`, y acepta un
  segundo parámetro opcional para los cambios de acordes. Los nombres y tipos del plan no cambiaron.
- `changeKey` y `undo` devuelven `false` si la base no cambió nada, y fallan si no hubo respuesta. En ese caso el tono deja de
  estar confirmado hasta releer, porque el cambio pudo haber llegado.
- Si «Deshacer» llega tarde, el aviso dice «Ya lo cambiaron de nuevo: ahora en C · lo cambió Caro».
- «Deshacer» compara la revisión de la fila entera: si en el medio alguien cambió solo el recorrido o la nota y todavía no
  llegó el aviso, también dice «Ya lo cambiaron de nuevo».
- El aviso va debajo de los acordes, en su lugar: no tapa la letra, pero mientras está le saca alto a la vista. En Entera la
  letra puede achicarse esos 10 segundos.
- Se muestra un aviso por vez, primero el de la canción que se está tocando. De las otras, se ve el último y con el título.
- Cambiar el tono queda deshabilitado también en «Comprobando el tono…», no solo sin conexión.
- `AddSongModal`, al editar, manda el tono y el comienzo solo si se tocaron. Antes, guardar una nota podía pisar un tono que
  otro acababa de cambiar.
- Con avisos y lecturas hay una consulta de la lista cada 20 segundos por teléfono con `/tocar` a la vista.

**Sin internet**

- Lo guardado se ve enseguida también con red, con «Comprobando el tono…», hasta que llega lo nuevo.
- El service worker usa la copia de `/tocar` también si el servidor falla (5xx) o no responde en 4 segundos.
- Los archivos de `/_next/static/` que vienen marcados `immutable` salen de la caché sin preguntar a la red. Sin eso, con una
  red colgada la página abría pero su código no. En desarrollo no vienen marcados, así que ahí no cambia nada.
- Los `_rsc` de `/tocar` no se guardan: si fallan, Next abre la página entera, que es la copia.
- La copia pesa cerca de 1 MB. Solo se reemplaza cuando se bajaron todos sus archivos.
- `src/lib/keepService.ts` no está en la lista del plan: baja lo que falta y usa `serviceCache.ts`, que queda sin Supabase.

## Salida de los comandos (Node 26.15.1)

| Comando | Resultado |
| :- | :- |
| `npm ci` | Sin errores, 0 vulnerabilidades |
| `npm test` | 419 pruebas, 419 bien, 0 mal |
| `npm run lint` | Sin errores ni avisos |
| `npx tsc --noEmit` | Sin errores |
| `npm run build` | Compiló, 18 páginas; `/tocar` sigue estática. Valores de prueba y claves VAPID descartables, sin secretos |

El primer commit solo también pasa: 397/397 y sin errores de tipos.

Además, fuera del repo y con esa build en `next start`:

- **La página entera en jsdom**, con Supabase de mentira: confirmar, recibir un cambio, deshacer, deshacer tarde, cambiar para
  todos, volver de segundo plano sin red, recuperarla, abrir sin red desde lo guardado y abrir desde el catálogo sin
  suscribirse. Todo bien.
- **Avisos muertos sin que nadie avise:** al volver trajo el tono nuevo sin confirmarlo, a los 5 segundos dijo que no había
  conexión y se recuperó solo. Con un aviso perdido, el tono viejo figuró confirmado 15 segundos.
- **`sw.js` contra ese servidor:** guardó `/tocar` y sus archivos, y sin red respondió con todos.

## Lo que no se pudo probar

- **Navegador:** 360 px, acostado y compu; teclado, foco y lector de pantalla; el área de toque de «Suena en G».
- **Supabase real:** el evento `system`, el latido, los avisos de borrado y la función `change_service_song_key` desde la app.
- **Teléfonos:** instalar el service worker, abrir sin internet, bloquear y desbloquear. La vista previa del selector de apps
  del sistema puede mostrar un instante la imagen anterior.
- **Una versión nueva mientras alguien toca:** la recarga al salir se revisó leyendo el código, no en marcha.
- **Varios dispositivos a la vez** y la demora real de los avisos.

## Dudas

- ¿La pantalla de servicio debería releer al volver a la app y avisar sin conexión? Sería chico, y cerraría el mismo riesgo ahí.
- **Sin internet, desde el inicio no se llega a `/tocar`.** `useActiveProfile` necesita la red. Sirve si ya estaba abierta o si
  se entra por su dirección. En iPhone, si el sistema cierra la app, vuelve a abrir en el inicio.
- Los archivos de versiones viejas se quedan en `renuevo-v4` hasta que cambie el nombre de la caché, como ya pasaba.

## Para el cierre

- **No hay migración ni paso previo al despliegue.** Usa lo que ya está aplicado desde la 004. Al publicarse, la app se recarga
  una vez en cada teléfono, y conviene que cada uno abra el servicio con internet antes de la reunión.
- `docs/architecture.md` está actualizado. `README.md`, `docs/operations.md` y `DESIGN.md` no describen nada que haya cambiado.
- Le toca a Claude Code: la tabla de `docs/duet/README.md`, que no se tocó, y las pruebas con tres dispositivos de la Tarea 11.
- El repo no tiene `progress.md`, `CLAUDE.md` ni `AGENTS.md`, así que no hubo nada que actualizar ahí.
