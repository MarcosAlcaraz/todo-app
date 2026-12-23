# Tasks: mobile-update-button

- [x] 1.1 Comprobar al abrir y al volver a primer plano
  - **Change:** mobile-update-button
  - **Spec:** `openspec/changes/mobile-update-button/proposal.md`
  - **Spec wave slice:** n/a
  - **Stories:** US U1
  - **Acceptance:** U1.1, U1.2
  - **Owner profile:** frontend
  - **Dependencies:** none
  - **Definition of done:** `CHECK_EVERY_MS` = 15 min; hook `useAvailableUpdate` (`src/updates.ts`) en el inicio que comprueba al enfocar la pantalla,
    al arrancar y en `AppState` → `active`; una sola consulta a la vez; 403/429 esperan 15 min; errores silenciosos.
  - **Verification gate:** cmd:pnpm exec vitest run --project mobile

- [x] 1.2 Botón discreto en la cabecera
  - **Change:** mobile-update-button
  - **Spec:** `openspec/changes/mobile-update-button/proposal.md`
  - **Spec wave slice:** n/a
  - **Stories:** US U2
  - **Acceptance:** U2.1, U2.2, U2.4
  - **Owner profile:** frontend
  - **Dependencies:** 1.1
  - **Definition of done:** botón de icono con punto de acento y etiqueta accesible en la cabecera del inicio; quita el
    banner y «Descartar»; textos es/en; README («App Android») actualizado.
  - **Verification gate:** cmd:pnpm exec vitest run --project mobile && pnpm --filter @todo/mobile typecheck && pnpm lint
