# Tasks — mvp-welcome

- [x] 1.1 Estado `welcomeDismissed` en el usuario público y `POST /me/welcome/dismiss`
  - **Change:** mvp-welcome
  - **Spec:** `openspec/changes/mvp-welcome/specs/welcome.md`
  - **Spec wave slice:** n/a
  - **Stories:** US-60.1
  - **Acceptance:** AC-60.1.2
  - **Owner profile:** backend
  - **Dependencies:** none
  - **Definition of done:** `PublicUser` incluye `welcomeDismissed` (R1); `dismissWelcome` en `repository.ts` (solo escribe si es nulo) y ruta `POST /me/welcome/dismiss` con `authenticate` en `routes.ts` (R2); pruebas en `apps/api/test/welcome.test.ts`: usuario nuevo con `welcomeDismissed=false`, dismiss ⇒ 200 y `true`, idempotente (misma fecha en la base), tras logout y nuevo login sigue `true`, sin sesión ⇒ 401; tests de auth existentes actualizados si comparaban el usuario con igualdad estricta.
  - **Verification gate:** cmd:pnpm test --project api
  - **mockup_ref:** n/a

- [x] 1.2 Pantalla de bienvenida y guardia en la web
  - **Change:** mvp-welcome
  - **Spec:** `openspec/changes/mvp-welcome/specs/welcome.md`
  - **Spec wave slice:** n/a
  - **Stories:** US-60.1
  - **Acceptance:** AC-60.1.1
  - **Owner profile:** frontend
  - **Dependencies:** 1.1
  - **Definition of done:** `ApiUser.welcomeDismissed` y `api.dismissWelcome()` en `apps/web/src/api/client.ts`; `features/welcome/Welcome.tsx` (texto de proyecto de Fernando Alcaraz, enlace al repo público con `target="_blank" rel="noopener noreferrer"`, botón Continuar, error genérico si falla) y `RequireWelcomeSeen.tsx` como ruta de layout bajo `RequireAuth` en `App.tsx`; cadenas en `i18n/es.json` y `en.json` (`welcome.*`, catálogos con las mismas claves); pruebas en `apps/web/src/features/welcome/welcome.test.tsx` (usuario con `welcomeDismissed=false` ve texto, enlace y Continuar; Continuar llama al API y muestra la lista; con `true` va directo a la lista).
  - **Verification gate:** cmd:pnpm test --project web
  - **mockup_ref:** n/a

- [ ] 1.3 E2E de la bienvenida única
  - **Change:** mvp-welcome
  - **Spec:** `openspec/changes/mvp-welcome/specs/welcome.md`
  - **Spec wave slice:** n/a
  - **Stories:** US-60.1
  - **Acceptance:** AC-60.1.1, AC-60.1.2
  - **Owner profile:** frontend
  - **Dependencies:** 1.1, 1.2
  - **Definition of done:** `e2e/web/welcome.spec.ts` (misma técnica de registro y Turnstile que `e2e/web/auth.spec.ts`): AC-60.1.1 registra un usuario y ve la bienvenida con el texto, el enlace `https://github.com/MarcosAlcaraz/todo-app` y Continuar; AC-60.1.2 presiona Continuar, ve la lista, cierra sesión (la web aún no tiene botón: `POST /api/v1/auth/logout` con `page.request` y cabecera `Origin` de la web), entra de nuevo por `/login` y, en un contexto de navegador nuevo, vuelve a entrar sin ver la bienvenida (la parte con cookie y re-login se omite en WebKit por la cookie `Secure`).
  - **Verification gate:** playwright:e2e/web/welcome.spec.ts
  - **mockup_ref:** n/a
