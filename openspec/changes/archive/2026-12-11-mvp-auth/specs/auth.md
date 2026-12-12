# Capability: auth (US 20.1, 20.2, 20.3)

## Requirements

### R-1 Registro abierto
`POST /api/v1/auth/register {username, password, turnstileToken}` crea un usuario con rol `user`,
inicia sesión web (cookie) y responde 201. Usuario existente ⇒ 409; contraseña fuera de la política
(10–128 caracteres, no está entre las 10 000 comunes) ⇒ 422; Turnstile ausente o inválido (cuando hay
`TURNSTILE_SECRET_KEY`) ⇒ 400. En ningún caso de error se crea la cuenta. La contraseña se guarda como
hash argon2id.

### R-2 Sesión web
`POST /auth/login` responde 200 con cookie `todo_session` `HttpOnly; Secure; SameSite=Lax`.
Credenciales malas ⇒ 401 genérico (no revela si el usuario existe). 5 fallos en 15 min sobre el mismo
usuario ⇒ 429 con `Retry-After` hasta que pasa la ventana. `POST /auth/logout` invalida la sesión y
`GET /me` responde 401 después.

### R-3 Tokens móviles
`POST /auth/token` devuelve `accessToken` (15 min) y `refreshToken` (30 días); el de acceso autoriza
`GET /me`. `POST /auth/refresh` rota: emite par nuevo y el refresh usado deja de servir (reutilizarlo
⇒ 401 y se revoca la sesión).

### R-4 Roles y admin inicial
Con `ADMIN_USERNAME` y `ADMIN_PASSWORD` y sin admin existente, el arranque crea un usuario `admin`
(idempotente). Un usuario `user` recibe 403 en cualquier `/api/v1/admin/*`.

### R-5 Web
La web ofrece `/register` y `/login` (es/en); tras registrarse el usuario queda con sesión y entra a
la pantalla principal de tareas.

## Scenarios

- Dado un usuario nuevo con contraseña válida y token Turnstile, cuando se registra en la web, entonces entra a su lista con sesión iniciada.
- Dado un usuario existente, cuando se registra de nuevo, entonces 409.
- Dada la contraseña `corta`, entonces 422; dado un token Turnstile inválido, entonces 400.
- Dada una cuenta creada, entonces `users.password_hash` empieza con `$argon2id$`.
- Dadas credenciales correctas, entonces login 200 con cookie con las tres banderas.
- Dado un refresh válido, cuando se usa dos veces, entonces la segunda ⇒ 401.
- Dados 5 fallos seguidos, entonces el sexto intento ⇒ 429.
- Dado un usuario `user`, cuando llama `/api/v1/admin/ping`, entonces 403.
