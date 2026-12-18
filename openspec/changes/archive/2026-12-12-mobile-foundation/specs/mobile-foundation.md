# Spec: mobile-foundation (change mobile-foundation)

Cubre US M1.0 a M1.3. Decisiones: ADR-001, ADR-003 y `design.md`.

## Requirement: elegir el servidor
- Sin servidor guardado, la app muestra la pantalla de servidor; no existe un servidor por defecto.
- La entrada se normaliza: `https://` si no hay esquema, sin `/` final ni `/api/v1`; solo `http`/`https`, sin
  usuario ni contraseña en la URL.
- Se valida con `GET <servidor>/api/v1/health` (timeout 8 s): solo `200` con `{"status":"ok"}` es válido. Los
  motivos de rechazo son `empty`, `invalidUrl`, `unreachable` y `notTodo`, con texto en es/en.
- Con `http://` la app muestra un aviso de conexión sin cifrar en la pantalla de servidor y en el login.
- «Cambiar servidor» cierra la sesión (revocándola en el servidor si se puede), borra tokens y servidor, y
  vuelve a la pantalla de servidor.

## Requirement: inicio de sesión con tokens
- La app envía `POST /api/v1/auth/token` con `{ username, password }` al servidor elegido y guarda
  `accessToken` y `refreshToken` en `expo-secure-store`; luego obtiene el usuario con `GET /api/v1/me`.
- Errores `invalid_credentials`, `account_disabled`, `too_many_attempts`, `invalid_input` y cualquier otro se
  muestran con textos de `src/i18n/{es,en}.json`; no se guarda nada si falla.
- Al abrir la app con servidor y tokens guardados se valida la sesión con `GET /api/v1/me`.

## Requirement: renovación y cierre
- Toda llamada autenticada lleva `Authorization: Bearer <accessToken>`.
- Un 401 con `error: unauthorized` (no `invalid_credentials`) dispara como máximo una renovación
  (`POST /api/v1/auth/refresh`) compartida por las llamadas simultáneas; si tiene éxito se repite la llamada.
- Si la renovación falla, se borran los tokens y la app vuelve a `login`. Un error de red no borra nada.
- `logout` llama a `POST /api/v1/auth/logout` y borra los tokens locales pase lo que pase.

## Requirement: contraseña temporal
- Con `mustChangePassword: true` la app solo permite la pantalla de cambio de contraseña
  (`POST /api/v1/auth/change-password`), y al terminar continúa al inicio.

## Requirement: compilación y publicación
- `bash scripts/build-apk.sh` produce un APK de release firmado en `dist/mobile/`, con la clave fuera del
  repo, sin servidor incrustado y con solo el permiso `INTERNET`.
- `bash scripts/build-apk.sh --release` publica `mobile-v<versión>` en GitHub Releases con el APK y su
  SHA-256, y se niega antes de compilar si no está en `main` limpio igual a `origin/main` o si el tag existe.
- CI ejecuta lint, typecheck, Vitest y `expo export --platform android` para `apps/mobile`.
