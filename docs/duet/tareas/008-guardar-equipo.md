# Tarea 008 — Guardar el equipo sin pisar lo que hizo otro

**Repo:** `pmpeloc/renuevo-music`. Rama `duet/008-guardar-equipo`, desde el último `main`.
**Tamaño:** chica.

## Por qué

Ana abre «Editar equipo». Mientras la tiene abierta, Beto suma a Caro. Ana toca «Guardar equipo» sin haber tocado a Caro, y Caro queda afuera: `saveTeam` compara el borrador con el equipo de ese momento, no con el que Ana vio al abrir. Al revés también pasa: si Beto quitó a alguien, el guardado de Ana lo vuelve a sumar. Además, se mandan avisos push por cambios que nadie pidió.

## Qué hacer

1. **Guardar solo lo que esa persona cambió:** la diferencia entre el equipo al abrir la hoja y el borrador, aplicada sobre el equipo actual. A quien no se tocó, no se lo quita ni se lo suma.
2. **Leer el equipo de la base justo antes de guardar**, no usar el estado de la pantalla: puede estar atrasado. Si esa lectura falla o tarda más de 5 s (`READ_LIMIT`), no se guarda nada y sale el error de hoy.
3. **Lo que ya está hecho no es un error:** si otro ya sumó o ya quitó a la misma persona, se sigue sin repetirlo y sin avisar. La base tiene `unique (service_id, profile_id, role)`: el choque de dos altas a la vez tampoco es un error.
4. **Avisos push:** solo por las altas y bajas que hizo este guardado.
5. **Reintentar después de una falla a medias** (se quitó pero no se pudo sumar) completa lo que faltó, sin deshacer nada.
6. **Una regla que se mantiene:** nadie se suma como director de alabanzas y de adoraciones a la vez por este camino. Si el cambio de otro lo provoca, no se suma y se explica en la hoja con un texto corto.

El cálculo va en `src/lib/teamChanges.ts`, sin React ni Supabase; la pantalla solo lo usa. La hoja se ve igual que hoy.

## Cuidado

- Los textos y destinatarios de `notifyAssigned` y `notifyRemoved` no cambian.
- `serviceWatch.ts` y «Tocar» no se tocan. Después de guardar se sigue llamando a `saved()`.
- Sin migraciones, dependencias nuevas ni secretos reales. Para la build, valores de prueba como en la tarea 001.
- No hagas pedidos a Cifra Club ni a La Cuerda. No bajes Chromium: las pruebas con navegador las hace Claude Code.

## Criterios

- Tests, escritos primero: otro suma con la hoja abierta y queda; otro quita y no vuelve; los dos suman a la misma persona; los dos quitan a la misma; falla la lectura previa y no se escribe nada; falla a medias y reintento; director en los dos roles por un cambio ajeno.
- `npm ci`, `npm test`, `npm run lint` y `npm run build` en verde con Node 26, con su resumen en el informe.

## Informe

`docs/duet/informes/008-guardar-equipo.md`, con «PENDIENTE DE REVISIÓN POR CLAUDE CODE», los commits, las decisiones que tomaste y lo que no pudiste probar.
