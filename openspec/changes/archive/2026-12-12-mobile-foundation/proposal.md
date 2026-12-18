# mobile-foundation

**Objetivo:** primera versión de la app móvil Android (React Native + Expo) dentro del monorepo, en
`apps/mobile`. Como otras apps autoalojadas, pide primero la dirección del servidor, la valida y después
inicia sesión con tokens (ADR-003). No lleva ningún servidor incrustado. Se compila como APK firmado con
Docker, sin tiendas ni servicios de terceros, y se publica en GitHub Releases.

Fase 1 de 4 del plan móvil: `mobile-foundation` → `mobile-lists-tasks` → `mobile-reminders` (notificaciones
locales) → `mobile-distribution` (aviso de versión nueva).

## User Stories

- **US M1.0 — Elegir el servidor** (Usuario)
  1. Dado que la app se abre por primera vez, cuando no hay servidor guardado, entonces muestra la pantalla
     de servidor antes que el inicio de sesión.
  2. Dado una dirección escrita sin esquema, con `/` final o con `/api/v1` pegado, cuando se valida, entonces
     se normaliza (`https://` por defecto) y se comprueba con `GET /api/v1/health` → `{"status":"ok"}`.
  3. Dado una dirección inválida, un servidor que no responde o uno que no es de esta app, cuando se valida,
     entonces se muestra el motivo en el idioma del usuario y no se guarda nada.
  4. Dado una dirección `http://`, cuando se escribe o se usa, entonces la app avisa que la conexión no va
     cifrada (se permite para servidores de la red local).
  5. Dado un servidor guardado, cuando el usuario pulsa «Cambiar servidor», entonces se cierra la sesión en
     ese servidor y vuelve a la pantalla de servidor.
- **US M1.1 — Iniciar sesión en el teléfono** (Usuario)
  1. Dado un usuario activo del servidor elegido, cuando escribe usuario y contraseña, entonces la app obtiene
     un par de tokens con `POST /api/v1/auth/token`, los guarda en el almacenamiento seguro del teléfono y
     muestra «Hola, <usuario>».
  2. Dado credenciales incorrectas, una cuenta deshabilitada o demasiados intentos, cuando intenta entrar,
     entonces ve el mensaje correspondiente en su idioma (es/en) y no se guarda ningún token.
  3. Dado una sesión guardada, cuando abre la app de nuevo, entonces entra directo.
- **US M1.2 — Mantener y cerrar la sesión** (Usuario)
  1. Dado un token de acceso vencido (15 min), cuando la app recibe 401 `unauthorized`, entonces renueva el
     par con `POST /api/v1/auth/refresh` una sola vez (aunque haya varias llamadas simultáneas) y repite.
  2. Dado un refresh token inválido o revocado, cuando la renovación falla, entonces la app borra los tokens
     y vuelve al inicio de sesión.
  3. Dado una sesión abierta, cuando pulsa «Cerrar sesión», entonces la app llama a `POST /api/v1/auth/logout`
     y borra los tokens del teléfono, aunque la llamada falle.
  4. Dado un usuario con contraseña temporal (`mustChangePassword`), cuando entra, entonces la app le pide
     cambiarla con `POST /api/v1/auth/change-password` antes de continuar.
- **US M1.3 — Compilar y publicar el APK** (Operador)
  1. Dado el repo y Docker, cuando se ejecuta `bash scripts/build-apk.sh`, entonces se construye un APK de
     release firmado con una clave que vive fuera del repo.
  2. Dado CI, cuando se abre un PR, entonces lint, typecheck y las pruebas de `apps/mobile` corren junto al
     resto, y el bundle Android se genera sin errores (`expo export`).
  3. Dado `main` al día y una versión nueva, cuando se ejecuta `bash scripts/build-apk.sh --release`, entonces
     se publica el GitHub Release `mobile-v<versión>` con el APK y su SHA-256.

Fuera de alcance: registro de cuentas (la web lo cubre con Turnstile), listas y tareas (fase 2),
notificaciones (fase 3), iOS y tiendas de aplicaciones.
