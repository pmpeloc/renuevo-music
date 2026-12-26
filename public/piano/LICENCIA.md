# Piano

Salamander Grand Piano V3, de Alexander Holm. Licencia Creative Commons Atribución 3.0 (https://creativecommons.org/licenses/by/3.0/).
Origen: https://github.com/sfzinstruments/SalamanderGrandPiano. Estas 10 notas, en MP3, salen de https://tonejs.github.io/audio/salamander/.
La licencia pide nombrar al autor: la app lo muestra en el panel «Sonido».
`Ds` es Re sostenido y `Fs`, Fa sostenido: el nombre del archivo es la nota y la octava.

Las muestras `pad-*` y `fondo-*` son propias: las graba `scripts/generate-pad.mjs`. Las `organo-*`, `scripts/generate-organ.mjs`. El número es la nota, en midi.

# Percusión

`percusion.bin` son 93 golpes en MP3, uno detrás del otro; `src/lib/sing/golpes.json` dice dónde empieza y termina cada uno. Recortados y elegidos para la app.

- Cajón: Gogodze Phu Vol. I, de Karoryfer Samples. CC0 1.0 (https://creativecommons.org/publicdomain/zero/1.0/). Origen: https://github.com/sfzinstruments/karoryfer.gogodze-phu-vol-i
- Shaker: World Percussion, de FreePats. CC0 1.0. Origen: https://github.com/freepats/world-percussion
- Los ritmos (`src/lib/sing/frases.json`): Groove MIDI Dataset, de Google. Creative Commons Atribución 4.0 (https://creativecommons.org/licenses/by/4.0/). Origen: https://magenta.tensorflow.org/datasets/groove. Elegidos, recortados y adaptados al cajón y al shaker.

La licencia de los ritmos pide nombrar al autor y decir que se cambiaron: la app lo muestra en el panel «Sonido». Las otras dos no lo piden; se nombran igual.
