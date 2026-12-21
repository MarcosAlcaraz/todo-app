# @ds/ui (vendorizado)

Copia del design system propio inspirado en Apple. **No es código de este repo**: se trae del repo
`MarcosAlcaraz/design-system`, paquete `packages/ui`, versión 0.2.0, commit `ada8934`
(change `openspec/changes/ui-design-system`).

Se copia en lugar de enlazarlo con `link:` porque la imagen Docker de la web (contexto = raíz de este repo) y CI no
tienen acceso a rutas fuera del repo.

## Cómo lo consume la web

- `apps/web` depende de `"@ds/ui": "workspace:*"`. El paquete **se consume desde su código fuente**: `exports`
  apunta a `src/index.ts` y `src/styles/index.css` (igual que `@todo/shared` se resuelve a su fuente en la web). Vite
  compila el TS/CSS al construir la web, así que no hay paso `build` del paquete ni `dist/`, y no hace falta tocar el
  `Dockerfile` de la web ni el orden del `build` raíz.
- `pnpm typecheck` revisa el paquete con su propio `tsconfig.json` (opciones del repo de origen); la web también lo
  revisa con las suyas (más estrictas) al importarlo.
- `@ds/ui/stylelint` es la regla de tokens; la web la usa en `apps/web/stylelint.config.mjs`.

## Diferencias con el origen (solo para que compile aquí)

- `package.json`: `exports`/`main`/`types` a `src/` en vez de `dist/`; sin script `build`; `private: true`;
  `lucide-react` fijado a `1.94.0` (el origen usa `^1.94.0`); devDependencies locales (`@types/react`,
  `@types/react-dom`, `typescript`, `vite`) para su `typecheck`.
- `tsconfig.json` autónomo (el origen extiende el `tsconfig.base.json` de su repo, distinto del de aquí). Se quitaron
  `tsconfig.build.json` y `vite.config.ts` (solo servían para generar `dist/`).
- Se quitó `src/skill.test.ts` (lee la carpeta `skill/` del repo de origen, que no existe aquí). `components.test.tsx`
  se conserva como referencia, pero el Vitest de este repo no lo ejecuta.
- `noUncheckedIndexedAccess` de la web: `entry?.isIntersecting` en `Marketing.tsx` y `items[i]!` / `options[next]!`
  en `Navigation.tsx` (2) y `Selection.tsx`. Sin cambio de comportamiento.
- `src/` y `stylelint.config.mjs` están en `.prettierignore` para conservar el formato del origen.

## Actualizar

1. En el repo del sistema, anota el commit nuevo: `git -C "<ruta>/design-system" log --oneline -1`.
2. Copia `packages/ui/src` y `packages/ui/stylelint.config.mjs` de ese commit sobre los de aquí
   (`git -C <repo> archive <commit> packages/ui | tar -x -C /tmp`), sin traer `skill.test.ts`.
3. Vuelve a aplicar las diferencias de arriba si siguen haciendo falta y revisa las dependencias de su
   `package.json` (versiones exactas).
4. Actualiza el commit de este archivo y corre `corepack pnpm install && corepack pnpm build && corepack pnpm typecheck
   && corepack pnpm test && corepack pnpm lint`.
