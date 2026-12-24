# QA manual contra producción

La secuencia autoritativa está en [`$renuevo-production-qa`](../.agents/skills/renuevo-production-qa/SKILL.md). Invocarla después de un despliegue autorizado para validar `https://renuevo-music.vercel.app` mediante un navegador real.

Cada ejecución usa un único identificador UTC `QA_AUTOMATION_<timestamp>`, con timestamp `YYYYMMDDTHHMMSSZ`, en todos los perfiles y canciones creados.

Para las preferencias por perfil, crear `<identificador> Perfil director`, registrarlo en el inventario y renombrarlo a `<identificador> Perfil editado`, actualizando ese registro. Crear y registrar inmediatamente `<identificador> Perfil alterno`: son dos perfiles QA distintos con el mismo identificador. En la canción nueva, confirmar que «Crear canción nueva» oculta el buscador del catálogo, pegar y comprobar la persistencia de un enlace de YouTube, y guardar tono y comentario personal distintos para cada perfil. Al alternarlos, cada uno debe recuperar solamente sus propios valores.

## Reglas de seguridad

- Interactuar solo con la UI visible del navegador.
- No usar Playwright, Selenium, consola de desarrollo, API directa ni acceso directo a Supabase.
- No ejecutar en paralelo.
- Eliminar únicamente elementos cuyo texto visible contenga exactamente el identificador de la ejecución.
- Intentar y verificar la limpieza incluso cuando falle un caso funcional.
- En el caso 8, eliminar primero el perfil director/editado inventariado y verificar su ausencia por nombre completo; después eliminar y verificar del mismo modo `<identificador> Perfil alterno`. Solo entonces buscar el identificador global. Si el renombrado falla o se interrumpe antes de confirmarlo, probar los dos nombres registrados (`<identificador> Perfil editado` y `<identificador> Perfil director` como fallback); tocar solo coincidencias con el identificador exacto.

## Cantar con el piano

Con el sonido encendido, en `/cantar`, sin guardar tiempos de canciones reales: lo de «Guardar para todos» no se puede borrar desde la UI, salvo borrando la canción. Para probarlo, usar la canción QA de la ejecución, con acordes cargados.

- Inicio muestra «Cantar con el piano», con «En prueba», debajo del próximo servicio, y abre el selector.
- Al empezar se escucha el tono, la cuenta 3, 2, 1 y el piano; la marca pasa de línea a tiempo y la lista la sigue.
- Tocar otra línea, dos veces seguidas: suena una sola vez, desde esa línea.
- «Me queda alto», «Me queda bajo», «Más lento» y «Más rápido» se escuchan en el compás siguiente y se ven arriba.
- «Parar», «Atrás», bloquear el celular y una llamada cortan todo, y después se puede empezar de nuevo.
- Los volúmenes siguen iguales al volver a abrir. En «Sonido» se ve el crédito del piano.
- En la canción QA, «Corregir tiempos» guarda y otra persona lo ve al abrirla. En un servicio, el tono y el historial no cambian.

## Resultados

- `PASS`: casos ejecutados correctos y limpieza verificada.
- `FAIL`: existe un fallo funcional, pero la limpieza fue verificada.
- `FAIL-CLEANUP`: no se pudo completar o verificar la limpieza; tiene prioridad.
- `BLOCKED`: no es seguro iniciar o continuar sin afectar datos ajenos.

Conservar el reporte Markdown como evidencia. Si hay residuos, escalar de inmediato el identificador exacto, tipo de dato, texto visible, última URL y pasos de limpieza pendientes. Retirar esos datos solo desde la UI y no cerrar el incidente hasta verificar su ausencia en el listado correspondiente.
