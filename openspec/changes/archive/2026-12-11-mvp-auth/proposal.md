# mvp-auth

**Objetivo:** Registro abierto con usuario y contraseña, inicio y cierre de sesión (cookie web y tokens móviles), roles y administrador inicial.

## User Stories

- **US 20.1 — Registro abierto con usuario y contraseña** (Full-Stack Developer)
  1. Dado un usuario nuevo y una contraseña válida con el token de Turnstile, cuando envía el formulario de registro, entonces la cuenta se crea con rol `user`, queda con sesión iniciada y entra a su lista de tareas.
  2. Dado un usuario que ya existe, cuando alguien hace `POST /api/v1/auth/register` con ese usuario, entonces recibe 409 y no se crea otra cuenta.
  3. Dado una contraseña que no cumple la política de RN-002, cuando se hace `POST /api/v1/auth/register`, entonces recibe 422 y no se crea la cuenta.
  4. Dado una petición de registro sin token de Turnstile o con token inválido, cuando se hace `POST /api/v1/auth/register`, entonces recibe 400 y no se crea la cuenta.
  5. Dado una cuenta creada, cuando se consulta la base de datos, entonces la contraseña está guardada como hash argon2id y nunca en texto plano.
- **US 20.2 — Inicio y cierre de sesión para web y apps** (Back-end Developer)
  1. Dado credenciales correctas, cuando se hace `POST /api/v1/auth/login` desde la web, entonces recibe 200 y una cookie de sesión `HttpOnly`, `Secure` y `SameSite=Lax`.
  2. Dado credenciales correctas, cuando se hace `POST /api/v1/auth/token` (cliente móvil), entonces recibe un token de acceso y un token de refresh, y el de acceso autoriza `GET /api/v1/me`.
  3. Dado un token de refresh válido, cuando se hace `POST /api/v1/auth/refresh`, entonces recibe un token de acceso nuevo y el refresh anterior deja de servir (rotación).
  4. Dado una contraseña incorrecta, cuando se hace login, entonces recibe 401 con un mensaje que no revela si el usuario existe.
  5. Dado varios intentos fallidos seguidos sobre el mismo usuario, cuando se supera el límite de RN-005, entonces los siguientes intentos reciben 429 hasta que pasa la ventana.
  6. Dado una sesión web iniciada, cuando el usuario cierra sesión, entonces la cookie se invalida y `GET /api/v1/me` responde 401.
- **US 20.3 — Roles y administrador inicial** (Back-end Developer)
  1. Dado las variables `ADMIN_USERNAME` y `ADMIN_PASSWORD` definidas y la base vacía, cuando arranca la API, entonces existe un usuario con rol `admin` con esas credenciales.
  2. Dado un usuario con rol `user`, cuando llama cualquier ruta `/api/v1/admin/*`, entonces recibe 403.

Fuente: `docs/features/mvp/PRDs/PRD_TodoApp_2026-12-11_v2.md`.

Ver `docs/features/mvp/changes_plan/openspec-changes-creation-v2.md`, sección 4 (detalle del change 02).

> Este proposal es un stub. El planner del harness lo completa (design.md, tasks.md) antes de implementar.
