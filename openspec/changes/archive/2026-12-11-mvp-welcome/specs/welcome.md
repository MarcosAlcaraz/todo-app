# Spec — welcome

## Requisitos

### R1. Estado de bienvenida en el usuario
El usuario público incluye `welcomeDismissed` (booleano) derivado de `users.welcome_dismissed_at`.
Un usuario recién registrado tiene `welcomeDismissed = false`.

### R2. Descartar la bienvenida
`POST /api/v1/me/welcome/dismiss` con sesión válida fija `welcome_dismissed_at` si era nulo y responde
200 con el usuario (`welcomeDismissed = true`). Repetirlo no cambia la fecha. Sin sesión ⇒ 401.

### R3. Pantalla de bienvenida
Mientras `welcomeDismissed` sea `false`, la web autenticada muestra la bienvenida en lugar de la lista:
texto de que es un proyecto de Fernando Alcaraz, enlace a `https://github.com/MarcosAlcaraz/todo-app` (nueva pestaña,
`rel="noopener noreferrer"`) y botón Continuar. Textos en español e inglés.

### R4. Una sola vez
Tras Continuar no se vuelve a mostrar, aunque el usuario cierre sesión y vuelva a entrar o entre desde otro
navegador, porque el estado vive en la base de datos.

## Escenarios

- AC-60.1.1: registro nuevo ⇒ aparece la bienvenida con texto, enlace y Continuar.
- AC-60.1.2: Continuar ⇒ se ve la lista; tras cerrar sesión y entrar (también desde otro contexto de navegador)
  no aparece la bienvenida.
