# It's Done - ToDo

App de tareas multiusuario y autoalojada, al estilo de Microsoft To Do: instálala en tu propio servidor y tus
listas viven ahí, no en la nube de otro. Incluye una web instalable (PWA), una app Android nativa y un panel de
administración. Hecha por **Fernando Alcaraz**, con licencia MIT.

Si te sirve, dale una ⭐ al repo.

## Funciones

- Apariencia sobria y configurable: tema claro, oscuro o del sistema y seis colores de acento, en la web, el panel y
  la app (cada dispositivo recuerda su elección). Tipografía Inter incluida, sin cargar fuentes de terceros.
- Cuentas con usuario y contraseña (registro abierto, protegible con Cloudflare Turnstile) y panel de administración
  separado: usuarios, roles, bloqueo, restablecer contraseñas y respaldos.
- Listas, tareas, subtareas, etiquetas con colores y estrella (importante).
- Planificación: fecha con hora opcional, fecha de inicio, «Algún día», prioridad P1–P4 y tareas que se repiten
  (cada N días, semanas con días concretos, meses o años).
- Listas con color, progreso, sublistas (un nivel), archivo y listas reutilizables que se reinician de un toque.
- Etiquetas administrables: renombrar, cambiar color, reordenar y fusionar.
- «Deshacer» al completar o borrar una tarea.
- Entrada para capturar rápido y procesarla de una en una; vistas Hoy, Próximas (7 días) y Completadas que cruzan
  todas las listas.
- Orden libre arrastrando, y agrupación por etiqueta, estrella, prioridad o fecha sin perder ese orden.
- Completadas en un grupo plegable al final.
- Recordatorios con notificaciones push en la web (PWA instalable): a hora fija o relativos a la fecha (se mueven con
  ella), «Posponer 10 min» desde la notificación, recordatorio por defecto y número de tareas de hoy en el icono.
- App Android: eliges tu servidor al abrirla, como en otras apps autoalojadas; listas, tareas, subtareas, estrella,
  etiquetas, planificación, Entrada, Hoy/Próximas/Completadas, sublistas y archivo, enfoque, copia de seguridad, sesiones abiertas, deshacer, búsqueda y recordatorios con notificaciones del propio teléfono (sin Firebase).
- Temporizador de enfoque (rondas y descansos), ligado a una tarea si quieres, con tu tiempo de enfoque del día y la
  semana.
- Copia de seguridad: exporta tu cuenta (JSON para restaurar, CSV para hojas de cálculo) e impórtala en cualquier
  servidor.
- Sesiones abiertas: ve en qué dispositivos está tu cuenta y ciérralos a distancia.
- Textos de los usuarios cifrados en la base de datos y respaldos diarios cifrados.
- Español e inglés.

## Instala tu propia instancia

Necesitas un equipo con Docker (con Compose) y `openssl`. No hace falta ninguna cuenta externa.

```bash
git clone https://github.com/MarcosAlcaraz/todo-app.git && cd todo-app
bash scripts/setup-env.sh                                  # crea .env con secretos aleatorios y claves VAPID
docker compose -f docker-compose.prod.yml up -d --build    # construye y levanta todo
```

1. **`setup-env.sh`** crea `.env` a partir de `.env.example` y genera `POSTGRES_PASSWORD`, `SESSION_SECRET`,
   `TOKEN_SECRET`, `DATA_ENCRYPTION_KEY`, `BACKUP_ENCRYPTION_KEY`, `ADMIN_PASSWORD` y las claves VAPID. Nunca pisa
   un valor que ya tengas: puedes volver a correrlo.
2. **`docker compose up`** deja la app en <http://localhost> y el panel de administración en
   <http://admin.localhost>; `GET http://localhost/api/v1/health` responde `{"status":"ok"}`. Solo el proxy publica
   un puerto: si el 80 está ocupado, pon `HTTP_PORT=8081` en `.env` y
   `PUBLIC_ORIGINS=http://localhost:8081,http://admin.localhost:8081`.
3. **Entra al panel** con el usuario `admin` y la contraseña de `ADMIN_PASSWORD` en `.env` (cámbiala al entrar).
4. **Guarda una copia de `.env` fuera del servidor**, sobre todo `BACKUP_ENCRYPTION_KEY` y `DATA_ENCRYPTION_KEY`:
   sin ellas no se pueden leer los datos ni restaurar los respaldos.

Variables principales de `.env` (todas documentadas en [`.env.example`](.env.example)):

| Variable | Para qué |
|---|---|
| `SITE_ADDRESS`, `ADMIN_ADDRESS` | Direcciones que sirve el proxy (web y panel). Por defecto `http://localhost` y `http://admin.localhost`. |
| `PUBLIC_ORIGINS` | Orígenes desde los que el navegador puede escribir con la cookie de sesión (las direcciones públicas, con `https://` si hay TLS). |
| `HTTP_PORT`, `HTTP_BIND` | Puerto e interfaz del host donde escucha el proxy (por defecto `0.0.0.0:80`). |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Captcha de Cloudflare en el registro (opcional). |
| `CLOUDFLARE_TUNNEL_TOKEN` | Túnel de Cloudflare dentro del compose (opcional). |
| `VAPID_SUBJECT` | Contacto para las notificaciones push (`mailto:tu@correo` o una URL tuya). |

### Respaldos

El servicio `backup` guarda cada día a las 03:00 (UTC) un volcado de PostgreSQL comprimido y cifrado en el volumen
`backups` y conserva los últimos 10. Desde el panel (pestaña **Respaldos**) puedes ver las copias, respaldar en el
momento y restaurar una: hay que escribir su identificador para confirmar, y antes de restaurar se guarda una copia
previa (`prerestore-…`, se conservan 3). La restauración ocurre en una sola transacción: si algo falla, la base
queda como estaba. También por línea de comandos:

```bash
docker compose -f docker-compose.prod.yml run --rm backup once     # respaldar ahora
docker compose -f docker-compose.prod.yml run --rm --entrypoint restore-backup.sh backup /backups/todo-AAAAMMDD-HHMMSS.sql.gz.enc
```

El volumen `backups` está en el mismo disco que la base: copia de vez en cuando su contenido a otro lugar.

### Actualizar

```bash
git pull --ff-only && docker compose -f docker-compose.prod.yml up -d --build
```

La API aplica las migraciones de la base al arrancar. Logs: `docker compose -f docker-compose.prod.yml logs -f`
(rotan a 10 MB × 3).

## Publícala en internet con Cloudflare

Opcional: sirve para usar la app fuera de casa sin abrir puertos en tu router. Cloudflare termina el TLS y el
túnel llega al proxy de la app. En los ejemplos, `tareas.example.com` es la web y `tareas-admin.example.com` el
panel: usa un subdominio de **un solo nivel** para el panel (no `admin.tareas.example.com`), porque el certificado
gratuito de Cloudflare cubre `*.example.com` pero no `*.tareas.example.com`.

1. **Crear el túnel**, con una de estas dos opciones:
   - **Túnel dentro del compose**: Cloudflare Zero Trust → Networks → Tunnels → _Create a tunnel_ (tipo
     _Cloudflared_). Copia el token a `CLOUDFLARE_TUNNEL_TOKEN` en `.env` y en _Public Hostnames_ agrega los dos
     hostnames con servicio `HTTP` y URL `proxy:8080`. El servicio `cloudflared` arranca solo cuando hay token.
   - **Túnel que ya tienes en el host** (gestionado con `config.yml`): agrega los dos hostnames a su `ingress` con
     `service: http://localhost:80` (o tu `HTTP_PORT`), crea el DNS con
     `cloudflared tunnel route dns <túnel> <hostname>` y reinicia `cloudflared`. Deja `CLOUDFLARE_TUNNEL_TOKEN`
     vacío.

   En ambos casos puedes poner `HTTP_BIND=127.0.0.1` en `.env` para que la app no quede expuesta en tu red local.
2. **Direcciones** en `.env`: `SITE_ADDRESS=http://tareas.example.com`,
   `ADMIN_ADDRESS=http://tareas-admin.example.com` y
   `PUBLIC_ORIGINS=https://tareas.example.com,https://tareas-admin.example.com`. Con orígenes `https://` la cookie de
   sesión sale con `Secure`; puedes forzarlo con `COOKIE_SECURE=true` o `false`.
3. **Configurar Turnstile** (captcha del registro): Cloudflare → Turnstile → _Add widget_ para tu dominio. Copia la
   _site key_ a `TURNSTILE_SITE_KEY` y la _secret key_ a `TURNSTILE_SECRET_KEY`. La site key se incorpora al
   construir la web, así que vuelve a levantar con `--build`.
4. **Configurar Access** (solo el panel): Zero Trust → Access → Applications → _Self-hosted_ con el dominio del panel
   y una política _Allow_ solo para tu correo. Es una capa previa al login propio del panel.
5. **Configurar WAF**: en el dominio → Security → WAF, activa las reglas administradas y una regla de _rate limiting_
   sobre `/api/v1/auth/` (por ejemplo 10 peticiones por minuto por IP). Activa también _Bot Fight Mode_.
6. **Levantar y comprobar**: `docker compose -f docker-compose.prod.yml up -d --build` y
   `curl https://tareas.example.com/api/v1/health`.

## App Android

Descarga el APK de la última versión en [Releases](https://github.com/MarcosAlcaraz/todo-app/releases) (archivo
`todo-<versión>.apk`, con su SHA-256), ábrelo en el teléfono y permite instalar apps de esa fuente. No está en
tiendas.

Al abrirla por primera vez te pide la **dirección de tu servidor** (por ejemplo `tareas.example.com`): la app
comprueba que responde `GET /api/v1/health` antes de mostrar el inicio de sesión. Puedes cambiar de servidor desde la
pantalla de inicio de sesión o desde «Cuenta». Acepta `http://` para servidores de tu red local, avisando de que la
conexión no va cifrada. Las cuentas se crean desde la web.

En la app puedes crear, renombrar y borrar listas (mantén pulsada una lista para ver sus opciones); agregar, completar,
marcar con estrella y buscar tareas; y en el detalle de cada tarea editar título y notas, manejar subtareas, asignar o
crear etiquetas, moverla a otra lista y ponerle un recordatorio.

Los recordatorios son notificaciones locales: la app lee los recordatorios pendientes de tu servidor (también los que
pones desde la web) y los programa en el teléfono al abrirla, al volver a ella y en segundo plano aproximadamente cada
hora. No usa Firebase ni ningún servicio de Google. Android puede retrasar unos minutos un aviso para ahorrar batería.
Cada aviso tiene «Posponer 10 min», y en «Cuenta» eliges un recordatorio por defecto para las tareas con fecha y si el
icono muestra cuántas tareas hay para hoy.

Cada vez que abres la app (como mucho cada 15 minutos) consulta los Releases de este repositorio en GitHub y, si hay
una versión nueva, muestra junto a «Cuenta» un pequeño botón con una flecha que abre el Release para descargar el APK
(no envía datos tuyos). Sigue visible hasta que instalas esa versión. Puedes desactivarlo en «Cuenta». Reordenar tareas, cambiar la agrupación de una lista y editar o borrar
etiquetas se hacen desde la web.

### Compilar tu propio APK

```bash
bash scripts/build-apk.sh          # → dist/mobile/todo-<versión>.apk, firmado con tu propia clave
```

- Solo necesita Docker: la imagen `docker/android/Dockerfile` trae JDK 17, Android SDK y Node 22. La primera vez
  descarga varios GB (quedan en volúmenes `todo-android-*`); después tarda unos minutos.
- La clave de firma se crea la primera vez en `~/.config/todo-app/android/`, fuera del repo. **Respáldala**: un APK
  firmado con otra clave no puede actualizar la app ya instalada.
- Un APK que compilas tú no puede instalarse encima del de Releases (otra firma): desinstala antes.
- Si mantienes un fork, compila con `MOBILE_UPDATES_REPO=tu-usuario/tu-repo` para que el aviso de versión nueva mire tus
  Releases, o con `MOBILE_UPDATES_REPO=` (vacío) para desactivarlo.
- Mantenedores: `bash scripts/build-apk.sh --release` (desde `main` al día, con la `version` de
  `apps/mobile/package.json` nueva) publica el release `mobile-v<versión>` con el APK y su SHA-256.

## Desarrollo

Requisitos: Node.js 22 (`.nvmrc`), pnpm (versión en `packageManager`; `corepack enable`) y Docker.

```bash
pnpm install          # dependencias de todo el monorepo
pnpm dev              # PostgreSQL en Docker + API :3000, web :5183 y admin :5174
                      # (valores de desarrollo en apps/api/dev.env; no son secretos)
pnpm lint             # ESLint + Prettier
pnpm build            # compila shared, api, web, admin y revisa tipos de mobile
pnpm test             # Vitest (api, shared, web, admin, mobile)
pnpm exec playwright install && pnpm e2e   # pruebas end-to-end
bash scripts/ci-local.sh                   # lo mismo que GitHub Actions, en contenedores aislados (solo commits de confianza)
```

App Android: `pnpm --filter @todo/mobile start` (Expo), `pnpm --filter @todo/mobile typecheck` y
`pnpm --filter @todo/mobile export:android` (bundle JS, lo mismo que corre CI).

| Carpeta | Contenido |
|---|---|
| `apps/api` | API REST (Fastify 5, PostgreSQL 16 con Drizzle), bajo `/api/v1` |
| `apps/web` | Web PWA (React + Vite) |
| `apps/admin` | Panel de administración (React + Vite) |
| `apps/mobile` | App Android (React Native + Expo) |
| `packages/shared` | Contratos y tipos compartidos por la API y los clientes |
| `docker/`, `docker-compose.prod.yml` | Proxy Caddy, respaldos, cloudflared opcional e imagen de compilación Android |

Arquitectura: [docs/architecture.md](docs/architecture.md). Decisiones: [docs/adrs/](docs/adrs/). Cambios
especificados con OpenSpec: [openspec/changes/](openspec/changes/).

## Licencia

[MIT](LICENSE)
