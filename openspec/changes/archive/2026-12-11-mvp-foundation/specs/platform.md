# Capability: platform (US 10.1)

## Requirements

### R-1 Endpoint de salud
`GET /api/v1/health` responde 200 con cuerpo JSON `{"status":"ok"}` sin autenticación.

### R-2 Entorno de desarrollo con Docker Compose
`docker compose up -d` levanta `db` (PostgreSQL 16) y `api`; ambos quedan sanos y la API responde R-1.
Los puertos se publican solo en `127.0.0.1`.

### R-3 Calidad reproducible
Tras `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm build` y `pnpm test` terminan con código 0,
y el CI de GitHub Actions los ejecuta junto con e2e y la prueba de Compose.

### R-4 Pantallas iniciales
Web (puerto 5173) y admin (puerto 5174) muestran su pantalla inicial sin errores de consola.

## Scenarios

- Dado el repo clonado, cuando `docker compose up -d`, entonces `GET /api/v1/health` → 200 `{"status":"ok"}`.
- Dado el monorepo instalado, cuando se ejecutan lint, build y test, entonces los tres salen con código 0.
- Dado web y admin en modo desarrollo, cuando se abren, entonces muestran su pantalla inicial sin errores de consola.
