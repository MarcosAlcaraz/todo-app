# Design: ui-design-system

## Por qué copiar y no enlazar

`pnpm add link:…/design-system/packages/ui` rompe la imagen Docker (su contexto es la raíz de este repo) y CI (el
repo del sistema es privado y no está en el runner). Por eso el paquete se **copia** (vendoring) a `packages/ui` como
workspace `@ds/ui` y la web lo consume con `"@ds/ui": "workspace:*"`.

- Copiar `packages/ui` completo (`src/`, `package.json`, `tsconfig*.json`, `vite.config.ts`, `stylelint.config.mjs`)
  y añadir `packages/ui/VENDORED.md` con el commit de origen (`ada8934`) y cómo actualizarlo.
- `lucide-react` es la única dependencia nueva de iconos; fijar versión exacta como el resto del repo.
- Build: `pnpm --filter @ds/ui build` antes de `@todo/web` (en el script `build` raíz por orden de workspace, y en
  `apps/web/Dockerfile` junto a `@todo/shared`). Alternativa válida si es más simple: un alias de Vite/TS al código
  fuente, como ya se hace con `@todo/shared`; elegir una y documentarla.
- Excluir `packages/ui` del lint/format del repo solo si sus reglas chocan; nunca editar su código salvo para que
  compile aquí (y anotarlo en `VENDORED.md`).

## Tokens y convivencia

- `apps/web/src/main.tsx` importa `@ds/ui/styles.css` **antes** de `@todo/shared/styles.css` y `styles.css`, para que
  la identidad actual siga mandando en las pantallas existentes.
- Puente de tokens en `apps/web/src/ds-bridge.css`: `--ds-color-accent`, `--ds-color-accent-text` y la fuente
  apuntan a `--accent` / `--font` actuales, para que `data-accent` y la tipografía Inter gobiernen ambos sistemas.
  Tema: el sistema usa su propio atributo/`prefers-color-scheme`; hacer que siga `data-theme` de `<html>` (mapear en
  el puente o con `useTheme()`), sin estilos por tema escritos a mano.
- `ToastProvider` envuelve la app solo si se usa `useToast`; no sustituir `UndoToast` en este change.

## Verificación

- `apps/web/stylelint.config.mjs` → `export { default } from '@ds/ui/stylelint';` aplicado a los CSS nuevos
  (`src/features/pomodoro/**/*.css`, `src/features/tasks/TaskModal*.css`, `ds-bridge.css`); `styles.css` legado
  queda fuera.
- Prueba de humo: un componente `@ds/ui` (p. ej. `Button`) se renderiza en Vitest dentro de la web.
