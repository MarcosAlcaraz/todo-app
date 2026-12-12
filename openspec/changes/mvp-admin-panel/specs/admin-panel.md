# Capability: admin-panel (US 50.1, 50.2)

## Requirements

### R-1 Acceso al panel
`POST /api/v1/auth/admin/login` abre una sesión de admin (cookie propia `todo_admin_session`, 8 h) solo
a usuarios con rol `admin`. Un usuario con rol `user` y credenciales correctas recibe 403 y no queda
sesión; el panel muestra la pantalla de acceso denegado. Todo `/api/v1/admin/*` responde 401 sin sesión y
403 a quien no es admin. El admin nunca ve contenido de usuarios (listas, tareas, notas, etiquetas).

### R-2 Listado y búsqueda
`GET /admin/users` devuelve una página de usuarios con usuario, rol, estado, fecha de alta y último
acceso, y el total. `q` filtra por subcadena del nombre de usuario (sin distinguir mayúsculas).
El panel muestra la lista paginada y un buscador.

### R-3 Restablecer contraseña
`POST /admin/users/:id/reset-password` genera una contraseña temporal de 16 caracteres que cumple la
política, marca `must_change_password`, vence a las 72 h, cierra todas las sesiones del usuario y la
devuelve una sola vez. Al iniciar sesión con ella, la web exige cambiarla (`POST /auth/change-password`)
antes de usar la app; mientras tanto el resto de la API responde 403 `password_change_required`.

### R-4 Desactivar y reactivar
Desactivar pone `status='disabled'`, borra sus sesiones y hace que login responda 403 y que sus tokens
(web y móviles) respondan 401. Reactivar permite iniciar sesión de nuevo.

### R-5 Borrar
`DELETE /admin/users/:id` con `confirmUsername` igual al usuario elimina la cuenta y todos sus datos en
cascada. Confirmación distinta ⇒ 422 y no se borra nada.

### R-6 Autoprotección y roles
Un admin que intenta desactivarse, borrarse, restablecerse la contraseña o cambiarse el rol recibe 409.
`POST /admin/users/:id/role` da o quita el rol admin a otro usuario sin dejar al sistema sin un admin activo (409).

## Scenarios

- Dado un admin con sesión, cuando abre usuarios, entonces ve la tabla paginada con las cinco columnas.
- Dados varios usuarios, cuando busca `ana`, entonces solo aparecen los que contienen `ana`.
- Dado un usuario `user`, cuando intenta entrar al panel, entonces ve «Acceso denegado» y no tiene cookie de admin.
- Dado un usuario con sesión web, cuando el admin restablece su contraseña, entonces el panel muestra la temporal una vez, `GET /me` del usuario da 401 y al entrar con la temporal la web pide cambiarla.
- Dado un usuario con token móvil, cuando se desactiva, entonces `GET /me` con ese token ⇒ 401 y login ⇒ 403; al reactivarlo, login ⇒ 200.
- Dado un usuario con sesiones, cuando el admin lo borra con su nombre, entonces `users` y `sessions` ya no tienen sus filas.
- Dado el admin, cuando se desactiva o se borra a sí mismo, entonces 409.
- Dada una contraseña temporal vencida (más de 72 h), cuando se usa para entrar, entonces 401.
