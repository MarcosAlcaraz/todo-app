# Tasks: mobile-foundation

- [x] 1.1 Contratos de auth en @todo/shared
  - **Change:** mobile-foundation
  - **Spec:** `openspec/changes/mobile-foundation/specs/mobile-foundation.md`
  - **Spec wave slice:** n/a
  - **Stories:** US M1.1, US M1.2
  - **Acceptance:** M1.1.1, M1.2.1
  - **Owner profile:** backend
  - **Dependencies:** none
  - **Definition of done:** `AuthUser`, `MeResponse`, `TokenRequest`, `TokenPairResponse`, `RefreshRequest` exportados desde `packages/shared`; la API tipa `/auth/token` y `/auth/refresh` con `TokenPairResponse` sin cambiar el JSON; las pruebas de auth de la API siguen verdes.
  - **Verification gate:** cmd:corepack pnpm --filter @todo/shared build && corepack pnpm exec vitest run --project api apps/api/test/auth
  - **mockup_ref:** n/a

- [x] 1.2 Esqueleto Expo en apps/mobile dentro del monorepo
  - **Change:** mobile-foundation
  - **Spec:** `openspec/changes/mobile-foundation/specs/mobile-foundation.md`
  - **Spec wave slice:** n/a
  - **Stories:** US M1.3
  - **Acceptance:** M1.3.2
  - **Owner profile:** frontend
  - **Dependencies:** 1.1
  - **Definition of done:** `apps/mobile` (Expo SDK 58, Expo Router, TS estricto) instala con `pnpm install --frozen-lockfile`, `typecheck` pasa, ESLint la cubre y `expo export --platform android` genera el bundle.
  - **Verification gate:** cmd:corepack pnpm --filter @todo/mobile typecheck && corepack pnpm --filter @todo/mobile export:android
  - **mockup_ref:** n/a

- [x] 1.3 Cliente API con bearer y refresh de vuelo único
  - **Change:** mobile-foundation
  - **Spec:** `openspec/changes/mobile-foundation/specs/mobile-foundation.md`
  - **Spec wave slice:** n/a
  - **Stories:** US M1.2
  - **Acceptance:** M1.2.1, M1.2.2
  - **Owner profile:** frontend
  - **Dependencies:** 1.2
  - **Definition of done:** `src/lib/api.ts` añade el bearer, renueva una sola vez ante 401 `unauthorized` aunque haya llamadas simultáneas, no renueva ante `invalid_credentials`, y si la renovación falla borra los tokens y avisa; `ApiError(status, code)`.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project mobile src/lib/api.test.ts
  - **mockup_ref:** n/a

- [x] 1.4 Sesión: login, restaurar, logout y cambio de contraseña
  - **Change:** mobile-foundation
  - **Spec:** `openspec/changes/mobile-foundation/specs/mobile-foundation.md`
  - **Spec wave slice:** n/a
  - **Stories:** US M1.1, US M1.2
  - **Acceptance:** M1.1.1, M1.1.2, M1.1.3, M1.2.3, M1.2.4
  - **Owner profile:** frontend
  - **Dependencies:** 1.3
  - **Definition of done:** `src/lib/session.ts`: login guarda tokens solo si `/auth/token` y `/me` responden; restore usa los tokens guardados; logout borra local aunque la red falle; changePassword llama a la API y limpia `mustChangePassword`.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project mobile src/lib/session.test.ts
  - **mockup_ref:** n/a

- [x] 1.5 Pantallas e i18n (login, cambio de contraseña, inicio)
  - **Change:** mobile-foundation
  - **Spec:** `openspec/changes/mobile-foundation/specs/mobile-foundation.md`
  - **Spec wave slice:** n/a
  - **Stories:** US M1.1, US M1.2
  - **Acceptance:** M1.1.2, M1.2.4
  - **Owner profile:** frontend
  - **Dependencies:** 1.4
  - **Definition of done:** Rutas `login`, `change-password` e `index` con `SessionProvider` y redirecciones según sesión y `mustChangePassword`; textos solo desde `src/i18n/{es,en}.json` con las mismas claves (prueba de paridad); el bundle Android se genera.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project mobile src/i18n && corepack pnpm --filter @todo/mobile typecheck && corepack pnpm --filter @todo/mobile export:android
  - **mockup_ref:** n/a

- [x] 1.6 CI para apps/mobile
  - **Change:** mobile-foundation
  - **Spec:** `openspec/changes/mobile-foundation/specs/mobile-foundation.md`
  - **Spec wave slice:** n/a
  - **Stories:** US M1.3
  - **Acceptance:** M1.3.2
  - **Owner profile:** fullstack
  - **Dependencies:** 1.5
  - **Definition of done:** El job `check` de CI ejecuta lint, build (typecheck de mobile), Vitest (proyecto mobile) y el job `mobile` genera el bundle Android con `expo export`.
  - **Verification gate:** cmd:corepack pnpm lint && corepack pnpm build && corepack pnpm test
  - **mockup_ref:** n/a

- [x] 1.7 APK firmado compilado con Docker
  - **Change:** mobile-foundation
  - **Spec:** `openspec/changes/mobile-foundation/specs/mobile-foundation.md`
  - **Spec wave slice:** n/a
  - **Stories:** US M1.3
  - **Acceptance:** M1.3.1
  - **Owner profile:** fullstack
  - **Dependencies:** 1.5
  - **Definition of done:** `docker/android/Dockerfile` (JDK 17, Android SDK, Node 22) y `scripts/build-apk.sh` generan `dist/mobile/todo-<versión>.apk` firmado con una clave en `~/.config/todo-app/android/` (creada la primera vez, nunca en el repo); `apksigner verify` lo acepta.
  - **Verification gate:** cmd:bash scripts/build-apk.sh && ls dist/mobile/*.apk
  - **mockup_ref:** n/a


- [x] 1.8 Elegir servidor antes del login (sin URL incrustada) y publicación en Releases
  - **Change:** mobile-foundation
  - **Spec:** `openspec/changes/mobile-foundation/specs/mobile-foundation.md`
  - **Spec wave slice:** n/a
  - **Stories:** US M1.0, US M1.3
  - **Acceptance:** M1.0.1, M1.0.2, M1.0.3, M1.0.4, M1.0.5, M1.3.3
  - **Owner profile:** frontend
  - **Dependencies:** 1.5, 1.7
  - **Definition of done:** `src/lib/server.ts` normaliza y valida con `/api/v1/health` (incluye timeout y servidor ajeno); el cliente API lee el servidor en cada llamada y falla con `no_server` sin él; pantalla `server` con aviso para `http://`; «Cambiar servidor» en login y sin conexión; `app.config.ts` sin URL; `scripts/publish-apk-release.sh --check` rechaza publicar fuera de `main` limpio.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project mobile src/lib/server.test.ts src/lib/api.test.ts && corepack pnpm --filter @todo/mobile typecheck
  - **mockup_ref:** n/a
