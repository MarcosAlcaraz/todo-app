# Design — mvp-welcome

## Contexto

`mvp-auth` ya creó la columna `users.welcome_dismissed_at` (timestamptz, nula) y la web tiene
`AuthProvider` (`useAuth`), `RequireAuth` y la ruta `/` (`TaskListHome`). Este change no necesita
migración: solo expone el estado, añade el endpoint para descartar la bienvenida y la pantalla.

Decisión de producto ya aprobada (propuesta aprobada, supuesto de handoff): el estado se guarda en el
usuario en la base de datos, no en el navegador; el enlace es `https://github.com/MarcosAlcaraz/todo-app`.

## Contrato de API (`/api/v1`)

- `PublicUser` (respuestas de `/auth/register`, `/auth/login`, `/me`, `/auth/session`) añade
  `welcomeDismissed: boolean` (`welcome_dismissed_at IS NOT NULL`). Campo aditivo, compatible.
- `POST /me/welcome/dismiss` — requiere `authenticate` (cookie web o Bearer). Fija
  `welcome_dismissed_at = now()` solo si es nulo (idempotente) y responde `200 { user }` con el
  usuario actualizado. Sin sesión ⇒ 401. Origin permitido por el hook existente (A-016).

Archivos backend: `apps/api/src/modules/auth/service.ts` (`toPublicUser`), `repository.ts`
(`dismissWelcome`), `routes.ts` (ruta). Se mantiene en el módulo `auth` porque es un atributo de la
cuenta y evita un módulo nuevo para una sola ruta.

## Web

- `ApiUser` gana `welcomeDismissed`; `api.dismissWelcome()` hace `POST /me/welcome/dismiss`.
- `features/welcome/Welcome.tsx`: pantalla con título, texto "proyecto de Fernando Alcaraz", enlace
  `<a href="https://github.com/MarcosAlcaraz/todo-app" target="_blank" rel="noopener noreferrer">` y botón
  **Continuar** (`data-testid="welcome"`). Al pulsar: `api.dismissWelcome()` y `setUser(user)` del
  contexto; si falla, muestra el error genérico y no avanza.
- `features/welcome/RequireWelcomeSeen.tsx`: ruta de layout dentro de `RequireAuth`; si
  `user.welcomeDismissed` es `false` renderiza `<Welcome />` en lugar del `<Outlet />`. Así la
  bienvenida aparece tras registrarse (la navegación a `/` ya existe) y también si el usuario cerró
  la pestaña antes de continuar, sin rutas nuevas ni estado en el navegador.
- Todo texto en `src/i18n/{es,en}.json` bajo `welcome.*` (ADR-007).

## Pruebas

- API (Vitest, base real): `apps/api/test/welcome.test.ts`.
- Web (Vitest + Testing Library): `apps/web/src/features/welcome/welcome.test.tsx`.
- E2E (Playwright): `e2e/web/welcome.spec.ts` cubre AC-60.1.1 y AC-60.1.2 (incluye logout y segundo
  contexto de navegador con login).

## Riesgos

- Los tests de auth existentes comparan el usuario con `toMatchObject`/igualdad; si alguno compara con
  igualdad estricta debe actualizarse con el campo nuevo (parte de la task 1.1).
- WebKit no guarda la cookie `Secure` sobre http; el e2e de segundo navegador (login) corre solo en
  Chromium, igual que el e2e de registro.
