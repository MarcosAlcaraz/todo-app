# Spec — PWA instalable y modo sin conexión

## Requirement: manifiesto instalable (US 60.2)
- WHEN se pide `/manifest.webmanifest` a la web servida THEN responde JSON con `name`, `start_url`,
  `display: standalone` e íconos de 192×192 y 512×512 px que se descargan como PNG (AC-60.2.1).

## Requirement: pantalla de sin conexión (US 60.2)
- WHEN la web se cargó una vez, el navegador queda sin conexión y se recarga THEN la app abre su pantalla con el
  aviso de sin conexión en lugar del error del navegador (AC-60.2.2).

## Requirement: sin datos sin conexión
- El Service Worker precachea solo el shell de la app; nunca cachea respuestas de `/api`.
