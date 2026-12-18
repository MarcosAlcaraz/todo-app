# mvp-admin-panel

**Objetivo:** Panel web de administrador separado: listado y búsqueda de usuarios, restablecer contraseña, desactivar, reactivar y borrar cuentas.

## User Stories

- **US 50.1 — Listado y búsqueda de usuarios** (Full-Stack Developer)
  1. Dado un admin con sesión en el panel de admin, cuando abre la sección de usuarios, entonces ve la lista paginada con usuario, rol, estado, fecha de alta y último acceso.
  2. Dado varios usuarios, cuando busca por parte del nombre de usuario, entonces la lista muestra solo los que coinciden.
  3. Dado un usuario con rol `user`, cuando intenta entrar al panel de admin, entonces ve la pantalla de acceso denegado.
- **US 50.2 — Restablecer contraseña, desactivar y borrar cuentas** (Full-Stack Developer)
  1. Dado un usuario existente, cuando el admin restablece su contraseña, entonces el panel muestra una contraseña temporal una sola vez, las sesiones del usuario se cierran y al entrar se le pide cambiarla.
  2. Dado un usuario activo, cuando el admin lo desactiva, entonces ese usuario ya no puede iniciar sesión (403) y sus tokens dejan de servir.
  3. Dado un usuario desactivado, cuando el admin lo reactiva, entonces puede iniciar sesión de nuevo.
  4. Dado un usuario existente, cuando el admin lo borra confirmando su nombre, entonces la cuenta y todos sus datos se eliminan.
  5. Dado un admin, cuando intenta desactivarse o borrarse a sí mismo, entonces recibe 409.

Fuente: `docs/features/mvp/PRDs/PRD_TodoApp_2026-12-11_v2.md`.

Ver `docs/features/mvp/changes_plan/openspec-changes-creation-v2.md`, sección 4 (detalle del change 04).

Plan: `design.md` (contrato HTTP y decisiones), `specs/admin-panel.md` y `tasks.md`. Sin migración: las columnas
`must_change_password`, `temp_password_expires_at` y el valor `admin` de `session_kind` ya existen.
