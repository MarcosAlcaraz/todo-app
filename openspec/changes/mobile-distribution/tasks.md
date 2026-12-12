# Tasks: mobile-distribution

- [x] 4.1 Lógica de versiones y releases
  - **Change:** mobile-distribution
  - **Spec:** `openspec/changes/mobile-distribution/specs/mobile-distribution.md`
  - **Spec wave slice:** n/a
  - **Stories:** US M4.1
  - **Acceptance:** M4.1.1, M4.1.2, M4.1.3
  - **Owner profile:** frontend
  - **Dependencies:** none
  - **Definition of done:** `src/lib/updates.ts` compara versiones, elige el release `mobile-v*` con APK, decide el aviso y la ventana de 24 h; probado.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project mobile src/lib/updates.test.ts
  - **mockup_ref:** n/a

- [x] 4.2 Aviso, preferencia y configuración
  - **Change:** mobile-distribution
  - **Spec:** `openspec/changes/mobile-distribution/specs/mobile-distribution.md`
  - **Spec wave slice:** n/a
  - **Stories:** US M4.1, US M4.2, US M4.3
  - **Acceptance:** M4.1.1, M4.1.2, M4.2.1, M4.2.2, M4.3.1
  - **Owner profile:** frontend
  - **Dependencies:** 4.1
  - **Definition of done:** `src/updates.ts` consulta GitHub una vez al día sin credenciales; aviso en listas con descargar/ahora no; interruptor y versión en Cuenta; `MOBILE_UPDATES_REPO` en `app.config.ts` y `build-apk.sh`.
  - **Verification gate:** cmd:corepack pnpm --filter @todo/mobile typecheck && corepack pnpm lint && bash -n scripts/build-apk.sh
  - **mockup_ref:** n/a
