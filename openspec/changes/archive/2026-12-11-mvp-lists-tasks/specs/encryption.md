# Spec — cifrado de datos de usuario

## Requirement: texto cifrado en reposo (US 30.6)
- WHEN se crea una tarea `Comprar leche` con notas THEN `title_enc`, `notes_enc` y `name_enc` de la lista
  no contienen el texto en claro (AC-30.6.1).
- WHEN se hace `pg_dump` THEN ningún título, nota ni nombre de lista aparece en claro (AC-30.6.2).
- WHEN el usuario pide sus tareas THEN las recibe descifradas (AC-30.6.3).
- WHEN un valor cifrado fue alterado en la base THEN la API detecta la alteración (AES-256-GCM con AAD),
  registra el error sin el valor y no devuelve el dato (AC-30.6.4).
- WHEN falta `DATA_ENCRYPTION_KEY` o no son 32 bytes en base64 THEN la API no arranca y el mensaje lo dice (AC-30.6.5).
