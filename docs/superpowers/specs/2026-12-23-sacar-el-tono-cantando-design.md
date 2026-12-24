# Sacar el tono cantando

**Estado:** aprobado por Misael el 23/12/2026. Ese mismo día, después de probarlo con su voz, **los pasos 2 y 3 se reemplazaron** por
`2026-12-23-cantar-con-el-piano-design.md`.
Lo marcado con **[propuesta]** lo decidió Claude Code.

## Para qué

Casi todos dependen de Rodrigo para saber en qué tono cantan, y muchas veces se resuelve sobre la hora del culto. Los que lo sacan
solos tienen un teclado en su casa. El resto no tiene cómo: de 398 canciones cargadas en servicios, 241 quedaron sin tono.

Con esto, quien dirige canta en su casa, con la voz sola, y sale con el tono puesto en la lista y con la seguridad de que le queda cómodo.

**Funciona si** alguien que no toca ningún instrumento carga su tono días antes, solo, y en el ensayo no hay que cambiarlo.
**Fracasa si** da un tono equivocado con seguridad: es peor que no tener ninguno.

## Lo que decidió Misael

- El audio no se sube: la app escucha y saca el tono en el celular.
- Recomienda ajustar el tono según la voz de quien canta.
- El rango de voz se guarda en la base (23/12/2026): son dos notas, no audio. Reemplaza, para este dato, lo de no guardar datos personales
  nuevos hasta el ingreso con Google.
- Se publica primero en prueba, para que la use el equipo, y se ajusta con esos usos.
- La app propone opciones y la persona elige de oído, oyendo los acordes (enfoque B).

## Fuera de esta entrega

- Letra y acordes desde un audio: es el pedido siguiente.
- Analizar un archivo, un video de YouTube o la banda completa. Solo la voz de una persona, por el micrófono.
- Afinador, corrección de afinación y puntajes. La app no opina sobre cómo canta nadie.
- Guardar o compartir grabaciones.
- Recordatorios de «falta el tono».

## Enfoques

1. **A. Automático:** canta y la app dice el tono. Es el más rápido, pero quien no toca no puede darse cuenta de un error.
2. **B. Escucha y se confirma de oído (elegido por Misael).** Un paso más, de unos segundos, y el error se descubre en casa.
3. **C. Sin escuchar:** la app toca los acordes y la persona sube o baja hasta estar cómoda. No falla, pero solo sirve para las canciones con
   acordes y no mide la voz. Queda como reemplazo si la prueba de precisión sale mal; de acá se toma «Probar en F».

## Cómo funciona

### Dónde se abre

- En «Agregar canción» y «Editar canción» de un servicio, un botón «Sacar el tono cantando» arriba del selector «Tono». Al terminar, el
  tono queda elegido en ese selector; se guarda con el botón de siempre, así que historial, lista y aviso a los demás no cambian.
- «Comienza en» no se toca. **[propuesta]**
- En una canción del servicio sin tono, la fila dice «Sin tono» donde va la etiqueta del tono. En el celular, tocar la fila abre la edición, como hoy; en la
  tabla de la compu, donde hoy hay una raya, «Sin tono» es un botón que la abre. **[propuesta]**
- No está en «Tocar» ni en el catálogo. **[propuesta]**

### Los pasos

```
1. Cantá                    2. Elegí                     3. Ajustá
Cantá la estrofa y el       ¿Cuál acompaña bien?         Cantaste en G.
coro, sin música.           ▶ G  el más probable         Las notas altas te quedan justas.
                            ▶ D                          Te quedaría más cómodo en F.
      ● 0:24                ▶ C
[ Listo ]                   [ Ninguno ]                  [ ▶ Probar en F ]
                            [ Cantar de nuevo ]          [ Usar F ]  [ Dejar G ]
```

**1. Cantá.** Se pide la estrofa y el coro seguidos, porque las notas más bajas suelen estar en la estrofa y las más altas en el coro: con el
coro solo, la app podría bajar el tono y dejar la estrofa imposible. **[propuesta]** Antes de pedir el micrófono dice «Se analiza en tu celular. Tu voz no se guarda ni se envía». Muestra el tiempo y que está
escuchando. Se puede tocar «Listo» cuando hay 10 segundos de voz clara; se corta sola a los 90. **[propuesta]**

**2. Elegí.** Hasta tres tonos, ordenados. «El más probable» se muestra solo si le saca ventaja clara al segundo. Al tocar uno se oye
la propia grabación con acordes de ese tono por debajo. Esos acordes los arma la app siguiendo las notas que cantó, solo con los básicos de
cada tono: los cifrados no dicen cuánto dura cada acorde, así que los de la canción no se pueden poner a tiempo. Si la persona cantó un poco arriba o abajo de la afinación normal, los acordes se
corren igual para que no choquen. «Ninguno» ofrece cantar de nuevo o elegir a mano en el selector. No se puede elegir sin haber oído
al menos uno. **[propuesta]**

**3. Ajustá.** Compara la nota más grave y la más aguda de lo que cantó con el rango de esa persona:

- Si entra cómodo: «Te queda bien en G», y se usa ese.
- Si no: propone el tono más cercano en el que entra, hasta 6 semitonos para arriba o para abajo. «Probar en F» toca acordes en F, en vuelta, para
  cantar encima: los primeros de la canción si ya están cargados, o una progresión básica.
- Si hay dos tonos igual de cómodos, propone el que el equipo ya usa más. Hoy son D, B, A, C, E y G (123 de 157 usos con tono). Nunca
  cambia comodidad por facilidad para los instrumentos. **[propuesta]**
- Lo que dice vale para lo que cantó. Si cantó solo una parte, el texto lo aclara: «en lo que cantaste».
- Si no entra en ninguno: lo dice, y propone el que menos se pasa, cuidando primero las notas altas.
- Sin rango guardado: ofrece «Medir mi voz», y también «Usar G» sin medir nada.

La recomendación nunca se aplica sola.

### Medir la voz

- Una vez por persona, un minuto: «Cantá la nota más grave que te sale cómoda» y «la más aguda que te sale cómoda, sin forzar». Cada nota se sostiene
  2 segundos y se puede repetir. **[propuesta]**
- Se guarda en el perfil, en la base: nota más grave y más aguda, como texto (por ejemplo `A2` y `E4`), y cuándo se midió. Sirve desde cualquier
  dispositivo. Hasta el ingreso con Google queda con los mismos permisos abiertos que el resto del perfil.
- En Perfil, una tarjeta «Mi voz» muestra las dos notas, con «Medir de nuevo» y «Borrar».
- Se usa el rango del dueño de la lista donde está la canción, no el de quien tiene el celular. Si esa persona no lo midió, es como no tener rango, y no se
  ofrece medir la voz de otro.

### Cuando algo no sale

| Qué pasa | Qué se ve |
| :- | :- |
| No dio permiso al micrófono, o no hay micrófono | Cómo habilitarlo, y elegir a mano |
| No se oyó voz clara, o fue muy corta | «No te escuchamos bien. Probá en un lugar más silencioso», y cantar de nuevo |
| Se fue corriendo de tono mientras cantaba | «Empezaste en un tono y terminaste en otro. Probá de nuevo con una parte más corta» |
| Entró una llamada, se bloqueó el celular o cambió de app | Se corta, se descarta lo grabado y vuelve al paso 1 |
| Sin internet | Anda igual: el análisis no usa la red. Guardar necesita conexión, como hoy |

Al cerrar la hoja, en cualquier paso, se apaga el micrófono, se corta el sonido y se descarta la grabación.

## Cómo está hecho

- **Sin servidor propio y sin costo por uso.** El análisis se hace todo con lo que trae el navegador (micrófono y Web Audio).
- El micrófono se pide sin cancelación de eco, reducción de ruido ni volumen automático: deforman la voz cantada.
- **Análisis, en módulos sin pantalla ni micrófono,** que reciben muestras y devuelven un resultado, así se prueban con archivos:
  notas cantadas → afinación general → cuánto dura cada nota → parecido con cada uno de los 24 tonos → hasta tres opciones con su puntaje.
- Si la canción ya tiene acordes, solo se ofrecen tonos de su mismo modo, mayor o menor: con otro modo, `displayKey` no transporta y en
  «Tocar» se vería el tono original. Sin acordes, se consideran los 24. **[propuesta]**
- Los acordes se sintetizan en el momento, sin archivos de audio.
- Una migración: las dos notas y la fecha en `profiles`, y la tabla de intentos de la prueba.
- La grabación vive en la memoria. No va a `localStorage`, a la caché, a los registros ni a la red.
- Tonos y transporte salen de `src/lib/chords.ts` y `MUSICAL_KEYS`.

## Orden de trabajo

1. **Maqueta** a 360 px, para que la apruebe Misael: `docs/duet/maquetas/tono-cantando.html`.
2. **Análisis y sonido,** ajustados al principio con melodías sintéticas y con lo que haya de audios reales: los que mande el equipo y, si
   Misael baja alguna transmisión propia, fragmentos donde la voz se oye casi sola. El tono de esas canciones sale de la lista de ese servicio.
3. **Publicación en prueba:** una pantalla aparte, «Sacar el tono (en prueba)», con los tres pasos y «Medir mi voz». Se elige la canción y se canta.
   No cambia ninguna lista: muestra el tono y, si la persona quiere, lo carga a mano. Dice «Está en prueba: confirmalo antes del ensayo».
   - Cada intento guarda en la base, **solo como texto**: persona, canción, las notas detectadas con su duración, las opciones, la elegida y la
     versión del análisis. Con eso se puede ajustar y volver a calcular sin tener el audio. La pantalla lo dice: «Guardamos las notas que
     cantaste para mejorar la prueba, no tu voz».
   - El tono real se anota en el momento, con alguien que tenga un teclado al lado: como no hay audio, después no se puede comprobar. Lo más práctico es
     hacerlo en un ensayo: cada uno canta frente al celular y Rodrigo saca el tono.
   - Lo que esta prueba no puede ver son los errores al detectar cada nota: si las notas guardadas no tienen sentido, se pide un audio de ese caso.
4. **Ajuste.** Con al menos 10 intentos con tono confirmado, de 4 personas o más: **el correcto está entre las tres opciones en 9 de cada
   10, es el primero en 7 de cada 10, y quienes no tocan lo eligen de oído en 8 de cada 10.** Si no llega después de ajustar, se habla con Misael para ir a la C.
5. **Integración** en «Agregar canción», «Editar canción» y Perfil. Se quita la pantalla de prueba y se borran los intentos.

Programa Duet los pasos 2, 3 y 5; Claude Code hace la maqueta, la migración con respaldo y OK de Misael, la revisión y el ajuste.

## Cómo se prueba

- Análisis: melodías sintéticas en los 24 tonos, desafinadas parejo, con vibrato, con silencios, con ruido y corriéndose de tono; y los casos de la tabla.
- Recomendación: entra, no entra por arriba, por abajo, por los dos lados y sin rango.
- Que ninguna parte de la grabación salga del celular, solo las notas como texto: se revisan los pedidos de red mientras se usa.
- En celulares reales: permiso, bloqueo en medio de la grabación, y app instalada en iPhone y Android.

## Queda a criterio de quien programa

El método para detectar notas, los umbrales (ajustados con los intentos de la prueba), los márgenes de comodidad y el timbre de los acordes. Una
librería solo si es chica, de licencia libre compatible y mejora la precisión medida.
