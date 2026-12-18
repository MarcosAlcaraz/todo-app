# Design: mobile-foundation

Contexto: ADR-001 (monorepo, la app móvil es un `apps/*` más), ADR-002 (API REST `/api/v1`), ADR-003
(móvil: token de acceso opaco de 15 min + refresh rotativo por familia; reutilizar un refresh usado revoca
la sesión). Sin cambios de esquema ni de rutas en la API.

## Piezas

| Pieza | Archivo(s) | Notas |
|---|---|---|
| App | `apps/mobile` (`@todo/mobile`) | Expo SDK 58 (React Native 0.88, React 19.3.0), Expo Router, TypeScript estricto. Solo Android, paquete `io.github.marcosalcaraz.todo`. |
| Servidor | `apps/mobile/src/lib/server.ts`, `app/server.tsx` | `normalizeServerUrl` (https por defecto, quita `/` y `/api/v1`, solo http/https, sin credenciales) y `checkServer` (`GET /api/v1/health` con timeout de 8 s). Se guarda en `expo-secure-store` solo si valida. |
| Configuración | `apps/mobile/app.config.ts` | Sin URL incrustada. `version` sale de `package.json` y `versionCode` = MAJOR·10000 + MINOR·100 + PATCH. Solo permiso `INTERNET`; tráfico `http://` habilitado para servidores de la red local (la app avisa). |
| Cliente API | `apps/mobile/src/lib/api.ts` | `fetch` + `Authorization: Bearer` contra el servidor elegido (`baseUrl()` se lee en cada llamada; sin servidor → `no_server`). Ante 401 `unauthorized` (nunca `invalid_credentials`) renueva una vez con refresh de vuelo único. Errores como `ApiError(status, code)`. |
| Tokens | `apps/mobile/src/lib/token-store.ts`, `secure-token-store.ts` | Interfaz `TokenStore`; Keystore de Android vía `expo-secure-store`, y en memoria para pruebas. |
| Sesión | `apps/mobile/src/lib/session.ts`, `src/session-context.tsx` | Estados `loading`, `noServer`, `offline`, `signedOut`, `signedIn`. Cambiar de servidor revoca la sesión en el anterior (best effort) y lo olvida. |
| UI | `apps/mobile/app/*` | `server`, `login`, `change-password` e `index`, con `Stack.Protected` según el estado. |
| i18n | `apps/mobile/src/i18n/{es,en}.json` | i18next + `expo-localization`; `resolveLocale` de `@todo/shared`. Prueba de paridad de claves. |
| Contrato | `packages/shared` | `AuthUser`, `MeResponse`, `TokenPairResponse`, `TokenRequest`, `RefreshRequest`. |
| APK | `docker/android/`, `scripts/build-apk.sh`, `scripts/publish-apk-release.sh` | JDK 17, Android SDK 37, NDK 27.1, Node 22. `expo prebuild` + `gradlew assembleRelease` (arm64) y firma con `apksigner`. Clave en `~/.config/todo-app/android/` (fuera del repo, creada la primera vez). `--release` comprueba antes de compilar: `main` limpio, `HEAD` = `origin/main` y tag nuevo. |

## Decisiones

- **Mismo repo** (ADR-001): los contratos de `@todo/shared` se comparten sin publicar paquetes.
- **Servidor elegido por el usuario**: el APK es el mismo para cualquier instancia; nada en el binario apunta a
  un servidor concreto.
- **`http://` permitido con aviso**: como otras apps autoalojadas, para instancias en la red local sin TLS.
- **Sin servicios de terceros**: ni EAS Build ni cuenta de Expo; el APK se compila con Docker en la máquina
  de quien lo publica y la clave nunca sale de ella.
- **Pruebas sin emulador**: la lógica (servidor, cliente, sesión) es TypeScript puro probado con Vitest en
  Node; la UI se valida con typecheck y `expo export`.
- **Solo login**: el registro necesita Turnstile, que es un widget web; las cuentas se crean desde la web.

## Testing strategy

Vitest (proyecto `mobile`, entorno node): servidor (normalización, health, timeout, servidor ajeno), cliente
API (bearer, refresh único, sin servidor, errores), sesión (login, restore, logout sin red, cambio de
contraseña) y paridad de catálogos. Typecheck, `pnpm lint` y `expo export --platform android` en CI. El
script del APK se valida compilándolo y verificando la firma y el manifiesto.
