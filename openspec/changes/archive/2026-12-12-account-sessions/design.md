# Design: account-sessions

## Datos

Migración 0011: `sessions.created_at timestamptz NOT NULL DEFAULT now()` y `sessions.device text NULL` (≤ 100,
`CHECK`). No se guarda la IP ni el User-Agent completo.

## Etiqueta del dispositivo

`lib/device.ts`: la app Android envía `device` en `POST /auth/token` (`Platform.constants.Model` y `Release`); si no
llega, se deriva del User-Agent (navegador y sistema). Se quitan caracteres de control y se recorta a 100.

## API

- `GET /me/sessions` → sesiones `web` y `mobile` vigentes del usuario, por último uso; `current` marca la de la
  petición. Las sesiones `admin` no aparecen ni se tocan.
- `DELETE /me/sessions/:id` → `204`; ajena, inexistente o no válida: `404`; la actual: `422 current_session` (se
  cierra con `/auth/logout`). Borrar la sesión borra en cascada sus refresh tokens.
- `POST /me/sessions/revoke-others` → `{ revoked }`.

## Clientes

- **Web:** `SessionsSection` en `/settings` y botón «Cerrar sesión aquí» (antes no existía en la web).
- **Android:** `SessionsSettings` en Cuenta (el botón de cerrar sesión ya existía).
