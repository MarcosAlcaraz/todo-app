# Spec — estrella (importante)

## Requirement: marcar con estrella (US 40.2)
- WHEN el usuario hace clic en la estrella de una tarea THEN la estrella queda rellena y el valor
  persiste tras recargar (AC-40.2.1).

## Requirement: quitar la estrella (US 40.2)
- WHEN el usuario hace clic en la estrella de una tarea con estrella THEN la tarea deja de ser importante,
  también tras recargar (AC-40.2.2).

## Requirement: la estrella no mueve la tarea
- Cambiar `starred` no modifica `position` ni `completed`.
