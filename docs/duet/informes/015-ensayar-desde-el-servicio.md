# Informe 015: ensayar una canción desde la lista del servicio

**Revisado por Claude Code y publicado el 2026-12-27, con el OK de Misael.** Rama `duet/015-ensayar-desde-el-servicio`, desde `main` en `0e3fbee`. No lleva migración.

No hay archivo de tarea. El pedido de Misael (2026-12-27): un ícono más en cada canción del servicio que la abra en Modo ensayo, y que al volver atrás regrese a la lista de ese servicio.

## Resultado corto

Cada canción del servicio tiene el ícono de Modo ensayo (el piano del menú), en la tabla de la compu y en la lista del celular. Abre la canción en el tono de ese servicio. La flecha de arriba dice «Volver al servicio» y lleva a esa lista; el atrás del celular también.

## Commits

| Commit | Qué trae |
|---|---|
| `88a3631` | `feat: ensayar una canción desde la lista del servicio y volver a esa lista` |
| el siguiente | Documentación y este informe |

## Qué hace en cada caso

| Situación | Qué pasa |
|---|---|
| La canción tiene tono en el servicio | Abre en ese, aunque quien mira hubiera dejado puesto otro la última vez |
| No tiene tono | El último que usó esa persona o el original, como desde el menú |
| Quien mira la dirige y el servicio no pasó | «Voy a cantar en…» confirma en **ese** servicio, no en el próximo |
| El servicio ya pasó | Abre en su tono y no ofrece confirmar: no se avisa a nadie |
| La sacaron del servicio mientras tanto | Abre como desde el menú, sin confirmar nada |
| Sin acordes | El ícono está igual, en gris. La pantalla lo explica y ofrece cargarlos, sacar el tono cantando o volver al servicio |
| «Cargar los acordes» o «Editar acordes» desde ahí | El editor vuelve al servicio |

## Decisiones

- **La dirección lleva el servicio y la canción del servicio, no el tono** (`/cantar?cancion=…&servicio=…&item=…`). Con solo `tono=`, Modo ensayo habría buscado el próximo servicio en que está la canción, y con la misma canción en dos servicios se podía confirmar el tono en el otro y avisarle a ese equipo. Además, así el tono se lee de la base al abrir y no queda uno viejo en el enlace.
- **En el celular el título pasa a dos renglones** y se achicaron los espacios: con un botón más, a 360 px quedan unos 100 px para el título. Desde 640 px los espacios son los de antes.
- **En la tabla,** la columna Acciones pasa de 160 a 184 px, para los cuatro botones.

## Los tests

| | Resultado |
|---|---|
| `npm test` | 853 de 853 |
| `npx tsc --noEmit`, `npm run lint`, `npm run build` | Bien, con Node 26.15.1 (el build, con valores de prueba) |

Nuevos: `tests/sing-from-service.test.mjs` (6) y uno en `tests/service-key.test.mjs`. Varios de los primeros miran el texto del código, no la pantalla andando.

## Lo que no se pudo probar

- Navegador y celulares reales: nadie vio la fila con el botón nuevo. En esta máquina no hay navegador. El ancho a 360 px está calculado con las medidas del código: quedan unos 108 px para el título con un tono corto (Sol, «G») y unos 100 con uno largo («C#m»).
- El atrás del celular y el gesto de iPhone, sobre todo con un tono probado y sin confirmar, que pregunta antes de salir.
- La base real.

## Para mirar primero

1. La lista de un servicio a 360 px, con un título largo, tono, video y acordes.
2. La misma canción en dos servicios próximos, abierta desde el más lejano: abajo tiene que verse el día de ese.

## Para el cierre

- **Falta:** probar el atrás en un iPhone y un Android reales.
- Se actualizaron `docs/architecture.md`, `docs/qa.md` y la fila 015 de `docs/duet/README.md`.
- El repo no tiene `progress.md`, `CLAUDE.md` ni `AGENTS.md` en la raíz. Si se crean, este cierre va ahí también.

## Revisión de Claude Code (2026-12-27)

Revisado `5b00e2e` en la PC, con Chrome a tamaño de celular y lecturas de la base real, sin guardar nada ni mandar avisos. No encontró errores que frenen la publicación y no cambió nada de la rama. Se publicó primero ese mismo código.

- A 360 px entra todo, sin desbordes, y los botones miden 44 × 44. Los títulos largos usan dos renglones y después se cortan.
- Abre en el tono del servicio, aunque esa persona hubiera dejado otro. Con la misma canción en dos servicios, confirma en el que se eligió. En uno que ya pasó no ofrece confirmar.
- La flecha y el atrás vuelven a la lista. Con un tono probado sin confirmar, primero pregunta.

Anotó dos cosas:

1. **En la computadora los títulos se cortaban más:** la columna nueva les quita lugar a 1280 px. Corregido después, con el OK de Misael: usan dos renglones, como en el celular. Nadie vio todavía esa corrección en un navegador.
2. **Volver con la flecha y después tocar el atrás** entra otra vez a la canción. La pantalla de acordes hace lo mismo.
