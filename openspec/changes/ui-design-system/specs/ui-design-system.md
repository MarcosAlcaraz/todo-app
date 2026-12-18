# Spec: ui-design-system (change ui-design-system)

## Requirement: paquete en el monorepo
- Existe el workspace `packages/ui` con nombre `@ds/ui`, copia de `design-system/packages/ui@ada8934`, y
  `VENDORED.md` con origen y pasos para actualizar.
- `apps/web` depende de `@ds/ui` (`workspace:*`) y de `lucide-react` (versión exacta).
- `corepack pnpm install --frozen-lockfile`, `pnpm build`, `pnpm typecheck` y `docker compose -f
  docker-compose.prod.yml build web` terminan sin error sin acceso a rutas fuera del repo.

## Requirement: estilos
- La web carga `@ds/ui/styles.css` antes de sus estilos propios; las pantallas existentes no cambian de aspecto.
- `--ds-color-accent` sigue al acento elegido (`data-accent`) y el tema de `@ds/ui` sigue a `data-theme`
  (`light`/`dark`; sin atributo, el sistema).
- `npx stylelint` con la configuración de `@ds/ui` pasa sin errores en los CSS nuevos.

## Requirement: prueba
- Un test de Vitest de la web renderiza un `Button` de `@ds/ui` y lo encuentra por su rol.
