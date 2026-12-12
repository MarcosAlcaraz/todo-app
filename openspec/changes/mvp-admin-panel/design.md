# Design — mvp-admin-panel

Fuente: ADR-002 (mismo origen, `/api/v1`), ADR-003 (sesiones en base, argon2id), ADR-007 (stack de
frontends), `docs/architecture.md` §2–§3, y los supuestos aceptados A-013, A-014, A-015, A-017, A-018,
A-019 y A-020 (vinculantes). Parte de lo que dejó `mvp-auth`: tablas `users`/`sessions`/`refresh_tokens`
(con `must_change_password`, `temp_password_expires_at` y el enum `session_kind` con `admin` ya
creados: **no hay migración nueva**), `authenticate`/`requireRole`, `seedAdmin()` y el plugin
`/api/v1/admin` con `GET /admin/ping`.

## Alcance

API: login/logout/sesión del panel de admin, listado y búsqueda de usuarios, restablecer contraseña,
desactivar, reactivar, borrar y dar/quitar rol admin; más el cambio de contraseña propio
(`POST /auth/change-password`, A-017) con la marca de «debe cambiarla». Web (`apps/web`): pantalla de
cambio de contraseña. Admin (`apps/admin`): login, acceso denegado, lista de usuarios y acciones.
El admin **solo** ve datos de cuenta (A-020): ninguna ruta `/admin/*` toca listas, tareas, notas ni etiquetas.

## Contrato HTTP (todo bajo `/api/v1`)

| Método y ruta | Quién | Respuesta |
|---|---|---|
| `POST /auth/admin/login {username,password}` | público | 200 `{user}` + cookie `todo_admin_session`; 401 genérico; 429 throttle; usuario válido sin rol admin ⇒ **403 `forbidden`** y no se crea sesión; cuenta `disabled` ⇒ 403 `account_disabled`; admin con `must_change_password` ⇒ 403 `password_change_required` |
| `POST /auth/admin/logout` | cookie admin | 204, borra la sesión y la cookie |
| `GET /auth/admin/session` | público | 200 `{user}` o `{user:null}` (sin 401 en consola, como `/auth/session`) |
| `GET /admin/users?page=1&pageSize=20&q=` | admin | 200 `{items:[{id,username,role,status,createdAt,lastAccessAt}],page,pageSize,total}`; `q` = subcadena del usuario sin distinguir mayúsculas (se escapan `%`, `_`, `\`); orden `created_at desc, username asc`; `pageSize` 1–100 (si no, 422) |
| `POST /admin/users/:id/reset-password` | admin | 200 `{temporaryPassword}` (`Cache-Control: no-store`); 404; 409 si es uno mismo |
| `POST /admin/users/:id/disable` · `…/enable` | admin | 200 `{user}`; 404; `disable` sobre uno mismo ⇒ 409 `cannot_target_self` |
| `DELETE /admin/users/:id` con `{confirmUsername}` | admin | 204; 404; sobre uno mismo ⇒ 409; confirmación distinta del usuario ⇒ 422 `confirmation_mismatch` |
| `POST /admin/users/:id/role {role}` | admin | 200 `{user}`; sobre uno mismo ⇒ 409; dejar al sistema sin admin activo ⇒ 409 `last_admin` (A-019) |
| `POST /auth/change-password {currentPassword,newPassword}` | sesión web o token | 204; actual incorrecta ⇒ 401 `invalid_credentials`; nueva fuera de política ⇒ 422; cierra las **demás** sesiones del usuario |

Los DTO (`AdminUser`, `AdminUserPage`, `AdminRole`) viven en `packages/shared/src` y los consumen API y admin.
Errores con la forma existente `{error, message}`.

## Decisiones de diseño

- **Sesión del panel (A-015)**: cookie propia `todo_admin_session` (`HttpOnly; Secure; SameSite=Lax; Path=/`,
  firmada con `SESSION_SECRET`), sesión `kind='admin'`, **8 horas fijas** (sin renovación deslizante: el
  panel es de uso corto). Las rutas `/admin/*` aceptan la cookie de admin y, por compatibilidad con
  AC-20.3.2 ya entregado, caen a la sesión web/Bearer normal; en ambos casos el rol debe ser `admin`
  (`user` ⇒ 403, sin sesión ⇒ 401). El hook de Origin (A-016) se aplica también si solo viene la cookie admin.
- **Pantalla de acceso denegado (AC-50.1.3)**: un `user` que entra al panel inicia sesión contra
  `/auth/admin/login`, recibe 403 `forbidden` y el panel muestra la pantalla «Acceso denegado» (ruta
  `/denied`, `data-testid="access-denied"`); no queda ninguna sesión.
- **Contraseña temporal (A-018)**: 16 caracteres aleatorios (`crypto.randomInt`) de un alfabeto sin
  ambiguos con al menos una minúscula, una mayúscula y un dígito; se regenera si incumple la política o está
  en la lista de comunes. Efecto en una transacción: guarda hash argon2id, `must_change_password=true`,
  `temp_password_expires_at = now + 72 h`, y **borra todas las sesiones del usuario** (los tokens móviles
  caen por la cascada a `refresh_tokens`). La contraseña no se guarda ni se loguea; la API la entrega una vez.
- **Login con contraseña temporal vencida**: si `must_change_password` y `temp_password_expires_at < now`
  ⇒ se responde 401 genérico (cuenta como fallo del throttle).
- **Cambio forzado**: `PublicUser` suma `mustChangePassword`. Mientras sea `true`, `authenticate` responde
  403 `password_change_required` a todo salvo `GET /me`, `GET /auth/session`, `POST /auth/logout` y
  `POST /auth/change-password` («solo sirve para entrar y cambiarla»). `change-password` pone
  `must_change_password=false`, `temp_password_expires_at=null`, guarda el hash nuevo y borra las demás
  sesiones (la actual se conserva). La web redirige a `/change-password` (A-017: también uso voluntario).
- **Revocación inmediata (A-014)**: `findActiveSession` ya exige `users.status='active'`; desactivar además borra
  las sesiones del usuario (las del panel incluidas), así que reactivar no resucita credenciales viejas.
- **Borrado**: en una transacción borra la fila `users` (FK en cascada a sesiones, refresh tokens y a las tablas
  futuras, A-012) y su fila de `login_throttle`. Exige `confirmUsername` igual al usuario (normalizado).
- **Reglas de autoprotección**: desactivar, borrar, cambiar el rol o restablecer la contraseña de la propia
  cuenta ⇒ 409 `cannot_target_self` (restablecer a uno mismo no lo pide ninguna AC: se decide 409 para no
  cerrar la sesión del admin; para eso existe `change-password`). Quitar el rol a otro admin o desactivar/borrar
  otro admin es válido mientras quede al menos un admin activo (`last_admin`).
- **UI del panel**: `react-router`, `@tanstack/react-query`, `react-i18next` (versiones exactas iguales a
  `apps/web/package.json`). Rutas `/login`, `/denied` y `/` (usuarios) protegida. Tabla accesible con
  paginación (`aria-label`), búsqueda con envío explícito y reinicio a la página 1, diálogos `role="dialog"`
  para confirmar. La contraseña temporal se muestra en un diálogo con botón copiar y **no se conserva en
  caché ni en el estado tras cerrarlo**. Textos solo vía `i18n/{es,en}.json` con las mismas claves (ADR-007);
  el `h1` «Panel de administración» y el selector de idioma siguen visibles en `/login` (el e2e existente
  `home.spec.ts` sigue pasando). `mockup_ref: n/a` (la fuente de UX es `agent`).
- **e2e**: `playwright.config.ts` arranca la API con `ADMIN_USERNAME`/`ADMIN_PASSWORD` de prueba y
  `PUBLIC_ORIGINS` con los orígenes 5173 y 5174 (127.0.0.1 y localhost). El spec del admin crea usuarios por
  API (`POST /auth/register` con el token de prueba de Turnstile, D-007).

## Testing strategy

Presupuesto de este change: 40 pruebas en total (techo de 6 por task y 8 por archivo se mantienen). El
change toca autenticación, autorización y borrado de datos, por eso supera los 30 por defecto. Reparto:
API 24 (change-password 4, login admin 4, listado 3, reset 3, disable/enable 4, borrado y rol 6),
admin y web de componente 10, e2e 4.

## Riesgos

- Argon2 lento en pruebas: ya se reducen parámetros con `NODE_ENV=test`.
- WebKit no guarda cookies `Secure` en `http://127.0.0.1`: el e2e del admin corre solo en `admin-desktop` (Chromium).
