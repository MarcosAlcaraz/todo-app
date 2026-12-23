# Tasks: shared-lists

- [ ] 1.1 Migración `0013_shared_lists` y esquema
  - **Change:** shared-lists
  - **Spec:** `openspec/changes/shared-lists/design.md`
  - **Spec wave slice:** n/a
  - **Stories:** US C1, US C2, US C6
  - **Acceptance:** C1.3
  - **Owner profile:** database
  - **Dependencies:** none
  - **Definition of done:** `users.email_enc/email_hash` con índice único parcial, tabla `list_members`,
    `tasks.assignee_id` con índice; `pnpm db:generate` produce `0013_shared_lists.sql` solo con `ADD`/`CREATE`.
  - **Verification gate:** cmd:pnpm build && pnpm exec vitest run --project api

- [ ] 1.2 Correo en la cuenta (cifrado + huella)
  - **Change:** shared-lists
  - **Spec:** `openspec/changes/shared-lists/design.md`
  - **Spec wave slice:** n/a
  - **Stories:** US C1
  - **Acceptance:** C1.1, C1.3
  - **Owner profile:** backend
  - **Dependencies:** 1.1
  - **Definition of done:** subclave HKDF para la huella; `PATCH /me/preferences` con `email`; registro con correo
    opcional; admin muestra y edita el correo.
  - **Verification gate:** cmd:pnpm exec vitest run --project api

- [ ] 2.1 Control de acceso por lista (`lib/access.ts`)
  - **Change:** shared-lists
  - **Spec:** `openspec/changes/shared-lists/design.md`
  - **Spec wave slice:** n/a
  - **Stories:** US C4, US C5, US C9
  - **Acceptance:** C4.1, C4.2, C5.3, C9.1, C9.2
  - **Owner profile:** backend
  - **Dependencies:** 1.1
  - **Definition of done:** cada `eq(<tabla>.userId, ...)` de lists, tasks, subtasks, views y tags revisado y
    sustituido o justificado como personal; test transversal de 404 por ruta; `pnpm test` verde.
  - **Verification gate:** cmd:pnpm exec vitest run --project api

- [ ] 2.2 Invitaciones y miembros
  - **Change:** shared-lists
  - **Spec:** `openspec/changes/shared-lists/design.md`
  - **Spec wave slice:** n/a
  - **Stories:** US C2, US C3, US C5
  - **Acceptance:** C2.1, C2.2, C3.2
  - **Owner profile:** backend
  - **Dependencies:** 1.2, 2.1
  - **Definition of done:** rutas de miembros e invitaciones del diseño, límites de 20 miembros y 30 invitaciones por
    hora, orden y archivo propios del miembro; contrato en `packages/shared`.
  - **Verification gate:** cmd:pnpm exec vitest run --project api --project shared

- [ ] 2.3 Asignación, vista «Asignadas a mí» y borrado de usuarios
  - **Change:** shared-lists
  - **Spec:** `openspec/changes/shared-lists/design.md`
  - **Spec wave slice:** n/a
  - **Stories:** US C6, US C7, US C8
  - **Acceptance:** C6.4, C7.1, C8.1
  - **Owner profile:** backend
  - **Dependencies:** 2.2
  - **Definition of done:** `assigneeId` en `PATCH /tasks/:id` con validación de miembro; `assignee` en las tareas;
    `views/assigned`; Hoy/Próximas con tareas asignadas; desasignar al salir; reasignar el creador al borrar usuario.
  - **Verification gate:** cmd:pnpm exec vitest run --project api

- [ ] 3.1 Web: correo, compartir e invitaciones
  - **Change:** shared-lists
  - **Spec:** `openspec/changes/shared-lists/design.md`
  - **Spec wave slice:** n/a
  - **Stories:** US C1, US C2, US C3, US C5
  - **Acceptance:** C2.1, C3.2
  - **Owner profile:** frontend
  - **Dependencies:** 2.2
  - **Definition of done:** campo Correo en Cuenta; diálogo Compartir; panel e insignia de Invitaciones; icono de lista
    compartida; textos en es/en.
  - **Verification gate:** cmd:pnpm exec vitest run --project web && pnpm lint

- [ ] 3.2 Web: asignar y «Asignadas a mí»
  - **Change:** shared-lists
  - **Spec:** `openspec/changes/shared-lists/design.md`
  - **Spec wave slice:** n/a
  - **Stories:** US C4, US C6, US C7
  - **Acceptance:** C6.1, C6.2
  - **Owner profile:** frontend
  - **Dependencies:** 2.3, 3.1
  - **Definition of done:** sección Asignar oculta sin miembros; combobox accesible filtrando por correo/usuario;
    iniciales en la fila; vista nueva; refresco al enfocar y cada 30 s; e2e de C6.1 y C6.2.
  - **Verification gate:** playwright:e2e/web/shared-lists.spec.ts

- [ ] 3.3 Admin: correo y aviso al borrar
  - **Change:** shared-lists
  - **Spec:** `openspec/changes/shared-lists/design.md`
  - **Spec wave slice:** n/a
  - **Stories:** US C1, US C8
  - **Acceptance:** C8.1
  - **Owner profile:** frontend
  - **Dependencies:** 2.3
  - **Definition of done:** columna y edición de correo; el diálogo de borrar usuario muestra listas compartidas y
    miembros afectados.
  - **Verification gate:** cmd:pnpm exec vitest run --project admin

- [ ] 4.1 App Android: correo, compartir, invitaciones, asignar
  - **Change:** shared-lists
  - **Spec:** `openspec/changes/shared-lists/design.md`
  - **Spec wave slice:** n/a
  - **Stories:** US C1, US C2, US C3, US C5, US C6, US C7
  - **Acceptance:** C6.1, C6.2
  - **Owner profile:** frontend
  - **Dependencies:** 2.3
  - **Definition of done:** mismas pantallas que la web adaptadas a la app; versión `0.14.0`; APK compilado con
    `bash scripts/build-apk.sh` arranca sin cerrarse.
  - **Verification gate:** cmd:pnpm exec vitest run --project mobile && pnpm --filter @todo/mobile typecheck
