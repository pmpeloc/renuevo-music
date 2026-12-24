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

## Canciones en 6/8 en «Cantar con el piano»

Encontrado el 2026-12-23 al cargar los tempos. **Sigue después de la tarea 011.** El metrónomo acentúa de a 4 pulsos, y «Tu Sangre», por
ejemplo, va en 6/8. Los tiempos de cada acorde se pueden corregir, pero los acentos no.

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

## Dónde quedamos (2026-12-24)

- **En producción:** «Cantar con el piano» con la entrada corta, y el botón «Enviar a Renuevo Music» que ya no corta las canciones
  largas. Quien lo tenía guardado tiene que borrarlo y arrastrarlo de nuevo desde «Completar acordes».
- **Acordes traídos completos de Cifra Club, todos «Sin revisar»:** «Hay Libertad», «Los muros caeran», «Algo Esta Pasando», «Glorioso
  Día», «Toda Lengua y Toda Nación», «Abre Mis Ojos» y «Al Que Esta Sentado en el Trono».
- **Se dejaron los acordes que tenían:** «Poderoso (ver. actual)», porque Cifra Club trae notas de guitarra sueltas, y «El Poderoso de
  Israel», porque trae otra letra.
- **Sigue:** que Misael pruebe de oído en el celular; la tarea 011 en Duet, que al llegar se revisa contra `src/lib/sing/arrange.ts` y
  trae una migración; los avisos al importar; y después, de a tandas chicas y con su OK, las 112 canciones sin acordes.
