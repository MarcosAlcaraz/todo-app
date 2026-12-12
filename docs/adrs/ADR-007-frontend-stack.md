---
id: ADR-007
title: Build both frontends with React Router, TanStack Query and react-i18next
status: accepted
date: 2026-12-11
tier: 0
tags: [adr, tier-0]
---
## Context

A-001 fixes React + Vite with vite-plugin-pwa. A-027 and RN-022 require Spanish and English in the
web and the admin panel, with the browser language deciding the first locale (English if `en*`,
Spanish otherwise), a selector that switches without reloading and remembers the choice
(AC-10.2.1–10.2.3), and a test that every key exists in `es` and `en` (AC-10.2.4). D-016: data is
reloaded on open and on focus, last write wins. D-019: light/dark from the OS, responsive,
WCAG 2.1 AA, keyboard alternative to drag. AC-40.3.3 needs touch drag on phones.

## Decision

- Routing: `react-router` (data router).
- Server state: `@tanstack/react-query` with `refetchOnWindowFocus` (D-016); no global store.
- i18n: `i18next` + `react-i18next` with catalogs `src/i18n/es.json` and `src/i18n/en.json` per app;
  detection order: `localStorage` → `navigator.languages` mapped to `en`/`es`; fallback `es`. A Vitest
  test compares key sets of both catalogs per app.
- Styling: plain CSS with custom properties for light/dark (`prefers-color-scheme`), no UI kit.
- Drag and drop: `@dnd-kit/core` + `@dnd-kit/sortable` (pointer, touch with long-press and keyboard
  sensors) — chosen by mvp-ordering-grouping.
- PWA: `vite-plugin-pwa` added to `apps/web` by mvp-pwa-reminders (manifest, service worker with
  offline fallback page, push handler); the admin panel is not a PWA.

## Consequences

Both apps share the same patterns; catalog parity is enforced by tests. Implementers add these
dependencies in the change that first needs them, with exact versions.

## Alternatives considered

- Redux/Zustand: no client-only state worth a store.
- FormatJS (react-intl): heavier ICU setup; i18next is the more common React choice.
- A component library (MUI, Chakra): heavier bundle and harder to match the To Do look.
