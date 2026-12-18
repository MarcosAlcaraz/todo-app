# Tasks: brand-identity

- [x] 1.1 Tokens de marca y contraste
  - **Change:** brand-identity
  - **Spec:** `openspec/changes/brand-identity/specs/brand-identity.md`
  - **Spec wave slice:** n/a
  - **Stories:** US B3, US B2
  - **Acceptance:** B3, B2
  - **Owner profile:** frontend
  - **Dependencies:** none
  - **Definition of done:** `brand.ts` con nombre, radios, acentos y helpers; pruebas de contraste AA y de preferencias.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project shared
  - **mockup_ref:** n/a

- [x] 1.2 Logo e iconos
  - **Change:** brand-identity
  - **Spec:** `openspec/changes/brand-identity/specs/brand-identity.md`
  - **Spec wave slice:** n/a
  - **Stories:** US B1
  - **Acceptance:** B1
  - **Owner profile:** frontend
  - **Dependencies:** none
  - **Definition of done:** SVG del logo y `scripts/brand-assets.sh` generan favicon, iconos PWA y de Android (adaptable + monocromo + notificación).
  - **Verification gate:** cmd:bash scripts/brand-assets.sh
  - **mockup_ref:** n/a

- [x] 1.3 Web y panel con la nueva identidad
  - **Change:** brand-identity
  - **Spec:** `openspec/changes/brand-identity/specs/brand-identity.md`
  - **Spec wave slice:** n/a
  - **Stories:** US B1, US B2, US B3
  - **Acceptance:** B1, B2, B3
  - **Owner profile:** frontend
  - **Dependencies:** 1.1, 1.2
  - **Definition of done:** CSS con temas y acentos, Inter, logo en cabecera, selector de apariencia, nombre nuevo en títulos y manifiesto; pruebas y e2e actualizados.
  - **Verification gate:** cmd:corepack pnpm lint && corepack pnpm exec vitest run --project web --project admin
  - **mockup_ref:** n/a

- [x] 1.4 App Android con la nueva identidad
  - **Change:** brand-identity
  - **Spec:** `openspec/changes/brand-identity/specs/brand-identity.md`
  - **Spec wave slice:** n/a
  - **Stories:** US B1, US B2
  - **Acceptance:** B1, B2
  - **Owner profile:** frontend
  - **Dependencies:** 1.1, 1.2
  - **Definition of done:** Tema por preferencia y acento, Inter incrustada, botones píldora, icono adaptable, nombre «It's Done».
  - **Verification gate:** cmd:corepack pnpm --filter @todo/mobile typecheck && corepack pnpm --filter @todo/mobile export:android
  - **mockup_ref:** n/a
