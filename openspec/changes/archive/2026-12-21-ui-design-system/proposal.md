# ui-design-system

**Objetivo:** traer al monorepo el design system propio inspirado en Apple (`@ds/ui`: tokens `--ds-*` y
componentes React) para que la web lo use en las pantallas nuevas (Pomodoro y modal de tarea) y en adelante.
Fuente: repo `MarcosAlcaraz/design-system`, paquete `packages/ui` (v0.2.0, commit `ada8934`). Catálogo vivo de
referencia: `pnpm dev` en ese repo (sirve en `http://localhost:5199/`).

## User Stories

- **US D1 — Sistema disponible** (Desarrollo)
  1. La web importa `@ds/ui` y `@ds/ui/styles.css` desde el propio monorepo; `pnpm install`, `pnpm build`, CI y la
     imagen Docker de la web funcionan sin depender de rutas fuera del repo.
  2. Hay una regla de stylelint del sistema que revisa el CSS nuevo (sin hex, `rgb()`, `hsl()` ni valores sueltos).
- **US D2 — Convivencia con la identidad actual** (Usuario)
  1. Las pantallas existentes se ven igual que antes (mismo acento, tema claro/oscuro y tipografía); el acento
     elegido por el usuario (`data-accent`) y el tema (`data-theme`) también gobiernan los componentes `@ds/ui`.

Fuera de alcance: rediseñar las pantallas existentes con `@ds/ui`; la app Android; el panel de administración.
