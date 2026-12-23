# Informe 004 — Cargar acordes y vista para tocar

**Rama:** `duet/004-cargar-y-tocar` desde `main` (`8a72228`). Hecho por Claude Duet el 2026-12-23 en una computadora
en la nube, con Node 26.15.1. **Estado: REVISADA POR CLAUDE CODE el 2026-12-22.** No se mergeó a `main`, no se
aplicaron migraciones ni se tocó Vercel, Supabase ni producción.

## Resultado corto

- Tareas 4 a 6 del plan (Bloque B) hechas, un commit por tarea.
- `npm ci`, `npm test` (298/298; 248 al cierre de la 003), `npm run lint` y `npm run build` en verde. Sin dependencias nuevas.
- **Ninguna pantalla se vio en un navegador.** Lo que depende de medidas reales, sobre todo la vista Entera, está
  probado solo en sus cálculos (ver «Lo que no se pudo probar»).
- **`/acordes` y `/tocar` necesitan la migración de la 003.** Sin ella muestran «No se pudo cargar». Las pantallas que ya
  existían están hechas para seguir andando: consultan los acordes aparte y, si falla, no muestran el botón.
- Los nombres y tipos de «Produces» son los del plan.

## Commits de la rama

| Commit | Mensaje |
| :- | :- |
| `5a2454c` | `feat: cargar y editar acordes` |
| `6c5740a` | `feat: vista para tocar` |
| `4105355` | `feat: orden de secciones por servicio` |
| (este) | `docs: informe de la tarea 004 de Duet` |

Todos llevan el trailer `Made-by: Claude Duet`.

## Para mirar primero

### 1. La vista Entera, en un celular de verdad

`FullView` dibuja la canción invisible a 20 px, la mide y de ahí calcula letra, columnas y páginas para cualquier
tamaño (`fitText.ts`), con 2 % de margen por el redondeo. Los tests cubren el cálculo, no la medición. Hay que ver que no
corte el último renglón ni parta uno, al girar, al cambiar de notación y al agrandar la letra.

### 2. La tabla de canciones del servicio cambió de ancho

Con la acción nueva, entre 1024 y 1279 px la columna del título quedaba ilegible. `DirectorSongList` pasa a tabla recién
en `xl` (1280 px); antes usa las filas del celular. En `/canciones` se achicaron columnas por lo mismo. Es un cambio
visible en una pantalla que ya existía.

### 3. Salir de `/acordes` sin guardar

`useLeaveGuard` cubre enlaces, cerrar la pestaña y el botón «atrás», este último agregando una entrada al historial.
Insertar acordes desde los botones usa `execCommand('insertText')` para no perder el «deshacer» del teclado. Las dos
cosas dependen del navegador, en especial Safari en iPhone.

## Decisiones

**Cargar (`/acordes`)**

- Guardar a mano deja la canción como revisada. Restaurar una versión conserva el «revisado» que tenía esa versión.
- Acepta también `servicio` e `item`, para volver a tocar la misma canción de la misma lista.

**Tocar (`/tocar`)**

- La canción que se ve sale siempre de la dirección: anterior y siguiente la cambian con `history.replaceState`.
- El orden de la lista salió de `service/[id]` a `serviceOrder.ts` y lo usan las dos pantallas.
- Se muestran las secciones del recorrido, una vez cada una. Una que se sacó del recorrido no aparece.
- Si se borró del servicio la canción de la dirección, lo dice; no salta a otra.
- La sección marcada avanza sola al bajar o pasar de página. Es solo en ese teléfono: no se sincroniza.
- Achicar la letra en Entera se deshabilita cuando ya entra todo: usa la más grande que entra.
- Si no entra ni con 11 px, va en páginas con 16 px. El plan no da ese número.
- Desplazamiento automático: 4 px por segundo por punto de velocidad, 3 de entrada. Tampoco está en el plan; hay que
  probarlo tocando. Además de tocar la pantalla, lo frenan la rueda y el teclado.
- Con grados, el tono del encabezado y el capo se escriben en americano: el grado de un tono es siempre I.
- Si la lista y los acordes son de distinto modo (Am y C), muestra el original y avisa. El aviso es de la Tarea 9; se
  adelantó en su forma simple porque sin él los acordes no coinciden con la lista y no se sabe por qué.
- Si la canción del capo o el perfil ya no existen, ese capo pendiente se descarta para no frenar los demás.
- `useMediaQuery`, `usePlayList`, `PlaySection`, `playView`, `capo`, `serviceOrder`, `chartEdit`, `chartLinks`,
  `ChartAction`, `ChartTextarea`, `RouteList` y `useLeaveGuard` no están en la lista de archivos del plan.
- `globals.css` suma la variante `short` (acostado y hasta 540 px de alto), para el encabezado en un solo renglón.

**Orden por servicio**

- Se edita y recién se guarda con «Guardar orden», para que el equipo no vea los pasos intermedios.
- Un orden igual al habitual se guarda vacío: así sigue los cambios que se hagan en la canción.
- Las secciones se muestran en el orden nuevo, no solo los botones.
- Si dos lo cambian a la vez, queda el último. No hay aviso.

## Salida de los comandos (Node 26.15.1)

| Comando | Resultado |
| :- | :- |
| `npm ci` | Sin errores, 0 vulnerabilidades |
| `npm test` | 298 pruebas, 298 bien, 0 mal |
| `npm run lint` | Sin errores ni avisos |
| `npx tsc --noEmit` | Sin errores |
| `npm run build` | Compiló, 15 páginas; `/acordes` y `/tocar` son estáticas. Valores de prueba, sin secretos |

Las lecturas y escrituras de acordes y del capo se probaron con un cliente de Supabase simulado. `ListView`, `FullView`,
`PlayHeader`, `RouteBar` y la vista previa se dibujaron una vez en el servidor, sin errores; esa prueba no quedó en el repo.

## Lo que no se pudo probar

- **Navegador:** no se bajó Chromium, como pide la tarea. Falta ver 360 px, acostado y compu; tocar arriba y abajo;
  páginas; desplazamiento automático; pantalla prendida; foco y teclado; y si la app instalada gira.
- **Supabase real:** guardar, versiones, choque de dos ediciones, capo y orden por servicio contra las tablas nuevas.
- **`history.replaceState` con Next:** que `useSearchParams` lo siga es comportamiento documentado; no se vio andando.
- **Cifrados reales**, largos o con renglones muy anchos. Solo se usó la letra inventada de la maqueta.

## Dudas

- La app instalada toma `orientation: 'any'` cuando el teléfono actualiza el manifest; en algunos puede pedir reinstalar.
- `/tocar` no se entera de cambios de tono, orden ni acordes hasta volver a abrirla, y necesita red para abrir. Lo tomé
  como parte de las tareas siguientes (tiempo real y sin conexión).
- El plan pide `src/lib/*` nuevo sin Supabase. `chartStore.ts` usa el cliente de `src/lib/supabase.ts` por defecto y
  acepta otro para los tests; `capo.ts` lo recibe siempre. Si se prefiere, `chartStore` se puede mover fuera de `lib`.

## Para el cierre

- `docs/architecture.md` está actualizado. `README.md`, `docs/operations.md` y `DESIGN.md` no describen nada que haya
  cambiado.
- La tabla de `docs/duet/README.md` no se tocó: la actualiza Claude Code al revisar.
- El repo no tiene `progress.md`, `CLAUDE.md` ni `AGENTS.md`, así que no hubo nada que actualizar ahí.
- No se empezó la tarea 005.

## Revisión de Claude Code

Probada en Chromium contra una base en memoria con la migración aplicada: 360, 390, 820 y 1440 px, y acostado. La vista Entera
no corta nada, tampoco al girar, en latino, en grados ni con letra grande. También el capo, el orden por servicio, el pegado, salir sin
guardar, el conflicto entre dos personas y volver a una versión.

Se corrigió:

- Un recorrido largo ensanchaba la fila y dejaba «Cambiar el orden» fuera de la pantalla del celular.
- Los acordes más anchos que su palabra abrían huecos en la letra (`coverChords`). Acostado, la canción de prueba pasó de 5 páginas a 3.
- Al volver a una canción quedaba marcada la sección de antes, con la vista ya en el comienzo.
- Un renglón de acordes entre paréntesis ocupaba dos líneas.

Falta: Safari en iPhone, celulares reales, cifrados reales y Supabase real.
