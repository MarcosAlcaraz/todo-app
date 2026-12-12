# Spec: account-sessions (change account-sessions)

## Requirement: listar
- `GET /me/sessions` devuelve `{ id, kind, device, createdAt, lastUsedAt, current }` de las sesiones web y móviles
  no caducadas del usuario; exactamente una con `current: true`. Sin sesión: `401`.
- `device` es el enviado por la app (sin caracteres de control, ≤ 100) o el derivado del User-Agent, o `null`.

## Requirement: cerrar
- `DELETE /me/sessions/:id` de otra sesión propia → `204`; después esa sesión recibe `401` y su refresh token
  `401`. Sesión ajena o id inválido → `404`; la actual → `422`.
- `POST /me/sessions/revoke-others` cierra todas las demás sesiones web y móviles del usuario y devuelve cuántas.
