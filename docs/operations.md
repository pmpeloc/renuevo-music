# Operación y despliegue

## Variables de entorno

Configurar estas variables en `.env.local` y en Vercel:

| Variable | Uso |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | URL pública del proyecto Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Acceso anónimo desde el cliente |
| `SUPABASE_SERVICE_ROLE_KEY` | Operaciones privilegiadas de rutas servidor |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Suscripción Web Push del navegador |
| `VAPID_PRIVATE_KEY` | Firma de notificaciones en el servidor |
| `VAPID_SUBJECT` | Contacto VAPID, por ejemplo `mailto:equipo@example.com` |
| `YOUTUBE_API_KEY` | Búsqueda de referencias en YouTube |

No versionar valores reales.

## Base de datos

Para una base nueva, ejecutar `supabase/schema.sql` una vez. Después, aplicar los archivos de `supabase/migrations/*.sql` en orden lexicográfico/cronológico mediante el canal de migraciones establecido para el proyecto. Registrar cada aplicación y no volver a usar `schema.sql` como migración sobre una base existente.

La migración `20260717000000_song_delete_cascade.sql` alinea las claves foráneas de canciones con `ON DELETE CASCADE`. Verificar primero en un entorno no productivo. Antes de aplicarla en producción, obtener autorización explícita y confirmar que existe un respaldo recuperable.

La migración `20261224000000_song_tempo.sql` solo agrega la tabla `song_tempo`. Va antes de desplegar `/cantar`: sin ella la pantalla anda con el tempo estimado, pero no deja corregir los tiempos.

La migración `20261226000000_voice_range.sql` solo agrega: tres columnas en `profiles` y la tabla `key_attempts`. Va antes de desplegar `/registro-vocal`: sin ella se puede sacar el tono cantando, pero no se guarda «Mi voz» ni queda registro de las pruebas. Necesita `musical_keys()`, de `20261223000000_song_charts.sql`.

La migración `20261226120000_song_melodies.sql` solo agrega las tablas `song_melodies` y `song_answers`. Va antes de desplegar el tono recomendado: sin ella no aparecen ni la recomendación, ni «La voz de la iglesia», ni «¿Cómo cantó la gente?», y lo demás anda igual. También necesita `musical_keys()`. Aplicada en producción el 2026-12-26.

## Carga de acordes desde La Cuerda

`scripts/importar-lacuerda.mjs` busca en La Cuerda las canciones que todavía no tienen acordes. Usa `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`. El informe va fuera del repo y no lleva letra.

```powershell
# Solo informa: no escribe en la base
node --env-file=.env.local scripts/importar-lacuerda.mjs --informe ../acordes-lacuerda.json
# Además guarda lo encontrado, como «Sin revisar»
node --env-file=.env.local scripts/importar-lacuerda.mjs --informe ../acordes-lacuerda.json --guardar
```

Espera 5 segundos entre pedidos, así que tarda. Si se corta, se vuelve a correr con el mismo `--informe` y sigue desde ahí. Se detiene solo ante el primer rechazo de La Cuerda, si falla un guardado o con tres errores seguidos. `--guardar` escribe en la base que indiquen las variables: contra producción, pedir antes autorización explícita. No reemplaza acordes que ya existan.

## Modo Escucha

La app (`/escuchar`) deja el audio o el link en `listen_jobs`, y una computadora con Windows lo procesa: baja el audio, separa la voz, escribe la letra y saca tono, tempo y acordes. La canción entra al catálogo «sin revisar». El audio se borra de Supabase y de la computadora apenas termina; si algo falla, queda para reintentar.

La migración `20261225000000_listen_jobs.sql` va antes de desplegar `/escuchar`. Solo agrega la tabla `listen_jobs` y el espacio privado `escucha`. Sus permisos están abiertos, como los demás, hasta que se sume el ingreso con Google: con la clave pública de la app se puede leer un audio mientras espera.

Instalar, una sola vez (hacen falta `uv` y `ffmpeg`):

```powershell
uv venv -p 3.12 "$env:LOCALAPPDATA\renuevo-escucha\venv"
uv pip install -p "$env:LOCALAPPDATA\renuevo-escucha\venv\Scripts\python.exe" -r scripts/escucha/requisitos.txt --extra-index-url https://download.pytorch.org/whl/cpu
```

Abrir sin ventana: `scripts/escucha/segundo-plano.vbs`. Con un acceso directo a ese archivo en la carpeta de inicio (`shell:startup`), arranca con Windows. Atiende los pedidos de a uno y deja lo que va haciendo en `%LOCALAPPDATA%\renuevo-escucha\registro.txt`. Para verlo en vivo está `scripts/escucha/Modo Escucha.cmd`; no pueden estar los dos a la vez. Se puede cortar en cualquier momento: lo que quedó a medias sigue al volver a abrirlo.

Para cerrarlo cuando está sin ventana:

```powershell
Stop-Process -Id (Get-NetTCPConnection -LocalPort 47615 -State Listen).OwningProcess
```

Medido el 2026-12-25 contra canciones revisadas a mano: el acorde coincide el 84 % del tiempo; el tono sale exacto en 38 de 51 y en otras 8 da su relativo. Con un ensayo grabado en el celular puede salir peor. Con tres videos en vivo de los jóvenes, el mismo día: sin bajista ni partitura, los acordes se sacaron bien donde sonaba el teclado, y la letra salió con muchos huecos por el público y las voces juntas. Si no suena ningún instrumento, el tono sale de la voz (exacto o relativo en 19 de 30 canciones de prueba) y los acordes son una propuesta que combina con la melodía: coinciden con los originales solo el 27 % del tiempo, porque una melodía admite varios acompañamientos. Siempre se corrige antes de cantarla.

## Verificación local

Node 26 (`.nvmrc` y `engines` en `package.json`: `>=26 <27`).

```powershell
npm install
npm run lint
npm run build
```

El build necesita las variables públicas válidas para inicializar el cliente Supabase y valores VAPID con formato válido.

## Despliegue

`vercel.json` declara Next.js, `npm install`, `next build`, salida `.next` y encabezados sin caché para `/sw.js`. El service worker es propio (`public/sw.js`, registrado por `ServiceWorkerRegister`); no hay plugin PWA. El flujo normal despliega la revisión integrada a `main` mediante la integración Git de Vercel. Aplicar primero las migraciones compatibles y recién después desplegar la aplicación que depende de ellas.

## Dominio

Desde el 2026-12-26 la app está en `https://music.elrenuevo.ar`. El dominio está en el proyecto `renuevo-music` de Vercel, y en Cloudflare hay un `CNAME` de `music` al destino que da Vercel, en «DNS only».

El dominio anterior, `renuevo-music.vercel.app`, **no se borra**: `next.config.ts` manda sus pantallas al nuevo con la misma dirección.

- **`/api/*` no se redirige.** Renuevo Presenter le pide ahí la lista del servicio y no sigue redirecciones. Recién cuando use el dominio nuevo, y esa versión esté instalada en el templo, se puede sumar.
- **`/offline`, `/sw.js` y los archivos tampoco:** los usa quien todavía tiene instalada la app anterior.
- **Es temporal (307) a propósito:** una permanente queda guardada en cada navegador y no se puede deshacer.
- El perfil elegido, los ajustes, la app instalada y los avisos son de cada dominio: cada persona los rehace una vez. Los datos de la base son los mismos.

`tests/domain-move.test.mjs` cuida qué se redirige y qué no.

## Comprobaciones posteriores

- Abrir `https://music.elrenuevo.ar` sin sesión previa.
- Confirmar que `https://renuevo-music.vercel.app/cantar` lleva al dominio nuevo, y que `/api/presenter/servicios` responde 200 en los dos.
- Confirmar que el selector de perfiles carga.
- Confirmar navegación a Inicio y Canciones.
- Ejecutar `$renuevo-production-qa`.
- Confirmar que el reporte no termina en `FAIL-CLEANUP`.
