# Informe 008 — Guardar el equipo sin pisar lo que hizo otro

**Rama:** `duet/008-guardar-equipo` desde `main` (`c55e5f4`). Hecho por Claude Duet el 2026-12-23 en una computadora en la
nube, con Node 26.15.1. **Estado: PENDIENTE DE REVISIÓN POR CLAUDE CODE.** No se mergeó a `main` y no se tocó Vercel,
Supabase ni producción.

## Resultado corto

- Los seis puntos de «Qué hacer» están programados. Sin migraciones ni dependencias nuevas.
- `npm ci`, `npm test` (484/484; 457 en `main`), `npm run lint`, `npx tsc --noEmit` y `npm run build` en verde.
- **No se vio en un navegador ni en un teléfono, y no se probó contra Supabase real.**
- `serviceWatch.ts`, «Tocar», `notifyAssigned` y `notifyRemoved` quedaron idénticos.
- Pedidos a Cifra Club y a La Cuerda: **0**. No se bajó Chromium.

## Commits de la rama

| Commit | Mensaje |
| :- | :- |
| `1b16536` | `fix: guardar el equipo sin pisar lo que hizo otro` |
| (este) | `docs: informe de la tarea 008 de Duet` |

## Cómo quedó

- `src/lib/teamChanges.ts`: el cálculo (`computeTeamChanges`), el orden del guardado (`saveTeamChanges`: leer, quitar, sumar) y
  el texto de la hoja (`blockedText`). Sin React ni Supabase: la base se le pasa como tres funciones.
- `src/app/service/[id]/page.tsx`: esas tres funciones (`teamStore`), `saved()` y los avisos push.
- `src/components/service/EditTeamSheet.tsx`: recuerda entre intentos qué entró, y muestra el error o el texto nuevo.
- `tests/team-changes.test.mjs`: 31 pruebas (había 6), con todas las del criterio. Se escribieron antes que el código y se
  vieron fallar. En `tests/service-screen.test.mjs`, tres en lugar de la que buscaba el código viejo.

## Para mirar primero

1. **`teamStore` contra Supabase real**, sobre todo el alta: `upsert` con `ignoreDuplicates` y `select`. Tiene que devolver solo las
   filas nuevas, porque de ahí salen los push. Con dos pestañas que suman a la misma persona, tiene que salir un solo aviso.
2. **El texto nuevo en la hoja a 360 px:** «No sumamos a Caro a alabanzas porque ya dirige adoraciones. Lo demás quedó
   guardado.» Usa el lugar y el estilo del error de hoy.
3. **Una falla a medias:** cortar la red entre la baja y el alta, y tocar «Guardar equipo» otra vez.

## Decisiones

- **La hoja actualiza su punto de partida después de cada intento.** Con el equipo de la apertura solo, había dos errores: volver
  a marcar a quien ya se había quitado no hacía nada, y reintentar podía deshacer lo que otro cambió en el medio.
- **Lo que se mandó y quedó sin respuesta se mira en el intento siguiente.** Pudo haber entrado: si ahora se desmarca a esa
  persona, se la quita.
- **Si queda a medias, se avisa enseguida lo que sí se hizo.** Antes esa baja no se avisaba nunca. El reintento no la repite.
- **Si un cambio entró pero la respuesta se perdió, no se avisa:** en el reintento no se distingue de uno hecho por otro.
- **Los push salen de las filas que devuelve la base**, no de lo que se pidió. Si otro gana por un instante, no se avisa.
- **Con alguien en los dos roles de director, lo demás se guarda y la hoja queda abierta** con el texto. La persona sigue marcada:
  se la desmarca o se cierra con «Cancelar».
- La regla también vale si los dos roles se marcan en el mismo guardado. A quien ya tenía los dos de antes no se lo toca.
- **Si no se cambió nada, se lee pero no se escribe**, y la hoja se cierra. Si esa lectura falla, sale el error.
- El texto usa el nombre completo, como los botones de la hoja, y no marca género.

## Comandos

Con Node 26.15.1:

| Comando | Resultado |
| :- | :- |
| `npm ci` | 0 vulnerabilidades |
| `npm test` | 484/484 |
| `npm run lint` | Sin errores ni avisos |
| `npx tsc --noEmit` | Sin errores |
| `npm run build` | Compiló, 18 páginas. Valores de prueba y claves VAPID descartables, sin secretos |

Además, fuera del repo:

- **Romper `teamChanges.ts` a propósito**, de 19 formas: las pruebas cazaron las 19.
- **`teamStore` con el cliente real de Supabase y una red de mentira:** los pedidos salen como se espera, y falla ante un error de
  la base o de red.
- **El SQL en un Postgres 16 local**, con una tabla mínima y la misma restricción `unique`: el alta repetida se saltea y vuelven
  solo las filas nuevas.

## Lo que no se pudo probar

- **Navegador y teléfonos:** la hoja en marcha, el texto a 360 px y el lector de pantalla. La hoja y la página se revisaron leyendo
  el código y con pruebas que buscan texto en él.
- **Supabase real:** los permisos, la respuesta del `upsert` y dos personas guardando a la vez.

## Dudas

- **La regla de los dos roles no es infalible.** Si dos personas suman a Caro, una a cada rol, en el mismo instante, las dos
  lecturas la ven libre y entran las dos. Cerrarlo del todo pide una regla en la base, o sea una migración.
- **Las escrituras no tienen tope de tiempo**, igual que hoy: si la red se cuelga ahí, la hoja queda en «guardando». La tarea pide
  el tope solo para la lectura.
- **Quitar a alguien desde el panel del equipo** (`confirmRemoveMember`) sigue como estaba: si otro ya lo había quitado, avisa
  igual. No se tocó porque la tarea habla de la hoja.

## Para el cierre

- No hay migración ni paso previo al despliegue.
- `docs/architecture.md` está actualizado («Guardar el equipo»). `README.md`, `docs/operations.md`, `docs/qa.md` y `DESIGN.md` no
  describen nada que haya cambiado.
- Le toca a Claude Code: la tabla de `docs/duet/README.md`, que no se tocó, y las pruebas con navegador.
- El repo no tiene `progress.md`, `CLAUDE.md` ni `AGENTS.md`, así que no hubo nada que actualizar ahí.
