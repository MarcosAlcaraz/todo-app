# Tasks: ui-design-system

- [ ] 1.1 Copiar `@ds/ui` al monorepo y enlazarlo en la web
  - **Change:** ui-design-system
  - **Spec:** `openspec/changes/ui-design-system/specs/ui-design-system.md`
  - **Spec wave slice:** n/a
  - **Stories:** US D1
  - **Acceptance:** D1.1
  - **Owner profile:** frontend
  - **Dependencies:** none
  - **Definition of done:** `packages/ui` + `VENDORED.md`; dependencia en `apps/web`; build raíz y Dockerfile de la
    web construyen `@ds/ui` (o alias a su código fuente, documentado).
  - **Verification gate:** cmd:corepack pnpm install --frozen-lockfile && corepack pnpm build && corepack pnpm typecheck
  - **mockup_ref:** http://localhost:5199/

- [ ] 1.2 Puente de tokens, tema y stylelint
  - **Change:** ui-design-system
  - **Spec:** `openspec/changes/ui-design-system/specs/ui-design-system.md`
  - **Spec wave slice:** n/a
  - **Stories:** US D1, US D2
  - **Acceptance:** D1.2, D2.1
  - **Owner profile:** frontend
  - **Dependencies:** 1.1
  - **Definition of done:** `ds-bridge.css`, orden de imports en `main.tsx`, `stylelint.config.mjs`, test de humo con
    `Button`; las pantallas existentes se ven igual en claro y oscuro.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project web && corepack pnpm lint
  - **mockup_ref:** http://localhost:5199/
