# Informe 007 — La pantalla del servicio, al día

**Rama:** `duet/007-servicio-al-dia` desde `main` (`e317fa1`). Hecho por Claude Duet el 2026-12-23 en una computadora en la
nube, con Node 26.15.1. **Estado: PENDIENTE DE REVISIÓN POR CLAUDE CODE.** No se mergeó a `main` y no se tocó Vercel,
Supabase ni producción.

## Resultado corto

- Los cinco puntos de «Qué hacer» están programados. Sin migraciones ni dependencias nuevas.
- `npm ci`, `npm test` (456/456; 425 en `main`), `npm run lint`, `npx tsc --noEmit` y `npm run build` en verde.
- **No se vio en un navegador, ni a 360 px, ni en un teléfono, ni contra Supabase real.** La página se probó fuera del repo con
  un React mínimo y una base de mentira, que no dibujan nada (ver «Comandos»).
- «Tocar» no cambió: `liveSongs.ts`, `ConnectionBar.tsx`, `useLiveService.ts` y `public/` quedaron idénticos. `notifyTeam` y
  `notifyAssigned` tampoco se tocaron.
- Pedidos a Cifra Club y a La Cuerda: **0**.

## Commits de la rama

| Commit | Mensaje |
| :- | :- |
| `8879f15` | `feat: pantalla del servicio al día` |
| (este) | `docs: informe de la tarea 007 de Duet` |

## Cómo quedó

- `src/lib/serviceWatch.ts`: cuándo releer y cuándo avisar, sin React ni Supabase. Usa `READ_LIMIT` y `READ_EVERY` de
  `liveSongs.ts`.
- `src/components/service/ServiceNotice.tsx`: el aviso, con los textos de `ConnectionBar.tsx` y «Reintentar».
- `src/app/service/[id]/page.tsx`: lee, conecta el canal y le pasa los eventos al módulo.
- `tests/service-watch.test.mjs`: 31 pruebas, con todas las del criterio. Las del módulo se escribieron antes que el código y se
  vieron fallar; dos se sumaron después (muchos avisos juntos, y lo primero que se ve al volver). En
  `tests/service-screen.test.mjs` cambió una, que buscaba el código viejo de la carga.

## Para mirar primero

1. **Volver a la app en iPhone y Android** después de varios minutos bloqueado, cambiando el tono desde otro teléfono. Tiene que
   verse «Comprobando el tono…» y después el tono nuevo.
2. **El aviso a 360 px**, con «Reintentar» al lado. Por las medidas, el texto debería ocupar dos renglones. Al aparecer empuja
   la lista hacia abajo.
3. **Modo avión con un modal abierto y algo escrito**, y volver a tener red.
4. **La conexión con Supabase real**, sobre todo el cierre del canal (`CLOSED`) y el evento `system`.

## Decisiones

- **El aviso se va con la primera lectura buena, aunque el canal siga cortado.** Es lo que pide la tarea. Para que no quede
  viejo, mientras el canal no está conectado se relee cada 20 segundos: un cambio puede tardar unos 25 en verse, sin aviso.
- **Que no haya aviso no quiere decir que el tono esté confirmado.** Con el canal conectado no hay relectura periódica, a
  diferencia de «Tocar»: la tarea no la pide. Si la conexión se muere sin avisar, no se nota hasta que Supabase lo detecta,
  entre 25 y 50 segundos según su código.
- **Cada lectura vale entera o no vale.** Si falla el servicio, el equipo, las canciones o los perfiles, no se usa nada. Por
  eso, si en la primera carga fallan solo las canciones o el equipo, ahora sale el error y no una lista vacía.
- **Lo secundario no hace fallar la lectura:** si no se pudieron leer los otros servicios del día o qué canciones tienen
  acordes, quedan los que estaban. Pero entran en los mismos 5 segundos.
- **La primera conexión del canal relee sin mostrar nada.** Después de un corte, dice «Comprobando el tono…».
- **El evento `system` también relee**, sin mostrar nada. Supabase puede decir `SUBSCRIBED` antes de empezar a mandar cambios.
- **Los avisos de la base que llegan juntos se leen una vez** (100 ms). Copiar una lista manda uno por canción.
- **Con la app en segundo plano no se lee**, y se corta lo que estaba en curso.
- **Después de guardar desde este teléfono se relee**, y se descarta lo que se estaba leyendo de antes. Ahora también al agregar
  o editar una canción.
- **Al cambiar de servicio la pantalla se monta de cero** (`key`): datos, avisos y modales.
- Si alguien borra el servicio mientras está abierto, la relectura muestra que no existe y cierra los modales, como antes.

## Comandos

Con Node 26.15.1:

| Comando | Resultado |
| :- | :- |
| `npm ci` | 389 paquetes, 0 vulnerabilidades |
| `npm test` | 456/456 |
| `npm run lint` | Sin errores ni avisos |
| `npx tsc --noEmit` | Sin errores |
| `npm run build` | Compiló, 18 páginas. Valores de prueba y claves VAPID descartables, sin secretos |

Además, fuera del repo:

- **La página real, con un React mínimo y un Supabase de mentira.** No dibuja: mira qué devuelve la página. Los modales de
  equipo, agregar, editar y quitar a alguien siguieron en su lugar y con los mismos datos al recibir un cambio, volver a la app, fallar
  una lectura y reintentar. También anduvieron el corte, la reconexión, los 5 segundos, el cambio de servicio con una lectura en
  curso y la primera carga fallida. Ninguna lectura mandó un push, y con una lectura fallida no se guardó nada para tocar.
- **Romper el código a propósito**, de 17 formas: las pruebas cazaron 16. Para la otra se agregó una.

## Lo que no se pudo probar

- **Navegador:** 360 px, compu, teclado, foco y lector de pantalla. El texto escrito en un modal no se probó en marcha: se
  deduce de que el modal no se vuelve a montar y de que sus datos no cambian. Los de copiar y de quitar una canción se revisaron solo leyendo el código.
- **Supabase real:** los cortes, la reconexión y la demora de los avisos.
- **Teléfonos:** bloquear, desbloquear, modo avión y cambiar de red.

## Dudas

Las tres primeras ya pasaban antes y no se tocaron:

- **Lo que quita otro teléfono no se avisa.** Los borrados no pasan el filtro por servicio del canal, porque las tablas no tienen
  `replica identity full`. Ahora se corrige en la próxima relectura. Arreglarlo del todo pide una migración.
- **Guardar el equipo puede sacar a alguien.** `saveTeam` compara lo elegido con el equipo de ese momento: si otro sumó a una
  persona con la hoja abierta, al guardar se la quita. Con más relecturas puede pasar un poco más seguido.
- **Sin perfil cargado no se llega a esta pantalla:** `useActiveProfile` necesita la red.
- **¿El aviso debería quedar fijo?** Está arriba de la lista, como pide la tarea: con la lista desplazada no se ve.

## Para el cierre

- No hay migración ni paso previo al despliegue.
- `docs/architecture.md` está actualizado. `README.md`, `docs/operations.md` y `DESIGN.md` no describen nada que haya cambiado.
- Le toca a Claude Code: la tabla de `docs/duet/README.md`, que no se tocó, y las pruebas con navegador.
- El repo no tiene `progress.md`, `CLAUDE.md` ni `AGENTS.md`, así que no hubo nada que actualizar ahí.
