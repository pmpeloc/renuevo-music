# Informe 009 — Motor para sacar el tono cantando

**Rama:** `duet/009-motor-del-tono` desde `main` (`b72e115`). Hecho por Claude Duet el 2026-12-23 en una computadora en la nube,
con Node 26.15.1. **Estado: PENDIENTE DE REVISIÓN POR CLAUDE CODE.** No se mergeó a `main` y no se tocó Vercel, Supabase ni
producción.

## Resultado corto

- Las Tareas 1 a 4 del plan están programadas, sin dependencias nuevas. Los nombres y tipos de «Produces» son los del plan.
- `npm ci`, `npm test` (546/546; 484 en `main`), `npm run lint`, `npx tsc --noEmit` y `npm run build` en verde.
- Con melodías completas que no se usaron para ajustar: **130 de 136 en primer lugar, 135 de 136 entre las 3 opciones**. Con
  solo 15 segundos cantados baja a 38 y 57 de 62.
- En 382 grabaciones de laboratorio, «el más probable» salió 137 veces y **ninguna equivocada**. En una prueba más dura, sin
  audio, sí hubo casos equivocados: están en «Cuándo puede dar por seguro un tono equivocado».
- **Todas las voces son sintéticas. No se probó con ninguna voz real, ni en un navegador, ni en un celular.**

## Commits de la rama

| Commit | Mensaje |
| :- | :- |
| `486357a` | `feat: detectar las notas cantadas` |
| `3ea4189` | `feat: sacar el tono y recomendar uno cómodo` |
| `87b606e` | `feat: acordes para confirmar el tono de oído` |
| `2f05764` | `feat: grabar la voz y reproducirla con acordes` |
| (este) | `docs: informe de la tarea 009 de Duet` |

En las Tareas 1, 3 y 4 los tests se vieron fallar antes de escribir el código. **En la Tarea 2 no quedó registrada esa corrida**:
los tests y el código se fueron escribiendo juntos mientras se ajustaba el cálculo.

## Para mirar primero

1. **En un iPhone:** grabar, tocar «Listo» y escuchar. Tiene que salir por el parlante y a buen volumen, también con el
   interruptor en silencio. El código apaga el micrófono y cierra su contexto antes de devolver lo grabado.
2. **Una llamada y el bloqueo en medio de la grabación**, en iPhone y Android: tiene que avisar `interrupted` una vez.
3. **Voces reales del equipo.** Los umbrales de `SURE` en `src/lib/voice/key.ts` se eligieron con voces de mentira.
4. **El service worker y `voice-worklet.js`:** ver «Dudas».

## Aciertos medidos

La voz de laboratorio es otra que la de los tests: vocales, consonantes, notas que llegan desde abajo, vibrato, eco y ruido, cada
melodía en un tono y una altura al azar. Las melodías son 29 canciones tradicionales de dominio público, escritas de memoria. Con 13 se
ajustó el cálculo, y las otras 16 no se miraron hasta el final. Nada de esto está en el repo.

«Cuidada», «normal» y «aficionada» se desvían en cada nota unos 0,10, 0,20 y 0,32 semitonos. La aficionada, además, se corre de a
poco y se desliza de una nota a otra.

**Las 16 que no se usaron para ajustar, completas (hasta 75 s):**

| Voz | Analizadas | 1.ª | Entre 3 | «El más probable» | …equivocado | Pidió cantar de nuevo |
| :- | :- | :- | :- | :- | :- | :- |
| Cuidada | 16 | 16 | 16 | 11 | 0 | 0 |
| Normal (tres veces) | 47 | 45 | 47 | 25 | 0 | 1 |
| Aficionada | 10 | 8 | 9 | 1 | 0 | 6 |
| Con ruido | 16 | 16 | 16 | 9 | 0 | 0 |
| De lejos, con eco | 15 | 14 | 15 | 10 | 0 | 1 |
| Pareja, 40 centésimas arriba | 16 | 15 | 16 | 5 | 0 | 0 |
| Corriéndose medio semitono | 16 | 16 | 16 | 9 | 0 | 0 |

**Las demás medidas, también con audio:**

| Qué | Analizadas | 1.ª | Entre 3 | «El más probable» | …equivocado |
| :- | :- | :- | :- | :- | :- |
| Las 13 usadas para ajustar, mismas siete voces | 86 | 85 | 85 | 34 | 0 |
| Las 16 reservadas, solo los primeros 15 s | 62 | 38 | 57 | 3 | 0 |
| De cuatro acordes, inventadas al azar, en mayor | 42 | 30 | 42 | 6 | 0 |
| De cuatro acordes, inventadas al azar, en menor | 19 | 14 | 18 | 2 | 0 |
| Las de cuatro acordes, con los acordes cargados | 37 | 35 | 37 | 22 | 0 |

La última fila es optimista: esas melodías se inventaron a partir de los mismos acordes.

**En cuáles falló:**

- **«La casa del sol naciente»**, cuatro veces: la da en mayor en lugar de menor, con el mismo nombre de nota. La correcta quedó segunda.
- **«Ojos negros»** y **«Korobéiniki»** con la voz aficionada. En la primera la opción correcta no quedó entre las 3.
- **«Frère Jacques»**, de las usadas para ajustar, con la voz aficionada, corrida un semitono. Tampoco quedó entre las 3.
- **Las de cuatro acordes:** casi siempre las confunde con su relativa (Am por C) o con una tonalidad vecina.
- **Con 15 segundos:** la voz aficionada acierta 5 de 15 en primer lugar y 10 de 15 entre las 3. Las demás, 33 de 47 y 47 de 47.

**Notas:** entre 96 y 97 % del tiempo cantado queda en la nota correcta, sin saltos de octava (8 melodías, 6 condiciones).

**La más grave y la más aguda:** distintas de lo cantado en 37 de 222, casi siempre por un semitono y como mucho por 3. Parte es
de la medición: para comparar no se contaron las notas de menos de 0,35 s, y el motor sí suma las cortas.

**Velocidad:** 90 s de audio se analizan en unos 0,7 s en la nube. En un celular va a tardar más; no se midió.

## Cuándo puede dar por seguro un tono equivocado

Se probó aparte, sin audio, con miles de listas de notas desafinadas al azar:

| Caso | Dice «el más probable» | …equivocado |
| :- | :- | :- |
| Conocidas, voz cuidada / más floja | 35 % / 6 % | 0 |
| Cuatro acordes en mayor | 15 % | 0 de 500 |
| **Cuatro acordes en menor, sin acordes cargados** | 9 % | **6 de 500** |
| Cuatro acordes en menor, con acordes cargados | 47 % | 1 de 500 |
| **Sube una cuarta en la mitad de la canción** | 3 % | **16 de unas 630** |
| Sube medio tono o un tono en la mitad | 0 % | 0 |
| Notas al azar, hablar, solo tres notas distintas | 0 % | 0 |

- En menor, casi siempre dice la **relativa mayor**. Son los mismos acordes, así que quien escucha tampoco lo va a notar fácil.
- Si la canción cambia de tono no hay una respuesta correcta. Con la cuarta, las dos partes comparten casi todas las notas.
- Subir `SURE.score` de 0,97 a 0,985 baja esos casos a 3 y 9, pero «el más probable» sale la mitad de las veces en las conocidas
  (35 % a 16 %). Es un solo número. Quedó en 0,97; con voces reales conviene revisarlo.
- **El oído separa menos entre tonos vecinos** (G, D y C) y entre relativos: los acordes que los acompañan se repiten. Una melodía
  en G coincide más en G que en D o en C, pero en los otros no suena disparatada.

## Cómo quedó

- `src/lib/voice/notes.ts`: de muestras a notas, afinación y corrimiento. También `heldNote`, `noteName` y `parseNote`.
- `src/lib/voice/key.ts`: qué tan esperable es lo cantado en cada tono, por las notas, los finales de frase y la última nota.
- `src/lib/voice/advice.ts`: la recomendación.
- `src/lib/voice/backing.ts`: los acordes debajo de la grabación y los de «Probar en F».
- `src/lib/voice/recorder.ts`, `src/lib/voice/player.ts` y `public/voice-worklet.js`: micrófono y parlante.

## Decisiones

- **Sin librería.** No hizo falta para llegar a estos números, así que no se comparó con ninguna.
- **`clear` pide más que un puntaje alto:** al menos 5 notas distintas, que caigan parejo sobre las teclas, no estar justo entre dos
  tonos, y que gane el mismo tono sin mirar los finales y en cada mitad por separado. Por eso con voces flojas casi no sale.
- **Dos funciones de más en `notes.ts`, para la 010.** `listenInParts` da lo mismo que `listen` y suelta la pantalla cada unos
  30 ms. **La pantalla tiene que usar esa**, porque `listen` la traba. `voiceMeter` cuenta la voz clara en vivo, y nunca promete más de lo que
  después se encuentra.
- **El desempate por los tonos del equipo** (D, B, A, C, E, G) no está programado: nunca hay dos tonos a la misma distancia en los que
  entre. Un test recorre todos los casos.
- **`practice` con acordes de otro modo** (la canción en menor y el tono en mayor) usa los comunes del tono: no se pueden transponer.
  De los acordes cargados suenan tres notas y el bajo, sin séptimas ni agregados.
- **La grabación se empareja en volumen al reproducirla.** Se graba sin volumen automático y puede quedar bajita. Los acordes van
  al 40 % de ese volumen. Nadie los escuchó todavía.
- **`interrupted` también sale si no puede arrancar** con permiso y micrófono: ocupado por otra app, o sin internet la primera vez.
  El plan no tiene otro nombre para eso.
- **Si se corta el sonido mientras reproduce**, por una llamada o el bloqueo, llama a `onEnd`.

## Para la 010

- `startRecorder` nunca falla: avisa por `onProblem` y devuelve un grabador vacío. Si la persona cierra la hoja mientras se le pide
  permiso, hay que llamar a `cancel` en cuanto lo devuelva.
- `play` tiene que llamarse desde un toque. Si el navegador no lo deja sonar, la promesa falla y hay que mostrarlo.
- **La pantalla se puede apagar sola en medio de los 90 s, y eso corta la grabación.** Ya existe `useWakeLock`.
- Con 15 segundos acierta bastante menos que con la canción completa: conviene que el texto invite a cantar la estrofa y el coro.

## Comandos

Con Node 26.15.1:

| Comando | Resultado |
| :- | :- |
| `npm ci` | 0 vulnerabilidades |
| `npm test` | 546/546, 30 s. Unos 17 s son los 12 tonos de `voice-key.test.mjs` |
| `npm run lint` | Sin errores ni avisos |
| `npx tsc --noEmit` | Sin errores |
| `npm run build` | Compiló, 18 páginas. Valores de prueba y claves VAPID descartables, sin secretos |

Además, **romper a propósito** `advice`, `backing`, `recorder` y `player` de 34 formas: las pruebas cazaron 32. Las otras dos
son chequeos repetidos, que otra línea ya cubre. Con `notes` y `key` no se hizo.

## Lo que no se pudo probar

- **Voces reales**, afinadas o no, con guitarra o banda de fondo.
- **iPhone, Android y cualquier navegador.** El micrófono, el parlante y el hilo del sonido se probaron con un navegador de mentira.
- **Cómo suenan los acordes**, y si se distinguen los tonos de oído.
- **Cuánto tarda en un celular.**

## Dudas

- **El service worker guardaría `voice-worklet.js`.** El plan pide que no guarde nada nuevo si se agregan archivos para el análisis.
  Este es el del micrófono, que el plan sí nombra, y tiene código, no audio. Pero la regla general de `public/sw.js` guarda todo lo que sale
  bien de este dominio, así que lo va a guardar la primera vez que se use. No se tocó `sw.js`. A favor de dejarlo: después permite grabar sin
  internet. Si no se quiere, alcanza con `if (url.pathname === '/voice-worklet.js') return;` antes de esa regla.
- **El corrimiento** (`drift`) detecta a quien se va de a poco. Un salto justo de un semitono en la mitad no se ve ahí, sino en que las
  dos mitades no coinciden: no pide cantar de nuevo, pero tampoco lo da por seguro.

## Para el cierre

- No hay migración ni paso previo al despliegue. La app publicada no cambia: ninguna pantalla usa esto.
- **`docs/architecture.md` no se tocó.** El plan lo deja para las Tareas 5 y 7, y describe lo que la app usa.
- Le toca a Claude Code: la tabla de `docs/duet/README.md`, que no se tocó, y las pruebas con navegador y celulares.
- El repo no tiene `progress.md`, `CLAUDE.md` ni `AGENTS.md`, así que no hubo nada que actualizar ahí.
