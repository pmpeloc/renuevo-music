# Modo Ensayo: «Banda del video»

Aprobado por Misael el 2027-01-02 (maqueta en celular y PC, separar en su Colab, guardar en Supabase, publicar).

**Para qué:** que el ensayo sea fiel a la canción. Cada uno saca su instrumento, o la voz, y toca o canta encima de la banda real.

**Qué se ve**
- Selector «Banda del video» | «Teclado y cajón» antes de empezar. En el celular se esconde mientras suena y queda en Ajustes > Sonido; en PC está siempre al costado. Se recuerda por persona.
- Seis botones: Voz, Batería, Bajo, Guitarra, Teclado, Otros. Tocar uno lo saca o lo trae. Volumen de cada uno en Sonido (celular) o al costado (PC).
- El tono y los BPM de siempre siguen abajo. «Teclado y cajón» queda igual que hoy.
- Una canción sin pistas muestra solo «Teclado y cajón», sin selector.

**Cómo**
- Un archivo por canción (`.pistas`): encabezado, índice por segundo y las seis pistas en Opus, intercaladas de a 20 ms. Se baja por partes y queda guardado en el celular.
- Las seis suman exactamente la canción: lo que ninguna reclama va a «Otros».
- Un motor nuevo con la misma forma que el de `engine/engine.ts`: lo usan el mismo `feeder.ts`, el mismo Worker y la misma salida (`engine-worklet.js`).
- El tono se cambia una sola vez, sobre la mezcla sin batería. La batería no cambia. En el tono original y a la velocidad original no se procesa nada.
- La letra y los acordes siguen el reloj del sonido, con los segundos medidos en el video.
- Si falta internet, pausa y sigue: nunca se corren los instrumentos.

**Alternativas descartadas**
- Seis `<audio>` a la vez: se corren entre sí y el volumen no anda en iPhone.
- Un archivo por tono: multiplica el espacio, y el plan actual no alcanza.
- Cambiar el tono de cada pista: seis veces el gasto, y es lo que más se notaba como «waw waw».

**No entra:** pistas de las otras canciones, grabar, ni repetir un tramo.

**Se da por bueno cuando:** pasa toda la suite; en un celular lento simulado no hay cortes; arranca en 3 s con 4G simulado; letra y sonido no se separan más de 50 ms.
