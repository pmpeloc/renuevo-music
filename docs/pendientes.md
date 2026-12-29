# Pendientes

Pedidos anotados, todavía sin diseño. Cada uno se diseña y se aprueba con Misael antes de programarlo.

## Modo Escucha: lo que sigue

La primera versión salió el 2026-12-25 (`/escuchar`, ver `docs/operations.md`). Falta:

- Probarla con canciones reales del equipo, grabadas con el celular, y ajustar con lo que salga.
- Unir las partes que se repiten: hoy cada vuelta del coro queda escrita entera.
- Otros links además de YouTube.

## Las notas del teclado de la introducción, desde la grabación

Pedido de Misael, 2026-12-24: en la introducción del video el teclado hace una melodía, y la app toca solo los acordes. **Sigue después de
las canciones de prueba.** Probarlo primero con «¿A Quién Iré?»: separar el teclado, pasarlo a notas y revisar cuántas salen bien.

## Avisos y saludos que entran como letra al importar

Encontrado el 2026-12-23: 56 de las 77 canciones traían saludos, tablaturas, avisos («CORO X2») o acordes sueltos como si fueran
letra. Hay que limpiarlas a mano. **Va antes de cargar los acordes de las 112 canciones que faltan**, para que no vuelva a pasar.

- Al importar, señalar los renglones sin acordes que no parecen letra y ofrecer sacarlos. Nunca sacarlos sin preguntar.

## Cuánto dura cada acorde en Modo ensayo

Encontrado el 2026-12-23 con «¿A Quién Iré?»: el tempo estaba bien, pero hay acordes que duran dos compases y la app les da uno.
El 2026-12-24 se ajustaron «Hay Libertad», «Los muros caeran» y «Poderoso (ver. actual)» contra sus videos.

- A confirmar de oído, porque no hay con qué medirlas: «El Poderoso de Israel», «Algo Esta Pasando» y la parte «Santo y digno» de
  «Toda Lengua y Toda Nación».
- Sin ajustar: «Glorioso Día», «Abre Mis Ojos» y «Al Que Esta Sentado en el Trono».

## Mapa de la canción desde la grabación

Pedido de Misael, 2026-12-24. Cifra Club dice qué acordes van, pero no cuánto duran: la app le pone 4 pulsos a cada uno y en el coro,
el puente o los instrumentales no acierta. Los tiempos salen de la grabación de referencia.

- **Cifra Club primero, se valida con lo que se oye en la grabación, y Misael tiene la palabra final** (regla del 2026-12-24). Si no coincide con Cifra Club en un acorde o en el orden, Claude lo corrige y lo aplica. Después se puede editar.
- De la grabación salen el pulso, el primer tiempo de cada compás, lo que dura cada acorde, la entrada de la voz, las partes y la
  intensidad. No las notas del teclado: la separación del piano sale sucia.
- Herramientas gratuitas, en la computadora, una vez por canción. El audio es temporal: se borra al terminar y no va a la base ni al
  navegador. Hacerlo en el celular se ve más adelante, quizás con una app nativa.
- Primero una prueba con «¿A Quién Iré?», después una rápida y «Tu Sangre» (6/8). Si mejoran, el resto por tandas.
- Hecho: «¿A Quién Iré?» quedó con los tiempos y el orden de su grabación, y con la marca «Pista lista».

## El link de referencia define la versión

Regla de Misael, 2026-12-24. **Va antes de cargar el resto de las canciones por tandas.**

- Al cargar una canción, el link de YouTube es obligatorio. Los acordes y la pista se generan de ese video.
- Orden de las fuentes: 1) Cifra Club; 2) se valida con lo que se oye en la grabación, de donde salen partes y tiempos; 3) la palabra final es de Misael, y una persona corrige acordes puntuales.
- Al cambiar el link de una canción que ya tiene acordes o pista, avisar antes de guardar: se envía una solicitud para regenerarlos y se
  pierde la versión actual. Para conservarla, se crea otra canción, con el título y un agregado que la distinga («versión Bethel»), que
  también envía su solicitud.
- Una canción nueva con link envía la solicitud sola. Al regenerar se sacan «Pista lista» y la revisión de los acordes.
- A confirmar con Misael: una tercera opción, «Es la misma grabación, solo corrijo el link», que no regenera nada.
- Hoy hay 7 canciones sin link; de las que tienen acordes, solo «Jubilo».

## Letra comparada entre varias fuentes, y versiones de una canción

Pedido de Misael, 2026-12-24. **Sigue después de probar el mapa desde la grabación**, que ya deja la voz separada.

- La letra se transcribe de la voz de la grabación de referencia y se compara con Cifra Club, La Cuerda y, si ya está, Renuevo Presenter.
- Lo que está en la grabación y en ninguna otra fuente puede ser un saludo o una frase del cantante; lo que está en la web y no se
  canta puede ser un aviso o una tablatura. La transcripción también se equivoca: sirve para comparar, no se copia a ciegas.
- **Otra letra es otra canción.** Si la referencia que pasaron tiene una letra distinta, se guarda como canción nueva con su propia
  referencia, y no pisa la que está. Así cada cantante elige su versión.
- A definir en el diseño: cuánto tiene que cambiar para ser otra versión (repetir un coro no alcanza), cómo se nombra y se distingue
  en el catálogo, y cómo se lee y se envía la letra a Renuevo Presenter.

## Tono recomendado: lo que sigue

La tarea 013 lo deja andando con la melodía cantada en Registro vocal o cargada a mano.

- **Modo Escucha:** guardar también la melodía de la grabación (`source: 'recording'` en `song_melodies`), para no tener que cantarla.
- **Revisar los límites** después de unos dos meses de respuestas: La (A3) y Re agudo (D5) son el punto de partida, de estudios y guías de otras iglesias, no de esta.

## Elegir qué instrumentos escuchar

Pedido de Misael, 2026-12-24. **Sigue después del mapa desde la grabación**, que hace falta para que la banda toque a tiempo.

- Cada persona elige qué suena (piano, pad, bajo, batería, metrónomo) y a qué volumen.
- Propuesta, a confirmar con Misael: que toque la banda de la app, con muestras propias o libres. Cambia de tono y de tempo sin
  perder calidad y no guarda ninguna grabación. Las pistas separadas de un video se usan solo para analizar y se borran.
- Con grabaciones propias de la iglesia sí se podrían usar las pistas reales.
- Cuidar el gasto del celular: medir cada instrumento que se suma, como se hizo con el pad.
- El cajón y el shaker son la tarea 012 (`docs/duet/tareas/012-percusion-cajon-y-shaker.md`). El bajo espera los multitracks que va a pasar Misael (2026-12-26).

**Rumbo general:** herramientas propias y gratuitas para la iglesia, de a un paso, en la línea de Playback, ChartBuilder y ProPresenter
(esta última, con Renuevo Presenter).

## Dónde quedamos (2026-12-29)

- **En producción:** Registro vocal (011), cajón y shaker (012), tono recomendado (013), «¿Cómo cantó la gente?» también sin tono (014) y el dominio `music.elrenuevo.ar`.
- **Canciones de este fin de semana:** las 8 del sábado 26 y del domingo 27 tienen acordes, tiempos y letra pintada. Faltaba que cada director confirmara su tono.
- **Se retoma el lunes 28.** Propuesta, a confirmar con Misael: sacar la melodía de las grabaciones, empezando con 5 canciones sin guardar nada hasta que las apruebe; y después el ingreso con Google, porque los permisos de la base están abiertos.
- **Canciones, retomadas el 2026-12-29 por pedido de Misael:** 88 listas de 192. Ese día se hicieron dos, probadas en la app publicada y
  sin que nadie las haya escuchado todavía:
  - [«Alaba»](https://music.elrenuevo.ar/cantar?cancion=cfbc5dd0-260f-4f12-8366-d109f1d412e2) (Evan Craft). A escuchar: el Am donde Cifra Club pone C y las repeticiones del final.
  - [«Resucitó»](https://music.elrenuevo.ar/cantar?cancion=d293a2bd-7734-41c5-9fa6-6647a8e3ccdf) (Miel San Marcos). A escuchar: el pre-coro, donde el segundo acorde entra medio pulso antes.
- **Sigue «Milagroso (Abres Camino) + Alaba a Dios»:** los instrumentos ya están separados. Falta transcribir la voz, que se cortó por falta
  de memoria (necesita unos 4 o 5 GB libres), y todo lo que viene después. Luego: «Él Es Digno», «Vives En Mí», «Quién Más» y «Te Doy Gloria».
- **Dónde está el trabajo de las canciones:** herramientas y pasos en `C:\Users\pmpel\.claude\mapa-canciones\` (`siguientes.md`); copia de la carpeta de
  trabajo en `C:\Users\pmpel\respaldos\renuevo-music\trabajo-mapa-2026-12-29\`. No van al repositorio.
- **Espera a Misael:**
  - Sus observaciones de la percusión, y los multitracks para el bajo.
  - La letra de «Digno eres tú», dos frases de «Tu Sangre» y 9 renglones que se pintan parejos porque no se pudieron medir: «Clamo a Cristo», «Danzando», «Hossana», «Como David» y «Cantaremos De Tu Amor».
  - Unas 40 pistas que copian los golpes de la banda: se rehacen según lo que diga de las del domingo.
- **Sin probar en celulares reales,** sobre todo iPhone: Registro vocal, percusión y tono recomendado.
- **Lo llevan otras sesiones:** Renuevo Presenter y el sitio de la iglesia.
