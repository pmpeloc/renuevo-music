# Pendientes

Pedidos anotados, todavía sin diseño. Cada uno se diseña y se aprueba con Misael antes de programarlo.

## Letra y acordes desde un audio propio

Pedido de Misael, 2026-12-23. Para canciones creadas por el equipo, que no están en ninguna web. **Sigue después del anterior**, que
ya resuelve cómo grabar y enviar el audio.

- Se envía un audio y devuelve la letra con los acordes ubicados.
- El resultado entra al editor de `/acordes` como «sin revisar», para corregirlo antes de guardar.

A definir en el diseño:

- Con qué se transcribe la letra y con qué se detectan los acordes, cuánto cuesta por canción y qué tan bien anda con grabaciones de
  ensayo. Probarlo con dos o tres canciones reales antes de elegir.
- Cómo se ubica cada acorde sobre su sílaba, a partir de los tiempos de cada palabra.
- Dónde se procesa y cuánto tiempo se guarda el audio.

## Las notas del teclado de la introducción, desde la grabación

Pedido de Misael, 2026-12-24: en la introducción del video el teclado hace una melodía, y la app toca solo los acordes. **Sigue después de
las canciones de prueba.** Probarlo primero con «¿A Quién Iré?»: separar el teclado, pasarlo a notas y revisar cuántas salen bien.

## Avisos y saludos que entran como letra al importar

Encontrado el 2026-12-23: 56 de las 77 canciones traían saludos, tablaturas, avisos («CORO X2») o acordes sueltos como si fueran
letra. Hay que limpiarlas a mano. **Va antes de cargar los acordes de las 112 canciones que faltan**, para que no vuelva a pasar.

- Al importar, señalar los renglones sin acordes que no parecen letra y ofrecer sacarlos. Nunca sacarlos sin preguntar.

## Cuánto dura cada acorde en «Cantar con el piano»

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

## Elegir qué instrumentos escuchar

Pedido de Misael, 2026-12-24. **Sigue después del mapa desde la grabación**, que hace falta para que la banda toque a tiempo.

- Cada persona elige qué suena (piano, pad, bajo, batería, metrónomo) y a qué volumen.
- Propuesta, a confirmar con Misael: que toque la banda de la app, con muestras propias o libres. Cambia de tono y de tempo sin
  perder calidad y no guarda ninguna grabación. Las pistas separadas de un video se usan solo para analizar y se borran.
- Con grabaciones propias de la iglesia sí se podrían usar las pistas reales.
- Cuidar el gasto del celular: medir cada instrumento que se suma, como se hizo con el pad.

**Rumbo general:** herramientas propias y gratuitas para la iglesia, de a un paso, en la línea de Playback, ChartBuilder y ProPresenter
(esta última, con Renuevo Presenter).

## Acordes en versión simple o completa

Pedido de Misael, 2026-12-24, para músicos novatos. **Sigue después del mapa desde la grabación.**

- Al ver los acordes, elegir entre «Versión simple» y «Versión completa» (todos los que trae Cifra Club).
- A definir en el diseño: qué se simplifica (por ejemplo F#m7 → F#m, F#/A# → F#), si la elección queda por persona y si también
  cambia lo que toca «Cantar con el piano».

## Dónde quedamos (2026-12-24)

- **En producción:** «Cantar con el piano», y el botón «Enviar a Renuevo Music» que ya no corta las canciones
  largas. Quien lo tenía guardado tiene que borrarlo y arrastrarlo de nuevo desde «Completar acordes».
- **Acordes traídos completos de Cifra Club, todos «Sin revisar»:** «Hay Libertad», «Los muros caeran», «Algo Esta Pasando», «Glorioso
  Día», «Toda Lengua y Toda Nación», «Abre Mis Ojos» y «Al Que Esta Sentado en el Trono».
- **Se dejaron los acordes que tenían:** «Poderoso (ver. actual)», porque Cifra Club trae notas de guitarra sueltas, y «El Poderoso de
  Israel», porque trae otra letra.
- **Sigue:** que Misael pruebe de oído en el celular; la tarea 011 en Duet, que al llegar se revisa contra `src/lib/sing/arrange.ts` y
  trae una migración; los avisos al importar; y después, de a tandas chicas y con su OK, las 112 canciones sin acordes.
