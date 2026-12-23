# Informe 003 — Motor de acordes y base de datos

**Rama:** `duet/003-motor-de-acordes` desde `main` (`cf8006c`). Hecho por Claude Duet el 2026-12-23 en una computadora
en la nube, con Node 26.15.1. **Estado: REVISADA POR CLAUDE CODE el 2026-12-22.** No se mergeó a `main`, **no se aplicó
la migración** ni se tocó Vercel, Supabase ni producción.

## Resultado corto

- Tareas 1 a 3 del plan (Bloque A) hechas, con los tests primero y un commit por tarea.
- `npm ci`, `npm test` (245/245; antes 186), `npm run lint` y `npm run build` en verde. Sin dependencias nuevas.
- **Un ejemplo del plan no cierra por un espacio** y su test no quedó como estaba escrito (punto 1 de abajo).
- **`key_changed_by` va sin clave foránea**: con ella se romperían pantallas que ya andan (punto 2).
- No toca pantallas. Los nombres y tipos de «Produces» son los del plan.

## Commits de la rama

| Commit | Mensaje |
| :- | :- |
| `f4a7a14` | `feat: transposición de acordes con capo y tres notaciones` |
| `3d90ce6` | `feat: formato de acordes y lectura de texto pegado` |
| `6e7d823` | `feat: tablas de acordes, capo y revisión del tono` |
| (este) | `docs: informe de la tarea 003 de Duet` |

Todos llevan el trailer `Made-by: Claude Duet`.

## Para mirar primero

### 1. El ejemplo de «acordes sobre letra» tiene un espacio de menos

El plan dice `"D          A\nLuz de mi camino"` → `[D]Luz de mi ca[A]mino`. Con esos 10 espacios la `A` está en la
columna 11 (contando desde 0), arriba de la segunda letra de «camino», y el resultado es `[D]Luz de mi c[A]amino`.
Para `ca[A]mino`, que es también lo que muestra la maqueta, hacen falta 11 espacios.

No moví el motor para que dé lo que dice el plan: correr un lugar rompería todos los demás pegados. En el test quedaron
los dos casos: con 11 espacios da `ca[A]mino`, y el texto literal del plan da `c[A]amino`, con un comentario. **Es el
único ejemplo del plan que no está tal cual.** Si la intención era otra regla (por ejemplo, llevar el acorde al
comienzo de una sílaba), hay que definirla.

### 2. `service_songs.key_changed_by` no tiene clave foránea

La app ya consulta `service_songs` con `profile:profiles(*)` (en `service/[id]/page.tsx` y `AddSongModal.tsx`). Con una
segunda clave foránea hacia `profiles`, PostgREST no sabe cuál usar y rechaza la consulta: la pantalla del servicio se
caería apenas se aplicara la migración. Por eso es un `uuid` suelto, con comentario y test.

Consecuencias: si se da de baja ese perfil, el id queda sin dueño (hay que mostrar el aviso sin nombre), y para leer el
nombre hay que buscarlo entre los perfiles ya cargados. Si se prefiere la clave foránea, primero hay que cambiar esas
consultas a `profiles!service_songs_profile_id_fkey(*)` y publicarlas.

El rechazo de PostgREST es su comportamiento documentado; no lo reproduje, porque acá no hay PostgREST.

### 3. Mientras `AddSongModal` no mande `key_changed_by`, «quién lo cambió» puede quedar viejo

`AddSongModal` escribe `key` directo, sin la función nueva. El trigger anota `previous_key` y `key_changed_at`, pero no
puede saber quién fue: queda el último que usó la función. El plan lo resuelve más adelante («`AddSongModal` manda
`key_changed_by`»). Hasta entonces nadie muestra ese dato.

## Decisiones

**Acordes (`src/lib/chords.ts`)**

- Las calidades salen de una lista cerrada. Ante la duda, no es un acorde y vuelve tal cual.
- Se exportan tres funciones que no están en «Produces», porque las usa el pegado: `chordNotation`, `toAmerican` y
  `chordMode`. `chordNotation` por ahora solo la usa el test.
- En grados, el bajo también va en grados y en mayúscula: `D/F#` en G es `V/VII`. El plan no lo dice.
- `C-7` se lee como menor y `C-5` como quinta bemol.
- En C# mayor los nombres salen con sostenidos (`C#`, `D#m`, `Fm`…), porque `MUSICAL_KEYS` tiene `C#` y no `Db`.

**Formato (`src/lib/chart.ts`)**

- `{orden}` se escribe en el primer renglón y solo si difiere del orden escrito. Un `{orden}` igual al orden escrito,
  o puesto más abajo, se normaliza: significa lo mismo, pero ahí el texto no vuelve idéntico. El texto suelto del
  comienzo vuelve con su `{Canción}`.
- Los ids salen del título: «Verso» y «Verso 1» son `V1`; «Coro 2» es `C2`; un título propio usa sus dos primeras
  letras. Si chocan, se numeran.
- El espacio queda en el grupo de la palabra anterior (`wordGroups`), así que hay que mostrarlo con `white-space: pre-wrap`.

**Pegado (`src/lib/chartImport.ts`)**

- Las variantes se guardan con el nombre en castellano: «Refrão» y «Estribillo» son «Coro»; «Estrofa» es «Verso». Un
  título que no conoce queda como vino (`[Primeira Parte]`).
- Con `Tono: A` y capo 2, el tono puede nombrar lo que suena o lo que se toca: elige el que tenga más acordes
  diatónicos y avisa siempre. Con «forma dos acordes no tom de G», vale G.
- «Coro (2x)» no se suma solo al recorrido: queda un aviso.
- Un renglón con acordes y algo que no se reconoce (`G  H7  D`) queda como letra, **sin transponer**, y se avisa.
- Las barras `|` de un renglón de acordes con letra abajo se pierden; en uno instrumental se conservan.
- Una tabulación avanza hasta el próximo múltiplo de 8 columnas, como en el navegador.
- Una nota sola que también es palabra («La», «Si», «Mi», «A») en un renglón propio se toma como acorde.

**Base (`20261223000000_song_charts.sql`)**

- `change_service_song_key` acepta un tono vacío solo si recibe `p_expected_rev`: sin eso, «Deshacer» no podría volver
  a una canción que no tenía tono. Sin revisión, el vacío se rechaza.
- Si `starts_in` tiene algo fuera de la lista de tonos, se conserva en vez de borrarse.
- Elegir el mismo tono sube `rev`, pero no cambia quién lo cambió.
- Dar de baja un perfil que editó acordes no crea una versión. Sin esa excepción, la baja fallaba.
- Borrar los acordes de una canción borra también sus versiones.
- Dos funciones auxiliares, `musical_keys` y `shift_key_between`. Un test compara la lista con `MUSICAL_KEYS`.
- Los permisos van escritos (`grant`) y no se apoyan en los que Supabase da por defecto.

## Qué se probó

- **Los 24 tonos:** 180 acordes, a cada tono del mismo modo y de vuelta, con capo de 0 a 11. La altura se calcula en el
  test, aparte del motor.
- **Pegado:** además de los tests, 60.000 textos armados al azar. No falla, no pierde letra y lo que escribe se vuelve
  a leer igual. En 747 textos sin sentido (títulos pegados a basura), pegar el resultado otra vez lo cambia un poco.
- **Migración, en un PostgreSQL 16 local y descartable** armado con `schema.sql` y las migraciones anteriores:
  - corre adentro de una transacción que se deshace;
  - como `anon`: función del tono, «Deshacer» con revisión vieja y actual, tonos inválidos, historial de tonos, las 10
    versiones, límites, y baja de un perfil y de una canción;
  - dos cambios a la vez: el segundo espera y corre `starts_in` desde lo que dejó el primero;
  - el intervalo de la base coincide con el de `chords.ts` en las 13.824 combinaciones.

  Esa prueba no quedó en el repo: `npm test` solo lee el archivo, como pide el plan.

## Salida de los comandos (Node 26.15.1)

| Comando | Resultado |
| :- | :- |
| `npm ci` | Sin errores, 0 vulnerabilidades |
| `npm test` | 245 pruebas, 245 bien, 0 mal |
| `npm run lint` | Sin errores ni avisos |
| `npx tsc --noEmit` | Sin errores |
| `npm run build` | Compiló, 13 páginas. Con valores de prueba, sin secretos |

La prueba de los 24 tonos tarda unos 2 segundos.

## Lo que no se pudo probar

- La migración contra el Supabase real: PostgREST, Realtime y diferencias entre `schema.sql` y producción.
- Cifrados reales de Cifra Club o La Cuerda. Solo se usó la letra inventada de la maqueta; las reglas del pegado
  salen del plan y pueden necesitar ajustes.
- Navegador: no se bajó Chromium y esta tarea no toca pantallas.

## Para el cierre

- `docs/architecture.md` está actualizado.
- La tabla de `docs/duet/README.md` no se tocó: la actualiza Claude Code al revisar.
- El repo no tiene `progress.md`, `CLAUDE.md` ni `AGENTS.md` (este último está en `.gitignore`), así que no hubo nada
  que actualizar ahí.
- No se empezó la tarea 004.

## Revisión de Claude Code

- Los dos puntos del comienzo quedan como los resolvió Duet. El ejemplo del plan se corrigió.
- Se corrigió el pegado: `( G  D )` con espacios, `G*` e `Intro D - A` sin dos puntos quedaban como letra y no cambiaban de tono.
- `npm test` 248/248, lint, tipos y build en verde. La migración pasó otra prueba en Postgres en memoria (PGlite); falta en Supabase.
