# Sacar el tono cantando

**Estado:** esperando la aprobación de Misael.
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
- La app propone opciones y la persona elige de oído, oyendo los acordes (enfoque B).

## Fuera de esta entrega

- Letra y acordes desde un audio: es el pedido siguiente.
- Analizar un archivo, un video de YouTube o la banda completa. Solo la voz de una persona, por el micrófono.
- Afinador, corrección de afinación y puntajes. La app no opina sobre cómo canta nadie.
- Guardar o compartir grabaciones y rangos de voz.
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
coro solo, la app podría bajar el tono y dejar la estrofa imposible. **[propuesta]** Antes de pedir el micrófono dice «Se analiza en tu celular. No se guarda ni se envía». Muestra el tiempo y que está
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
- Si hay dos tonos igual de cómodos, propone el que el equipo ya usa más: G, D, A, E, C y sus relativos menores antes que C#, Ab o Eb. Nunca
  cambia comodidad por facilidad para los instrumentos. **[propuesta]**
- Lo que dice vale para lo que cantó. Si cantó solo una parte, el texto lo aclara: «en lo que cantaste».
- Si no entra en ninguno: lo dice, y propone el que menos se pasa, cuidando primero las notas altas.
- Sin rango guardado: ofrece «Medir mi voz», y también «Usar G» sin medir nada.

La recomendación nunca se aplica sola.

### Medir la voz

- Una vez por persona, un minuto: «Cantá la nota más grave que te sale cómoda» y «la más aguda que te sale cómoda, sin forzar». Cada nota se sostiene
  2 segundos y se puede repetir. **[propuesta]**
- Se guarda solo en ese celular (`localStorage`), por perfil: hasta el ingreso con Google no se guardan datos personales nuevos en
  la base. Si cambia de celular, la repite.
- En Perfil, una tarjeta «Mi voz» muestra las dos notas, con «Medir de nuevo» y «Borrar».
- Se usa el rango del dueño de la lista donde está la canción, no el de quien tiene el celular. Si ese rango no está en el celular, es como no tener
  rango, y no se ofrece medir la voz de otro.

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

- **Sin servidor, sin migración y sin costo por uso.** Todo con lo que trae el navegador (micrófono y Web Audio).
- El micrófono se pide sin cancelación de eco, reducción de ruido ni volumen automático: deforman la voz cantada.
- **Análisis, en módulos sin pantalla ni micrófono,** que reciben muestras y devuelven un resultado, así se prueban con archivos:
  notas cantadas → afinación general → cuánto dura cada nota → parecido con cada uno de los 24 tonos → hasta tres opciones con su puntaje.
- Si la canción ya tiene acordes, solo se ofrecen tonos de su mismo modo, mayor o menor: con otro modo, `displayKey` no transporta y en
  «Tocar» se vería el tono original. Sin acordes, se consideran los 24. **[propuesta]**
- Los acordes se sintetizan en el momento, sin archivos de audio.
- La grabación vive en la memoria. No va a `localStorage`, a la caché, a los registros ni a la red.
- Tonos y transporte salen de `src/lib/chords.ts` y `MUSICAL_KEYS`.

## Orden de trabajo

1. **Prueba de precisión, antes de cualquier pantalla (Claude Code).** Al menos 10 grabaciones reales de 4 personas o más, con voces de varón
   y de mujer, cantando sin música. Rodrigo, o alguien con teclado, dice el tono de cada una. **Se sigue si el tono correcto está entre las tres
   opciones en 9 de cada 10, y primero en 7 de cada 10.** Se mide como va a funcionar: con el modo conocido si la canción tiene acordes.
   **También se prueba el oído:** en una página descartable, 3 personas que no tocan eligen entre las tres opciones de cada grabación, y aciertan 8 de
   cada 10. Sin eso, la B no sirve aunque el análisis ande bien. Si no llega a cualquiera de las dos metas, se vuelve a hablar con Misael para ir a la C. Las grabaciones se
   usan solo para esto, no se versionan y se borran al terminar.
2. **Maqueta** de los tres pasos a 360 px, para que la apruebe Misael.
3. **Análisis y sonido**, con sus tests (Duet).
4. **Pantallas**, según la maqueta (Duet).
5. **Revisión en celulares reales, iPhone incluido** (Claude Code y el equipo), y publicación.

## Cómo se prueba

- Análisis: melodías sintéticas en los 24 tonos, desafinadas parejo, con vibrato, con silencios, con ruido y corriéndose de tono; y los casos de la tabla.
- Recomendación: entra, no entra por arriba, por abajo, por los dos lados y sin rango.
- Que ninguna parte de la grabación salga del celular: se revisan los pedidos de red mientras se usa.
- En celulares reales: permiso, bloqueo en medio de la grabación, y app instalada en iPhone y Android.

## Queda a criterio de quien programa

El método para detectar notas, los umbrales (ajustados con las grabaciones del paso 1), los márgenes de comodidad y el timbre de los acordes. Una
librería solo si es chica, de licencia libre compatible y mejora la precisión medida.
