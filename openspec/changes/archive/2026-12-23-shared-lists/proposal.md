# shared-lists

**Objetivo:** que varias personas del mismo servidor compartan una lista y se asignen tareas. Se invita por correo o
por nombre de usuario; la persona invitada acepta y ve la misma lista. En el detalle de una tarea de una lista
compartida aparece «Asignar», con búsqueda entre los miembros de esa lista. API + web + app Android.

Decisiones del propietario (2026-12-23): invitar por **correo o usuario**; la invitación **se acepta** antes de ver la
lista; la **estrella es compartida** (es de la tarea); alcance **API + web + móvil** en esta misma versión.

## User Stories

- **US C1 — Correo en la cuenta** (Usuario)
  1. En «Cuenta» (web y app) puedo poner, cambiar o quitar mi correo. Es opcional y único en el servidor: si otro
     usuario ya lo tiene, se rechaza con un mensaje claro.
  2. El panel de administración muestra y permite editar el correo de cada usuario. El registro acepta un correo
     opcional.
  3. El correo se guarda cifrado (ADR-004) con una huella HMAC para buscarlo y garantizar que es único.
- **US C2 — Invitar** (Propietario de la lista)
  1. Desde una lista mía (no la Entrada) escribo un correo o un usuario exacto y se crea una invitación pendiente.
  2. Si no existe nadie con ese correo o usuario, se muestra «No hay nadie con ese correo o usuario en este servidor».
     No hay autocompletado sobre el servidor entero.
  3. No puedo invitarme a mí mismo ni invitar dos veces a la misma persona. Máximo 20 miembros por lista; máximo 30
     invitaciones por hora por usuario.
- **US C3 — Aceptar o rechazar** (Persona invitada)
  1. Veo mis invitaciones pendientes (lista, quién invita) con «Aceptar» y «Rechazar»; en la web y en la app hay un
     indicador con su número.
  2. Al aceptar, la lista aparece en mi barra lateral, al final, en el nivel superior y con un icono de compartida.
  3. Al rechazar, la invitación desaparece y el propietario ya no la ve como pendiente.
- **US C4 — Usar la lista compartida** (Miembro)
  1. Veo y edito las tareas, subtareas, fechas, prioridad, estrella, notas y repetición, igual que el propietario.
  2. Mis recordatorios y etiquetas sobre esas tareas son míos: los demás no los ven.
  3. Ordeno y archivo la lista compartida en mi barra lateral sin afectar a los demás.
  4. Los cambios de otros aparecen al volver a la pantalla, al recargar y cada 30 s mientras la lista está abierta.
- **US C5 — Miembros** (Propietario y miembros)
  1. En las opciones de la lista veo sus miembros (propietario, aceptados y pendientes).
  2. El propietario puede quitar a un miembro o cancelar una invitación; un miembro puede salir de la lista.
  3. Solo el propietario renombra, cambia el color, borra la lista o invita.
- **US C6 — Asignar** (Miembro o propietario)
  1. En el detalle de una tarea, la sección «Asignar» solo aparece si la lista tiene al menos otra persona que aceptó
     la invitación. Si soy el único, no aparece.
  2. La sección tiene un buscador que filtra por correo o usuario **solo entre los miembros de la lista** mientras
     escribo; elijo a una persona (o a mí) y la tarea queda asignada. Una tarea tiene como máximo una persona asignada.
  3. La tarea asignada muestra las iniciales de la persona en la lista. Puedo quitar la asignación.
  4. Si la persona asignada sale de la lista o la quitan, sus tareas quedan sin asignar.
- **US C7 — Asignadas a mí** (Usuario)
  1. Hay una vista «Asignadas a mí» con las tareas pendientes asignadas a mí, de todas las listas.
  2. Hoy y Próximas incluyen las tareas de las listas compartidas que estén asignadas a mí.
- **US C8 — Borrar cuentas sin perder trabajo ajeno** (Sistema)
  1. Si el administrador borra la cuenta de un miembro, las tareas que creó en listas ajenas pasan al propietario de
     la lista.
  2. Si borra la cuenta de un propietario, sus listas compartidas se borran; el diálogo del panel avisa antes de
     cuántas listas compartidas y miembros afecta.
- **US C9 — Seguridad** (Sistema)
  1. Ningún endpoint devuelve ni modifica una lista, tarea, subtarea, etiqueta o recordatorio de una lista a la que el
     usuario no tiene acceso (404, nunca 403, para no revelar que existe).
  2. Una invitación pendiente no da acceso a la lista.

## Acceptance

| id | Given / When / Then | verify |
|---|---|---|
| C1.1 | Dado un usuario, cuando guarda un correo ya usado por otro, entonces recibe 409 `email_taken` | cmd |
| C1.3 | Dado un correo guardado, la columna en la base no contiene el texto plano | cmd |
| C2.1 | Dado el propietario, cuando invita por correo o usuario existente, entonces se crea una invitación pendiente | cmd |
| C2.2 | Cuando invita a alguien que no existe, entonces 404 `user_not_found` | cmd |
| C3.2 | Dada una invitación, cuando la acepta, entonces la lista aparece en su `GET /lists` | cmd |
| C4.1 | Dado un miembro, cuando crea y completa una tarea en la lista compartida, entonces el propietario la ve | cmd |
| C4.2 | Dado un recordatorio de un miembro, el propietario no lo ve | cmd |
| C5.3 | Un miembro que intenta borrar o renombrar la lista recibe 404 | cmd |
| C6.1 | En la web, la sección «Asignar» no aparece en una lista sin miembros y sí con un miembro aceptado | playwright |
| C6.2 | En la web, escribir parte del correo filtra a los miembros y asignar muestra sus iniciales | playwright |
| C6.4 | Al quitar a un miembro, sus tareas quedan sin asignar | cmd |
| C7.1 | `GET /views/assigned` (nuevo `kind` de `/views/:kind`) devuelve las tareas pendientes asignadas al usuario | cmd |
| C8.1 | Cuando el admin borra la cuenta de un miembro, sus tareas en la lista ajena siguen existiendo, del propietario | cmd |
| C9.1 | Un usuario sin acceso recibe 404 en cada endpoint de listas, tareas, subtareas y recordatorios | cmd |
| C9.2 | Un invitado con invitación pendiente recibe 404 al leer la lista | cmd |

Fuera de alcance: correos salientes (el servidor no tiene SMTP); actualizaciones en vivo (WebSocket); transferir la
propiedad de una lista; asignar a varias personas; asignar subtareas; compartir sublistas como grupo; notificaciones
push al ser asignado (fase siguiente); exportar listas ajenas (el export sigue siendo solo de las listas propias).
