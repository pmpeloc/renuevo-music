# Informe 012 — Cajón y shaker en «Modo ensayo», en prueba

**Rama:** `duet/012-percusion` desde `main` (`59ec808`). Hecho por Claude Duet el 2026-12-26 en una computadora en la nube, con Node 26.15.1.
**Estado: PENDIENTE DE REVISIÓN POR CLAUDE CODE.** No se mergeó a `main` y no se tocó Vercel, Supabase ni producción. **Sin migración.**

## Resultado corto

- Está programada toda la tarea: el motor, los golpes grabados, el sonido pulido, los botones en «Sonido», la barra con «Callar» y el ritmo para todos. Sin dependencias nuevas y sin tocar `public/sw.js`.
- `npm ci`, `npm test` (785/785), `npm run lint`, `npx tsc --noEmit` y `npm run build` en verde.
- **Nadie la escuchó ni la vio andando dentro de la app.** El sonido está aprobado en la maqueta, contra una guitarra; falta contra el piano.

## Commits de la rama

| Commit | Mensaje |
| :- | :- |
| `91aae71` | `docs: tarea 012, cajón y shaker en Modo ensayo, con su maqueta` |
| `cf02822` | `feat: qué toca la percusión en cada parte de la canción` |
| `cff4e80` | `feat: los golpes grabados del cajón y del shaker, con su ecualización y su reverb` |
| `e53f13c` | `feat: el cajón y el shaker acompañan al piano, y se los puede callar` |
| `5abe3cb` | `feat: elegir el cajón y el shaker en Modo ensayo, y callarlos mientras suena` |
| (este) | `docs: informe de la tarea 012 de Duet`, con dos pruebas más |

La tarea no estaba en `main`: entra con esta rama. Se ajustó a los nombres y a la pantalla que dejó la 011.

## Pruebas

| Comando | Resultado |
| :- | :- |
| `npm ci` | bien, sin cambios en `package.json` ni en el lock |
| `npm test` | 785 de 785 |
| `npm run lint` | sin errores ni avisos |
| `npx tsc --noEmit` | sin errores |
| `npm run build` | bien, con valores de prueba y claves VAPID descartables, sin secretos. Con `next start`, `/cantar` responde y `percusion.bin` llega idéntico |

También se recorrió la pantalla en un navegador simulado (jsdom, fuera del repo), con audio y base de mentira y sin errores en la consola: apagada no baja nada, prenderla con la canción sonando, «Callar» y «Que vuelva», elegir el ritmo, la falla al guardarlo, parar y empezar de nuevo, terminar sola, la falla de la descarga con «Probar de nuevo», los motivos cuando no puede tocar, y la barra del tono al probar otro.

Además se rompió el código a propósito en doce puntos: la cola de golpes, «Callar», cancelar lo ya programado, el 6/8, entrar por la mitad de un compás, alinear desde el final, la falla de la descarga, el recorte del silencio, volver al ritmo anterior si no se guardó, «Corregir tiempos» sin percusión, la barra del tono y el ritmo que se conserva. Tres no los agarraba ninguna prueba; se agregaron las que faltaban.

## Para mirar primero

1. **El volumen contra el piano.** Los números son los de la maqueta, contra una guitarra. En el panel arranca en 6.
2. **Cuánto procesador gasta en un celular, con reverb y sin ella.** La reverb se arma en vivo. Si pasa lo del pad, hay que grabarla.
3. **La barra de percusión en 360 × 640**, sola y junto con la del tono cuando hay un tono para confirmar.
4. **«¿A Quién Iré?», «Hay Libertad» y una rápida**, enteras.

## Decisiones

- **«Callar» se mantiene al saltar a otra línea** y se olvida al parar o al terminar.
- **En «Corregir tiempos» no suena la percusión:** ahí se corrigen los acordes y hace falta oír el piano y el metrónomo.
- **El ritmo cambia en el compás siguiente** y no se puede elegir otro mientras se guarda. Se escucha enseguida; si no se guardó, vuelve el anterior y lo dice.
- **Callar o elegir un ritmo mientras se prepara la canción** también vale.
- **Si la descarga falló, la barra no aparece.** Lo dice el panel, con «Probar de nuevo».
- **Prenderla con la canción parada** ya la baja, para que esté lista al empezar.
- **`frases.json` y `golpes.json` se importan con `with { type: 'json' }`,** que Node pide para los tests. La build de Next lo acepta.
- **Con el cajón y el shaker apagados,** un test cuida que no haya ningún pedido de red ni un nodo de audio de más.
- **`Choice` ahora acepta `disabled`.** Lo que ya lo usaba queda igual.

## Límites conocidos

- Si alguien tiene la canción abierta desde antes de que otra persona cambie el ritmo, y guarda «Corregir tiempos», vuelve a poner el ritmo viejo. Ya pasa lo mismo con `feel` y los demás datos.
- `saveRhythm` lee y después guarda: si dos personas guardan en el mismo segundo, queda lo último.
- Si se entra a la canción después de que empezó su último acorde, se repite el golpe que lo abre. Es muy raro y no se corrigió.

## Lo que no se pudo probar

- Navegador, celulares, consola del templo, lector de pantalla y Supabase real.
- Sin internet, con el navegador de verdad. `public/sw.js` guarda todo `/piano/`, y los tests cubren que ya bajada no se pide de nuevo.
- Nadie escuchó todavía las rápidas contadas a la mitad, el pre-coro ni los compases cortados.

## Cruces con la 013

La 013 (`duet/013-recomendar-tono`) sale del mismo `main`. La que se mergee segunda junta las dos:

- **`src/components/sing/SingScreen.tsx`:** la 013 agrega la recomendación arriba de la letra y dos datos en `FoundKey`; esta, la barra de abajo y el panel «Sonido». Git las junta sin conflicto. Juntas, con la 013 en `1306075`, pasan las 835 pruebas y `tsc`; la 014 va a cambiar esa rama, así que conviene repetirlo.
- **`docs/duet/README.md`:** las dos agregan su fila al final de la tabla. Es el único conflicto: van todas, en orden.
- **`docs/architecture.md`, `docs/qa.md` y `docs/pendientes.md`:** cambian partes distintas.

## Para el cierre

- **Le toca a Claude Code:** revisar la rama, medir el volumen y el procesador, probar en el navegador y, **con el OK de Misael**, publicar.
- **Le toca a Misael:** escucharla en un Android y en un iPhone con auriculares, y en el templo empezar con la reverb en «Sin».
- Se actualizaron `docs/architecture.md`, `docs/qa.md`, `docs/pendientes.md`, `docs/duet/README.md` y `public/piano/LICENCIA.md`.
- El repo no tiene `progress.md`, `CLAUDE.md` ni `AGENTS.md` en la raíz. Si se crean, el cierre de esta tarea va ahí también.
