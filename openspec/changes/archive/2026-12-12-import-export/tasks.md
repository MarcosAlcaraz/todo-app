# Tasks: import-export

- [x] 1.1 API: exportar JSON y CSV
  - **Change:** import-export
  - **Spec:** `openspec/changes/import-export/specs/import-export.md`
  - **Spec wave slice:** n/a
  - **Stories:** US E1
  - **Acceptance:** E1.1
  - **Owner profile:** backend
  - **Dependencies:** none
  - **Definition of done:** Formato compartido, `GET /me/export` con CSV seguro.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project api test/import-export.test.ts
  - **mockup_ref:** n/a

- [x] 1.2 API: importar
  - **Change:** import-export
  - **Spec:** `openspec/changes/import-export/specs/import-export.md`
  - **Spec wave slice:** n/a
  - **Stories:** US E2
  - **Acceptance:** E2.1, E2.2
  - **Owner profile:** backend
  - **Dependencies:** 1.1
  - **Definition of done:** `POST /me/import` con validación previa, límites y transacción.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project api test/import-export.test.ts
  - **mockup_ref:** n/a

- [x] 1.3 Web: copia de seguridad en Ajustes
  - **Change:** import-export
  - **Spec:** `openspec/changes/import-export/specs/import-export.md`
  - **Spec wave slice:** n/a
  - **Stories:** US E1, US E2
  - **Acceptance:** E1.1, E2.1, E2.2
  - **Owner profile:** frontend
  - **Dependencies:** 1.1, 1.2
  - **Definition of done:** `BackupSection` con descargas e importación.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project web src/features/settings
  - **mockup_ref:** n/a

- [x] 1.4 Android: copia de seguridad en Cuenta
  - **Change:** import-export
  - **Spec:** `openspec/changes/import-export/specs/import-export.md`
  - **Spec wave slice:** n/a
  - **Stories:** US E1, US E2
  - **Acceptance:** E1.2, E2.1, E2.2
  - **Owner profile:** frontend
  - **Dependencies:** 1.1, 1.2
  - **Definition of done:** `BackupSettings` con compartir y selector de archivos.
  - **Verification gate:** cmd:corepack pnpm --filter @todo/mobile typecheck && corepack pnpm --filter @todo/mobile export:android
  - **mockup_ref:** n/a
