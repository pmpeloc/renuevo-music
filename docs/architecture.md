# Arquitectura

Renuevo Music es una aplicación Next.js con App Router. Las superficies interactivas usan React en el cliente y acceden a Supabase mediante `src/lib/supabase.ts`; las integraciones que necesitan secretos viven en rutas API.

## Superficies de usuario

- `/`: selector y alta de perfiles.
- `/home`: calendario semanal y servicios del día.
- `/service/[id]`: asignación de roles y lista de canciones del servicio.
- `/canciones`: catálogo, búsqueda, métricas de uso, edición y eliminación.
- `/acordes?cancion=<id>`: carga y edición de los acordes de una canción, con su recorrido y sus versiones anteriores.
- Las partes de una canción se ven con su nombre completo o con su sigla (`shortTitle`, las de secuencias.com), según lo que elija cada uno en «Ajustes». Los `id` de `{orden}` son internos y no cambian.
- Un cifrado sin partes marcadas se parte por estrofas y se propone verso o coro; se corrige con los botones del editor.
- `/completar`: qué canciones faltan, con la búsqueda en Cifra Club y el botón «Enviar a Renuevo Music».
- `/recibir`: llegada de los acordes que manda ese botón o «Compartir» de Android.
- `/tocar?servicio=<id>&item=<service_song_id>` o `/tocar?cancion=<id>`: letra y acordes a pantalla completa, para tocar.
- `/cantar` o `/cantar?cancion=<id>&tono=<tono>`: «Modo ensayo»: cantar con el piano para encontrar un tono cómodo. «No sé mi tono» lo saca de escuchar cantar. Si esa persona dirige la canción en un próximo servicio, puede probar tonos sin que nadie lo vea: el tono cambia en el servicio y se le notifica al equipo recién cuando toca «Voy a cantar en…». Es lo único que escribe en un servicio.
- `/cantar?cancion=<id>&servicio=<id>&item=<service_songs.id>`: la misma pantalla, abierta desde la lista de un servicio con el ícono de Modo ensayo. «Volver al servicio» y el atrás del celular regresan a esa lista. El tono se lee de ese servicio, y «Voy a cantar en…» confirma en ese y no en el próximo.
- `/registro-vocal` o `/registro-vocal?cancion=<id>`: «Registro vocal». Arriba, hasta dónde canta cómoda esa persona («Mi voz», que también está en Perfil); abajo, elegir una canción, cantarla sin música y seguir en Modo ensayo en el tono que salió. En el medio, «La voz de la iglesia»: hasta dónde llega la congregación y qué canciones conviene cantar primero.
- `/escuchar`: «Modo Escucha», para canciones nuevas del equipo: saca tono, letra y acordes de un audio (ver `docs/operations.md`).
- `/metricas`: agregados de canciones, servicios y miembros.
- `/perfil`: datos del perfil activo, historial, foto, notificaciones y baja.
- `/offline`: fallback de la PWA cuando no hay conexión.

### Menú

`AppShell` (`src/components/AppShell.tsx`) arma la barra de abajo del celular y la barra lateral de la computadora con una sola lista, `NAV_ITEMS`:

| Sección | Ruta | Celular | Computadora | También queda marcada en |
| --- | --- | --- | --- | --- |
| Inicio | `/home` | Barra | Lateral | `/service` |
| Canciones | `/canciones` | Barra | Lateral | `/acordes`, `/completar`, `/recibir` |
| Modo ensayo | `/cantar` | Barra | Lateral | |
| Registro vocal (solo quien dirige o está en el coro, `useSings`) | `/registro-vocal` | Barra | Lateral | |
| Modo Escucha | `/escuchar` | «Ver más» | Lateral | |
| Métricas | `/metricas` | «Ver más» | Lateral | |
| Equipo (solo encargados, `profiles.lead`) | `/equipo` | «Ver más» | Lateral | |
| Perfil | `/perfil` | «Ver más» | Tarjeta al pie | |

«Ver más» abre una hoja y queda marcado cuando se está en una de las suyas. En el celular entran cinco lugares, y ya están ocupados.

**Sumar una herramienta:** una fila en `NAV_ITEMS`, en el lugar en que va en la computadora, con un ícono que no use otra sección y sus rutas en `matchPrefixes` (cada ruta, en una sola sección); su ruta en `MORE`, para que en el celular vaya en «Ver más»; el orden nuevo en `tests/app-shell.test.mjs`, y una fila en esta tabla. Para que vaya en la barra del celular hay que pasar otra a «Ver más». Si la pantalla usa el micrófono o tiene algo a medio escribir, va también en la lista de `ServiceWorkerRegister`, para que una versión nueva no la recargue.

`/tocar` no la usa: ocupa toda la pantalla y toma el perfil del teléfono, sin consultar la red. Con una canción abierta, `/cantar` y `/registro-vocal` también ocupan toda la pantalla, pero necesitan red para abrir.

## Componentes y estado

El perfil seleccionado se guarda como un identificador en `localStorage` y `useActiveProfile` carga su fila desde Supabase. Esto conserva la selección entre visitas, pero no crea una sesión autenticada.

Las páginas mantienen estado local con React. `AddSongModal` busca o crea canciones y registra tono, comienzo y notas en un servicio. `LoadingContext` centraliza la indicación de carga. Las rutas `/api/avatar`, `/api/lacuerda`, `/api/push`, `/api/services` y `/api/youtube-search` encapsulan almacenamiento, push, generación de servicios, consultas a La Cuerda y búsqueda de YouTube.

## Modelo de datos

Tablas públicas definidas en `supabase/schema.sql`:

| Tabla | Responsabilidad | Borrado en cascada |
| --- | --- | --- |
| `profiles` | Integrantes y preferencias visibles; hasta dónde canta cómoda esa persona (`voice_low`, `voice_high`, como «A2» y «E4») y cuándo lo midió | Elimina `service_members`, `song_key_history`, `service_songs`, `push_subscriptions`, `profile_song_capo` y `key_attempts` relacionados; en `song_charts` y sus versiones queda vacío quién editó; en `song_tempo`, quién corrigió, y en `song_melodies` y `song_answers`, quién la cargó y quién contestó |
| `services` | Reuniones por fecha y tipo | Elimina `service_members` y `service_songs` relacionados |
| `service_members` | Perfil y rol dentro de un servicio | Depende de `services` y `profiles` |
| `songs` | Catálogo de canciones | Elimina `song_key_history`, `service_songs`, `song_charts`, `song_tempo`, `profile_song_capo`, `key_attempts`, `song_melodies` y `song_answers` relacionados |
| `song_key_history` | Último tono/comienzo por perfil y canción | Depende de `profiles` y `songs` |
| `service_songs` | Canción, director, orden y ejecución por servicio | Depende de `services`, `profiles` y `songs`; elimina su `song_answers` |
| `push_subscriptions` | Suscripción Web Push de un perfil | Depende de `profiles` |
| `song_charts` | Acordes de una canción, su tono original, de dónde salieron y si están revisados | Depende de `songs`; elimina sus `song_chart_versions` |
| `song_chart_versions` | Las 10 versiones anteriores de cada `song_charts` | Depende de `song_charts` |
| `profile_song_capo` | Traste del capo por perfil y canción | Depende de `profiles` y `songs` |
| `song_tempo` | Tempo original, cuántos pulsos dura cada acorde y si alguien probó la pista (`ready_at`, «Pista lista»; los acordes se revisan aparte, en `song_charts.reviewed`), una fila por canción y para todos | Depende de `songs` |
| `key_attempts` | Cada vez que alguien canta para sacar su tono: las notas que se entendieron, las opciones que salieron, en cuál cantó después y, si alguien lo dijo con un teclado, el tono real. Sirve para medir la prueba. Sin audio | Depende de `profiles` y `songs` |
| `song_voice_lines` | La melodía cantada en la grabación, nota por nota desde la tónica. La usa el detector de tono. Sin audio | Depende de `songs` |
| `song_melodies` | La melodía de una canción, una fila por canción y para todos: el tono en que se cantó, la nota más grave, la más aguda y, si se cantó, cuántos segundos dura en total cada nota. Sin audio | Depende de `songs` |
| `audio_health` | Cómo le fue al sonido de Modo ensayo cada vez que alguien tocó 10 segundos o más: celular, cortes, cuánto le costó y cuánta reserva quedó. La llena `src/lib/audioHealth.ts` y se ve en Métricas, «Sonido por celular». Sin audio ni ubicación | Depende de `profiles` y `songs`; si se borran, la fila queda sin ese dato |
| `song_answers` | «¿Cómo cantó la gente?»: una respuesta por canción de cada servicio, con el tono en que se cantó | Depende de `service_songs` y `songs` |

`song_charts`, `song_chart_versions`, `profile_song_capo` y las columnas `key_changed_by`, `key_changed_at`, `previous_key`, `route` y `rev` de `service_songs` salen de `supabase/migrations/20261223000000_song_charts.sql`. `song_tempo` sale de `supabase/migrations/20261224000000_song_tempo.sql`. `key_attempts` y las columnas `voice_*` de `profiles` salen de `supabase/migrations/20261226000000_voice_range.sql`. `song_melodies` y `song_answers` salen de `supabase/migrations/20261226120000_song_melodies.sql`. `audio_health` sale de `supabase/migrations/20270101000000_audio_health.sql`.

El trigger `trg_update_key_history` actualiza el historial al escribir `service_songs`. `generate_weekly_services` crea los servicios semanales previstos. Desde `supabase/migrations/20261225210000_unified_saturday.sql`, los sábados hay uno solo (`sabado_jovenes`, «Jóvenes y Adolescentes»); los `sabado_adolescentes` anteriores quedan como historial.

### Acordes y tono

`song_charts.body` es texto: `{Coro}` abre una sección, `[G]letra` ubica un acorde y `{orden: V1 C V2 C}` es el recorrido. `src/lib/chart.ts` lo lee y lo escribe, `src/lib/chartImport.ts` convierte un cifrado pegado a ese formato y `src/lib/chords.ts` transpone y escribe cada acorde según el tono, el capo y la notación. Son funciones puras, sin React ni Supabase. `original_key` es el tono de los acordes escritos, no el que suena con capo.

Los acordes entran por tres lados, y todo pasa por `importChart`:

- **A mano:** se escriben o se pegan en `/acordes`. Guardar los deja revisados.
- **Desde Cifra Club:** la app no le hace ningún pedido. En `/completar` se toca una canción, que queda «esperada» por 30 minutos en `localStorage`, y se abre la búsqueda. El botón de favoritos (`src/lib/bookmarklet.ts`) lee la página que abrió la persona y abre `/recibir#…`; lo que va después del `#` no llega al servidor. En Android, «Compartir» llega por el service worker. `decideIncoming` (`src/lib/incoming.ts`) guarda sin preguntar solo si era la esperada, el título coincide y no hay nada, o lo que hay es de La Cuerda sin revisar.
- **Desde La Cuerda, como respaldo:** `/acordes` ofrece sus versiones si la canción no tiene acordes. `/api/lacuerda` pide las páginas de a una, con 5 segundos entre pedidos por instancia del servidor, y corta por una hora si la rechazan. `scripts/importar-lacuerda.mjs` hace lo mismo para todo el catálogo. Los dos usan `src/lib/lacuerda.ts` y nunca reemplazan acordes existentes.

Lo que entra desde esas dos páginas queda «Sin revisar» hasta que alguien toca «Está bien» o lo edita. En el avance de `/completar` cuentan las canciones con acordes de Cifra Club y las revisadas.

`/tocar` carga de una vez todas las canciones del servicio con sus acordes, y pasa de una a otra cambiando la dirección con `history.replaceState`. En Lista el texto se desplaza; en Entera, `src/lib/fitText.ts` elige la letra más grande con la que entra todo a partir de lo que mide el navegador, y si no entra lo reparte en páginas. Usa `service_songs.key` si es del mismo modo que `original_key`; si no, muestra los acordes en su tono original y avisa. `service_songs.route` reemplaza el recorrido solo en ese servicio (`src/lib/route.ts`).

Dentro de un servicio, `/tocar` mantiene el tono y el recorrido al día con `useLiveService`; la posición en la pantalla no se comparte. `src/lib/liveSongs.ts` decide cuándo un tono está confirmado (`live`): solo cuando termina bien una lectura completa que empezó con los avisos ya andando y después de la última conexión, vuelta a la app o recuperación de la red. Mientras tanto la barra dice «Comprobando el tono…» o «Sin conexión, el tono puede haber cambiado», el tono pierde el color y no se puede cambiar. Con la pantalla a la vista se relee cada 20 segundos, con 5 de espera máxima: si se pierde un aviso, un tono viejo figura como confirmado 25 segundos a lo sumo. «Deshacer» manda la revisión que se está viendo, así que no pisa un cambio posterior.

La vista para tocar y Modo ensayo comparten la hoja «Ajustes» (`src/components/settings/`): la solapa «Lectura» es la misma, con las mismas opciones en el mismo orden, y la otra es de cada pantalla («Pantalla» o «Sonido»). Una opción de lectura nueva va en `ReadingOptions`, para que aparezca en las dos. El tamaño de letra y mostrar u ocultar los acordes se recuerdan aparte en cada una. Las preferencias de vista quedan en cada dispositivo (`localStorage`, `renuevo:vista`). El capo, que comparten la vista para tocar y Modo ensayo, se guarda primero ahí (`renuevo:capo`, por perfil) y después en `profile_song_capo`; lo que no se pudo mandar se reintenta al volver a abrir. Si en un servicio la canción la dirige otra persona, el capo es aparte: arranca en 0 y queda en el dispositivo (`renuevo:capo-servicio`, por perfil y `service_songs.id`). Si la dirige uno mismo, tono y capo son los mismos al cantar y en el servicio. En los demás casos, el tono elegido al cantar se recuerda en el dispositivo (`renuevo:cantar-tono`, por perfil y canción) para que vuelva junto con el capo; si la canción pasa a abrir en otro tono, vale el nuevo. El capo sugerido (`src/lib/capoSuggest.ts`) no se guarda: sale de los acordes de la canción en el tono que suena, contando cejillas, hasta el traste 7.

Cada edición de `song_charts` sube `version` y guarda la anterior (`trg_keep_song_chart_version`). Cada cambio de una fila de `service_songs` sube `rev` (`trg_bump_service_song_rev`), que sirve para quedarse con el dato más nuevo cuando los avisos llegan desordenados. El tono de un servicio se cambia con `change_service_song_key`, que corre «comienza en» el mismo intervalo y, si recibe la revisión esperada, no pisa un cambio posterior.

`service_songs.key_changed_by` guarda un perfil sin clave foránea: una segunda relación con `profiles` volvería ambiguas las consultas `profile:profiles(*)`.

### Modo ensayo

Antes de tocar se ve la letra y nada más: el consejo de tono y «No sé mi tono» se abren desde «Tono elegido», y con qué banda suena y de qué video salió, desde Ajustes, «Sonido».

`/cantar` arma un acompañamiento con los acordes de la canción y va marcando la línea que toca. Está en prueba: escribe `song_tempo`, desde «Corregir tiempos», y `key_attempts`, al sacar el tono cantando. En `service_songs` solo el tono, y recién con «Voy a cantar en…». El micrófono se usa únicamente para sacar el tono (ver «Registro vocal»).

- **`src/lib/sing/arrange.ts`** pasa los acordes y la letra a compases, en el recorrido habitual de la canción. Cada acorde dura 4 pulsos si nadie dijo otra cosa. Las palabras que en el renglón van antes de su primer acorde se cantan al final del acorde anterior; por eso la marca espera ahí y no salta cuando empieza el acorde. Las partes sin letra (introducción, interludio, instrumental, final) tienen su propia línea, con `music`: `routeLines` numera todas las líneas, para cantar y para corregir los tiempos.
- **`src/lib/sing/band.ts`** toca. Al empezar, en cualquier parte, suenan primero solo el metrónomo y el pad; el piano entra donde le toca (`entrance` en `arrange.ts`). Lo que suena es lo cargado: ni se saltea ni se agrega un compás. Una línea tocada mientras otra suena o mientras carga el piano reemplaza a la anterior. Los cambios de tono y tempo entran en el compás siguiente; los volúmenes, al instante. Pide un cuarto de segundo de sonido de reserva (`latencyHint`) contra los cortes; la marca descuenta `outputLatency`, para ir con lo que se escucha. El sonido se abre al empezar y se cierra al parar, al terminar, al salir, al esconder la página o con una llamada.
- **`src/lib/sing/voicing.ts`** elige las notas de cada acorde y **`src/lib/sing/sound.ts`** las hace sonar: piano y pad grabados (`public/piano/`) y metrónomo. El pad se graba con `scripts/generate-pad.mjs`, con su eco adentro.
- **`src/lib/sing/engine/`** es el motor de audio propio (2026-12-31): antes el sonido se armaba con nodos de Web Audio y en celulares de gama baja se cortaba. `sound.ts` solo dice qué suena y a qué hora. Un hilo aparte (`engine.worker.ts`) calcula el sonido medio segundo por delante (`CUSHION`), y `public/engine-worklet.js`, en el hilo del sonido, pone los volúmenes, suma y limita.
  - `engine.ts` no sabe de navegadores: recibe eventos y devuelve cuadros. `dsp.ts` tiene los filtros, el compresor y el eco. Dentro de esos ciclos no se reserva memoria.
  - `feeder.ts` decide cuánto calcular y mide cómo viene el celular (`health`): cortes, cuánto le cuesta y cuánta reserva quedó. Si no llega, saltea y sigue a su hora: la música nunca se atrasa de la marca.
  - Como hay medio segundo ya calculado, los volúmenes se aplican a la salida, y callar la percusión es taparla a una hora (`gate`). Lo que se agrega entra desde un compás que empiece a más de `SETTLED`.
  - Las grabaciones viven en 16 bits en ese hilo mientras la pantalla esté abierta (unos 40 MB), y se decodifican de a una.
  - Si cambia lo que se le dice a la salida, subir el `?v=` de `remote.ts`: el service worker puede tener una copia vieja.
  - `npm run audio:check` lo compara con el motor anterior, que saca de git: mismo volumen por banda y como mucho un tercio del gasto. Correrlo antes de cambiar cualquier número del motor.
- **`src/lib/sing/percussion.ts`** decide qué tocan el cajón y el shaker en cada compás, según el nombre de la parte o la fuerza medida (`force`), con frases de bateristas (`frases.json`). Los compases se arman una vez por canción, con el arreglo completo y desde su primer pulso: por eso, entrando por cualquier línea, los golpes caen en los mismos lugares. En los cortes de menos de un compás calla con la banda; en los largos toca. Una canción de más de 112 BPM se cuenta a la mitad.
- **`src/lib/sing/percussionSound.ts`** baja los 93 golpes (`public/piano/percusion.bin` y `golpes.json`), recorta el silencio que cada navegador agrega al decodificar y dice cuál suena, cuándo y con qué fuerza; las cinco cadenas de filtros y la reverb están en el motor. Los números son los del sonido que aprobó Misael; la referencia está en `docs/duet/maquetas/percusion/`.
- **`src/lib/sing/choose.ts`** elige el tono al abrir: el de la dirección, el del próximo servicio en que está (primero los que dirige esa persona), el último que usó o el original. Desde la lista de un servicio, el de ese servicio (`loadTimeInService`), también si quien mira había dejado puesto otro. Si ese servicio ya pasó, abre en su tono y no ofrece confirmar nada.

`timing.voice` dice cuántos pulsos antes de su primer acorde se empieza a cantar cada línea, medido en la grabación; sin eso se calcula por las sílabas. `timing.riffs` son melodías de la grabación, en semitonos desde la tónica, y los acordes donde empieza cada una: el piano las toca en lugar del acorde, y donde no hay notas calla (los cortes de la banda; en los largos suena el metrónomo). Con `over: true` esas notas suenan encima del acompañamiento: son los golpes de la banda al final de una frase. Con `swell: true` siguen además la fuerza de la banda: es el acompañamiento entero, escrito con las entradas que tiene el teclado en la grabación. `timing.force` dice desde qué pulso la banda toca suave (1), como siempre (2) o fuerte (3), medido en la grabación; vale solo para el orden con que se midió. `timing.half` son las partes que arrancan en la mitad de un compás: las demás empiezan uno. `timing.feel: 'drive'` hace que lo demás suene como una banda (bajo en corcheas, acordes sostenidos y con su séptima, y pad solo en la cuenta y en los acordes largos); sin eso el piano toca como en una balada. `timing.feel: 'steady'` es la balada con la banda pareja: un acorde de varios compases se vuelve a marcar en cada uno, en vez de sonar una sola vez. `timing.meter: 6` es el 6/8: el tempo se da en negras y el pulso es la corchea, un acorde dura seis si nadie dijo otra cosa y el metrónomo acentúa el primero y, más suave, el cuarto. `song_tempo.timing` guarda los acordes del momento en que se corrigió (`signature`) y los pulsos por el lugar de cada acorde en el texto. Si después cambian los acordes, esos tiempos no se usan y la pantalla pide corregirlos de nuevo. Sin fila, o si no se puede leer, la canción suena a 72 BPM y dice «estimado». Dos personas que corrigen a la vez: queda lo último que se guardó, por separado para el tempo y para los tiempos.

**La percusión** viene apagada, y así no se baja ni se arma nada de ella. Al prender el cajón o el shaker se bajan los golpes una vez (505 KB; decodificados, unos 3 MB); si falla, el piano sigue igual. El reloj es el del piano: `band.ts` anota a qué hora cae cada pulso y la percusión se cuelga de ahí. Un acorde puede durar varios compases, así que los golpes esperan en una cola y salen de a poco; al callarla, hacerla volver, prender o apagar un instrumento o cambiar el ritmo, lo programado del compás siguiente en adelante se cancela y se prepara de nuevo. No suena en la cuenta, en 6/8, sin tempo cargado, en la vuelta de acordes ni mientras se corrigen los tiempos. `timing.rhythm` (`slow`, `medium`, `fast`) es el ritmo que alguien eligió para todos; sin eso lo sugiere el tempo de la canción, no el que se está probando. `saveRhythm` lee los tiempos justo antes de guardar y cambia solo ese campo.

Los volúmenes, el cajón, el shaker y la reverb se guardan en `localStorage` (`renuevo:cantar`) y en el perfil («Ajustes en la nube»). El piano es Salamander Grand Piano, de Alexander Holm (CC BY 3.0), y los ritmos salen del Groove MIDI Dataset, de Google (CC BY 4.0): los dos créditos tienen que seguir a la vista en «Sonido».

### Registro vocal

Sale el tono de escuchar cantar, y de qué nota a qué nota le queda cómodo. Está en prueba. **El audio no sale del celular ni se guarda:** se graba en memoria, se analiza ahí y se descarta; a la base van notas y tonos.

- **Una sola función para las tres entradas.** Medir la voz es `MyVoice` + `MeasureVoice`, en `/registro-vocal`, en Perfil y al lado del tono encontrado. Sacar el tono es `FindKey`, dentro de `SingScreen`: `/registro-vocal?cancion=<id>` la abre de entrada y «No sé mi tono», cuando se toca.
- **`src/lib/voice/listener.ts`** maneja una grabación por vez, del micrófono al resultado, y **`src/hooks/useListener.ts`** la ata a la pantalla: al salir se apaga y se descarta. El resultado llega recién con el micrófono apagado, así que el piano nunca suena con el micrófono abierto; al empezar, `band.ts` le pide al iPhone el parlante (`audioSession`).
- **`src/lib/sing/find.ts`** junta las notas (`listenInParts`) y el tono (`readKey`); si la canción tiene acordes, los usa para decidir y solo propone tonos del mismo modo. `notebook` completa la fila de `key_attempts` en orden y sin hacer esperar a nadie: si no se puede guardar, la pantalla sigue igual.
- **`src/lib/voice/line.ts`** compara lo cantado, en orden, con la melodía de la grabación (`song_voice_lines`) y `readKey` lo suma a las notas sueltas: sin eso, una canción que se apoya en la quinta daba otro tono. Encuentra el tramo solo, en cualquier octava y a otra velocidad. Si la canción no tiene melodía cargada, o no se pudo leer, decide como antes.
- **`src/lib/sing/fit.ts`** dice cómo queda la canción en el tono que se está probando, según «Mi voz», y qué tono probar si queda justo. Nunca cambia el tono solo.
- **Sin acordes, o con muy pocos,** el piano toca una vuelta de acordes comunes en ese tono (`practice` en `arrange.ts`).

### Tono recomendado

Al elegir el tono de una canción, la app recomienda uno para que cante toda la congregación. **Nunca lo cambia sola:** solo «Usar…», que hace lo mismo que elegirlo a mano. Se ve debajo de «Tono» al agregar o editar una canción de un servicio (`AddSongModal`, con la voz de quien la dirige) y en Modo ensayo al tocar «Tono elegido» (`SingScreen`, con la voz de quien mira).

- **`src/lib/sing/congregation.ts`** es toda la regla, sin pantalla ni base. La melodía va de La (A3) a Re agudo (D5) en la octava de las mujeres; los varones cantan lo mismo una octava abajo. Pasarse arriba pesa 3 por semitono; abajo, 2; quedarse mucho sobre Do agudo o que la nota más alta no llegue ahí, de a 1. Si empatan, el tono que más usa la banda.
- **Quien dirige:** si el tono de la gente no le entra a su voz medida, se corre hasta dos semitonos, siempre que la gente siga llegando igual. Si no alcanza, lo dice y no lo fuerza.
- **Lo que aprende** sale de `song_answers` y se calcula de cero en cada lectura; no se guarda ningún límite. Dos «Fuerte» en un tono, y más que «Le costó», van antes que la regla. Un límite se corre un semitono con cinco respuestas parecidas en tres canciones distintas, y nunca más de dos. «Normal» se guarda, pero no mueve nada.
- **La melodía** se guarda desde `FoundKey`, después de sacar el tono cantando (`SaveMelody`), o a mano con dos notas (`MelodySheet`). La última reemplaza a la anterior. `source: 'recording'` queda reservado para Modo Escucha. Mientras falta, en Modo ensayo dice el último tono de quien mira (`song_key_history`, o el confirmado para el servicio) y que lo que falta es la melodía; si nunca la cantó, «Todavía no conozco esta melodía».
- **`src/lib/melodyStore.ts`** lee y guarda. Si no puede leer, por ejemplo sin la migración, no se ve ni la recomendación ni la pregunta, y lo demás sigue igual. Los textos están en `congregationText.ts`.
- **«¿Cómo cantó la gente?»** (`HowTheySang`) aparece en el servicio desde su fecha, en todas las canciones. En las que no tienen tono se elige ahí en cuál la cantaron, y queda solo en `song_answers.key`, junto con la respuesta: elegirlo sin contestar no guarda nada y ninguna otra pantalla lo muestra como el tono del servicio. Si después confirman o cambian el tono del servicio, manda ese y la respuesta se ve solo si es del mismo (`src/lib/sing/heard.ts`). No escribe en `service_songs`: no mueve `rev`, ni el historial, ni avisa a nadie.

## Tiempo real, PWA y notificaciones

`GET /api/presenter/servicios` le da a Renuevo Presenter los servicios de hoy a 7 días (fecha de Argentina): `{services: [{id, date, type, name, songs: [{itemId, songId, title, lyrics}]}]}`. Las canciones van en el orden de la reunión y `lyrics` sin acordes, cortada en diapositivas con renglones en blanco (`src/lib/presenter.ts`). Es público, como los datos que lee, y no lleva nombres de personas. Presenter depende de esos campos: no cambiarlos de un solo lado.

Supabase Realtime publica cambios de `services`, `service_members`, `service_songs` y `song_charts`; la pantalla de servicio y `/tocar` se suscriben cada una a su canal. El manifest, los iconos, `ServiceWorkerRegister` y `/offline` sostienen la experiencia PWA. El manifest declara `share_target`: `public/sw.js` atiende ese `POST /recibir`, guarda el texto en la caché `renuevo-compartido` y redirige a `/recibir`, que lo lee una vez y lo borra. Web Push usa una suscripción del navegador y claves VAPID; el envío se realiza desde `/api/push`.

**La pantalla de servicio al día.** Relee el servicio entero al volver a la app, al recuperar la red, cada vez que su canal se conecta y cuando la base avisa un cambio; mientras el canal no está conectado, además, cada 20 segundos. `src/lib/serviceWatch.ts` decide cuándo releer y cuándo avisar, y la pantalla lo usa. Cada lectura tiene 5 segundos y vale entera o no vale: si falla, queda lo que se veía. Las lecturas se numeran al empezar, así que una respuesta vieja nunca pisa a una más nueva. Arriba de la lista dice «Comprobando el tono…» al volver, y «Sin conexión, el tono puede haber cambiado» si no hay red, se cortó el canal o falló la última lectura; se va con la primera lectura buena que empiece después. A diferencia de `/tocar`, que no haya aviso no quiere decir que el tono esté confirmado: con el canal conectado no hay relectura periódica. Cada servicio monta la pantalla de cero (`key`), así que del anterior no queda nada.

**Guardar el equipo.** `src/lib/teamChanges.ts` guarda solo lo que cambió esa persona: la diferencia entre lo que vio al abrir «Editar equipo» y su borrador, aplicada sobre el equipo que lee de la base en ese momento (5 segundos como máximo; si no se puede leer, no escribe). Primero quita y después suma. Lo que otro ya hizo no se repite, no es un error y no se avisa: las altas van con `on conflict do nothing`, y los push salen de las filas que devuelve la base. Si falla a medias, la hoja recuerda qué entró y qué quedó sin respuesta, así que reintentar completa lo que falta. A quien ya dirige alabanzas no se lo suma a adoraciones, ni al revés: se dice en la hoja y lo demás se guarda. Esa regla la cuida la app y no la base: dos guardados en el mismo instante la pueden saltear.

**Lo que falta completar.** `src/lib/registration.ts` dice qué le toca a cada persona y qué le falta; se calcula cada vez. `src/lib/teamStatus.ts` decide desde cuándo bloquea su lista (`BLOCK_FROM`) y cuándo no: habilitada por la semana, en pausa o con los avisos vencidos. Si no se puede leer, no bloquea. `/api/recordatorios` manda el aviso diario; lo llama Vercel (`crons` en `vercel.json`, en UTC, hasta una hora después en el plan gratis) con `CRON_SECRET`, y sin esa clave contesta 401. `reminders_sent` evita que salga dos veces el mismo día. El mismo envío recuerda lo que falta para la semana (`src/lib/weekReminders.ts`): el lunes, a quien tiene a cargo a los cantantes, qué días no tienen quién dirija; dos días antes de un servicio, a quien lo dirige y no cargó canciones. Quien recibe uno de esos no recibe ese día el de lo que le falta completar.

**Ajustes en la nube.** Lo que cada persona elige (cómo lee, sonido, banda del video, tonos y capos de las canciones que dirige otro) se guarda en `profile_settings`, una fila por ajuste. Las pantallas siguen leyendo de `localStorage`; `src/lib/settingsSync.ts` empareja al abrir, al volver, al recuperar la red y al cambiar algo. Gana lo que cambió desde la última vez; si cambiaron los dos lados, lo de este dispositivo; la primera vez, la nube. Los tamaños de letra van aparte para celular y pantalla grande. Un ajuste nuevo por persona se suma ahí. Los avisos y el perfil abierto son de cada dispositivo. Sin la tabla o sin red, todo queda en el dispositivo.

**Modo Multitrack.** En la lista de un servicio, Play pregunta cómo tocar las canciones con fila en `song_stems`. `src/components/sing/Multitrack.tsx` decide: si otro dispositivo transmite, `FollowScreen` lo sigue sin abrir sonido; si no, suena acá y se puede transmitir. Las flechas pasan a la canción anterior o siguiente del servicio que tenga pistas (`src/lib/setlist.ts`) cambiando la dirección, sin recargar: la transmisión sigue. La transmisión (`src/lib/live/`) va por un canal de Supabase Realtime por servicio y no guarda nada; el contrato, que también usa Renuevo Presenter, está en `docs/transmision.md`.

**Tocar sin internet.** Al abrir un servicio, o `/tocar`, `src/lib/serviceCache.ts` guarda en `localStorage` las canciones, los acordes, los nombres y el equipo (`renuevo:servicio:<id>`); quedan los últimos 8 servicios y, si no hay lugar, se borra el más viejo. Los capos ya estaban en `renuevo:capo`. `/tocar` abre desde ahí, siempre sin confirmar. El service worker (caché `renuevo-v4`) guarda una copia de `/tocar` y de los archivos de `/_next/static/` que nombra su HTML, al instalarse y cuando la pantalla de servicio manda `GUARDAR_TOCAR`; la usa si no hay red, si el servidor falla o si no responde en 4 segundos, sin mirar los parámetros. Para que esa lista esté completa, `/tocar` no usa imports dinámicos. Los pedidos `_rsc` de `/tocar` y todo lo que va a Supabase no pasan por la caché. Las notas de `/piano/` se guardan la primera vez que se bajan y después salen de la caché.

Cuando hay una versión nueva, `ServiceWorkerRegister` recarga la app, salvo en `/tocar`, `/cantar`, `/registro-vocal` y `/acordes`: ahí espera a que se salga de esa pantalla.

## Límite de seguridad

La selección de perfil no es autenticación ni autorización. El esquema habilita RLS, pero las políticas actuales `allow_all` permiten acceso anónimo de lectura y escritura a todas las tablas públicas. `NEXT_PUBLIC_SUPABASE_ANON_KEY` llega al navegador; `SUPABASE_SERVICE_ROLE_KEY`, `VAPID_PRIVATE_KEY` y `YOUTUBE_API_KEY` deben permanecer solo en el servidor. Antes de exponer información sensible o ampliar el público, hay que incorporar autenticación y políticas RLS restrictivas.
