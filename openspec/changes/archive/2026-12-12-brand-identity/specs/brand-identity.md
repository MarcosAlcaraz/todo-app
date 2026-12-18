# Spec: brand-identity (change brand-identity)

## Requirement: marca
- Nombre «It's Done - ToDo» en la web (h1, `<title>`, manifiesto PWA), el panel («Administración · It's Done») y la app
  (pantallas; «It's Done» bajo el icono del lanzador).
- Mismo logo en favicon, PWA, cabeceras y APK; icono Android adaptable con capa monocroma.

## Requirement: apariencia elegible
- Tema `system | light | dark` y acento `blue | indigo | teal | green | amber | graphite` (azul por defecto),
  guardados en el dispositivo (localStorage en web y panel, almacenamiento seguro en Android).
- Valores desconocidos guardados se ignoran (se usan los predeterminados).
- Todos los acentos cumplen contraste AA en claro y oscuro.

## Requirement: consistencia
- Colores, radios y tipografía salen de `packages/shared/src/brand.ts`; el CSS compartido coincide (prueba).
- Inter en web, panel y app, sin descargas a terceros.
