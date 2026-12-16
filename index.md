# Idea — Tablero de tareas por estado para equipos

> **Estado: 1.0 — cerrada (2026-12-16).** 32 decisiones confirmadas por el operador. Registro completo con alternativas rechazadas: `docs/ACLARACIONES.md`.
> Siguiente rol: **planner** (trocear v1 con la checklist de la sección 6). Después: **architect** (stack D-09 y job de autocierre).

## 1. Pedido original

> «Sistema web sencillo que emula un kanban board, con 4 secciones: To-do, In Progress, Blocked, Completed; también debe ser dividido por usuarios y un líder de equipo (también admin).»

## 2. Encuadre corregido

Tablero de tareas por estado (no kanban en sentido estricto: no hay límite de WIP). **Varios equipos**; un usuario puede pertenecer a **varios equipos**; cada equipo tiene su propio tablero y su propio sprint activo.

- **Member** — crea tarjetas y solo ve, edita y mueve las suyas. No ve nada de sus compañeros. Puede solicitar categorías a su lead.
- **Lead** — por equipo: ve y mueve todas las del equipo, asigna tarjetas nuevas, reasigna, invita, da de baja miembros, crea/cierra/programa sprints con fechas, gestiona las categorías de su equipo y resuelve solicitudes.
- **Admin** — global y sin acceso al tablero: crea equipos y les asigna un lead, gestiona cuentas (se desactivan, no se borran), categorías globales y permisos de acción, y lee el log de auditoría (toda mutación de datos, sin valores sensibles). **Excepción:** puede *emular* a un member o lead **en solo lectura** para revisar bugs en vivo.

Los sprints tienen fecha de inicio y fin y **se cierran automáticamente** a las 23:59 del último día en la zona horaria del equipo; el lead puede cerrarlos antes y programar el siguiente. Si se cierra sin siguiente programado, nace un **sprint temporal sin fecha de fin** hasta que el lead la defina; solo ese sprint puede quedar sin fecha fin. Cada tarjeta pertenece a un sprint y puede llevar una **categoría** (tipo: diseño, fix, desarrollo, compra, venta…): catálogo global que administra el admin, extensiones por equipo que crea el lead, y activación por equipo de las globales. Sesión con email + contraseña (cookie httpOnly), alta por invitación del lead. Sin tiempo real: polling cada 30 s. .NET + React + PostgreSQL, con Docker para pruebas.

## 3. Auditoría de premisas (supuestos dichos y no dichos)

| Supuesto | ¿Dicho? | Clase | Resolución en el encuadre |
|---|---|---|---|
| 4 columnas: To-do, In Progress, Blocked, Completed | dicho | verificada | Se conserva; Blocked como columna con motivo y origen recordado (D-05) |
| «Dividido por usuarios» | dicho | ambigua | Resuelta: responsable en la tarjeta + visibilidad por rol; el member no ve a sus compañeros (D-04, D-18) |
| «Líder de equipo (también admin)» | dicho | **falsa** | Corregida: dos roles distintos; el admin no es lead (D-02, D-11) |
| «Sistema web sencillo» | dicho | **falsa** | 15 acciones × 3 roles = 45 celdas de autorización (21 permitidas / 24 denegadas), más multi-equipo, sprints con autocierre y fecha opcional solo para el temporal, categorías con solicitudes, log y emulación |
| «Emula un kanban board» | dicho | **falsa como nombre** | Es un tablero de estados; sin límite de WIP no es kanban |
| Un solo equipo | no dicho | **falsa** | N equipos; un usuario en N equipos (D-01) |
| Varios leads por equipo | no dicho | plausible | Confirmado (D-11); el admin asigna al menos uno (D-12) |
| Un responsable por tarjeta | no dicho | plausible | Confirmada (D-06) |
| Alta por invitación del lead | no dicho | desconocida | Confirmada (D-03, D-13): la invitación es membresía |
| Blocked como columna pierde de dónde salió la tarjeta | no dicho | verificada | Motivo + columna de origen (D-05) |
| Lo completado se acumula sin fin | no dicho | **falsa** | Sprints con autocierre; al cerrar, Completed queda como histórico (D-08, D-14, D-15, D-19) |
| No hay categorías | no dicho | contradicha | Tipo de tarjeta; global + extensión por equipo + solicitudes (D-16, D-24, D-28, D-32) |
| No hay sprints | no dicho | contradicha | Entidad Sprint con fechas, autocierre y fecha fin opcional solo para el temporal (D-14, D-19, D-25, D-31) |
| El admin nunca ve el contenido | no dicho | **falsa** | Lo ve en el log (D-17) y, en solo lectura, mientras emula (D-22, D-27) |
| Eliminar una cuenta = borrarla | no dicho | **falsa** | Desactivación; se preservan log y datos (D-30) |

## 4. Decisiones confirmadas (D-01 a D-32)

| ID | Decisión |
|---|---|
| D-01 | N equipos, 1 tablero por equipo; un usuario puede estar en N equipos |
| D-02 | Tres roles distintos: member, lead (por equipo) y admin (global) |
| D-03 | Email + contraseña, cookie httpOnly; el lead invita y el invitado crea su cuenta |
| D-04 | Member solo lo suyo (y solo lo suyo); lead todo lo del equipo; admin no ve el tablero: ve log, categorías, usuarios y permisos |
| D-05 | Blocked es columna; en el detalle se muestra como tag; motivo obligatorio y columna de origen |
| D-06 | Título (≤120), descripción, responsable opcional, posición, timestamps, motivo de bloqueo |
| D-07 | Sin websockets; polling cada 30 s; última escritura gana |
| D-08 | Al cambiar de sprint, lo completado se oculta y queda como histórico / fuente de métricas |
| D-09 | Docker (pruebas), PostgreSQL, .NET + React |
| D-10 | «Listo» = todo lo descrito; v1.x son mejoras posteriores |
| D-11 | Rol por membresía: lead en A y member en B es válido; varios leads por equipo; admin no accede al kanban |
| D-12 | El admin crea el equipo y le asigna un lead; ese lead invita |
| D-13 | Invitación = membresía: si el email no tiene cuenta, el enlace la crea; si ya tiene, inicia sesión y se une. Token de un solo uso |
| D-14 | Sprints por equipo, uno activo, con fecha de inicio y fin configuradas por el lead (fin opcional solo en el temporal, D-31) |
| D-15 | Al cerrar: Completed queda en el sprint cerrado como histórico de solo lectura para el lead; lo no completado pasa al nuevo en la misma columna; v1 no calcula métricas |
| D-16 | Las categorías son el tipo de la tarjeta (diseño, fix, desarrollo, compra, venta, …) |
| D-17 | El log registra toda mutación de datos; solo lo lee el admin; incluye el título de la tarjeta |
| D-18 | El member no ve tarjetas ni contadores de sus compañeros |
| D-19 | El sprint se cierra automáticamente en su fecha fin |
| D-20 | El lead también puede cerrar antes y programar el siguiente sprint |
| D-21 | El lead da de baja de su equipo (no del sistema); desactivar una cuenta es del admin |
| D-22 | La cuenta admin no es miembro de equipos, pero puede emular a un member o lead |
| D-23 | Valores sensibles (contraseñas, hashes, tokens, ids de sesión) no entran al log |
| D-24 | Categorías: catálogo global más extensión por equipo |
| D-25 | Si el sprint se autocierra sin siguiente programado, nace un sprint temporal sin fecha de fin hasta que el lead la defina |
| D-26 | Ciclo `programado → activo → cerrado`; máx. 1 activo y 1 programado; el cierre manual activa el programado; autocierre a las 23:59 (fecha fin inclusive) en la zona horaria del equipo; cierre irreversible en v1 |
| D-27 | La emulación es solo lectura; se registra inicio y fin en el log |
| D-28 | El lead crea las categorías de su equipo; los miembros pueden solicitarlas y esperan confirmación del lead |
| D-29 | El lead activa qué categorías globales usa su equipo; las no activadas no aparecen allí |
| D-30 | «Eliminar cuenta» = desactivación; se conservan log y datos |
| D-31 | La fecha fin opcional aplica **solo al sprint temporal**; todo sprint que crea o programa el lead nace con fecha de inicio y fin. El lead fija o cambia la fecha fin del temporal (queda en el log; si ya pasó, el job cierra en la siguiente evaluación); sin fecha fin no hay autocierre |
| D-32 | Solicitud de categoría: el miembro pide nombre y motivo opcional; el lead aprueba (nace categoría del equipo, activa) o rechaza; estados pendiente/aprobada/rechazada; el miembro ve las suyas; no bloquea crear tarjetas; no vence; solo un lead del equipo resuelve; nombre repetido se rechaza en el acto |

## 5. Entidades y autorización

**Entidades que las decisiones obligan a sostener** (no es diseño): User · Team (con zona horaria) · Membership · Invitation · Sprint (estados; `end_date` opcional solo en el temporal; origen sistema/lead) · Card · Category (global o de equipo + activación por equipo) · CategoryRequest · AuditLog · EmulationSession.

**Matriz de autorización (15 acciones × 3 roles = 45 celdas: 21 permitidas, 24 denegadas)**

| # | Acción | Member | Lead (su equipo) | Admin (global) |
|---|---|---|---|---|
| 1 | Ver tablero | solo sus tarjetas | todas las del equipo | no (solo emulando, #14) |
| 2 | Crear tarjeta | sí (asignada a sí) | sí (elige responsable) | no |
| 3 | Editar contenido | solo propias | todas | no |
| 4 | Mover entre columnas | solo propias | todas | no |
| 5 | Reasignar responsable | no | sí | no |
| 6 | Bloquear / desbloquear | solo propias | todas | no |
| 7 | Gestionar sprints (crear con fechas, cerrar antes, programar, editar fechas) | no | sí | no |
| 8 | Invitar miembro | no | sí | no |
| 9 | Dar de baja a un miembro de su equipo | no | sí | no |
| 10 | Crear equipo / nombrar o revocar lead | no | no | sí |
| 11 | Gestionar cuentas (crear, desactivar, resetear contraseña) | no | no | sí |
| 12 | Gestionar categorías | no | sí, las de su equipo (crear, editar, activar globales, resolver solicitudes) | sí, las globales |
| 13 | Leer log de auditoría | no | no | sí |
| 14 | Emular a un member o lead (solo lectura) | no | no | sí |
| 15 | Solicitar una categoría para su equipo | sí | — (las crea directo) | no |

El chequeo es `(usuario, equipo, rol)`: 12 de las 45 celdas dependen del equipo concreto.

## 6. Criterio de «listo» para v1 (checklist de aceptación, D-10)

Propuesta del ideador para que el planner la convierta en tareas verificables:

**Acceso y cuentas**
1. El admin crea un equipo y le asigna un lead [D-12].
2. El lead invita por email: si el email no tiene cuenta, el enlace permite crear contraseña y queda en el equipo; si ya tiene, inicia sesión y queda en el equipo; token de un solo uso [D-03, D-13].
3. Un usuario puede ser member de un equipo y lead de otro; todo equipo tiene al menos un lead [D-01, D-11, D-12].
4. El lead da de baja a un miembro de su equipo; la cuenta sigue existiendo [D-21].
5. El admin desactiva una cuenta (no la borra); no puede iniciar sesión; su trabajo permanece [D-30].
6. El member no ve tarjetas ni contadores de compañeros; el lead ve todo su equipo [D-04, D-18].

**Tablero y tarjetas**
7. Cuatro columnas fijas; tarjeta con título, descripción, responsable opcional, categoría opcional y motivo de bloqueo [D-05, D-06, D-16].
8. El member crea tarjetas asignadas a sí y edita, mueve o bloquea solo las suyas; el lead mueve, edita, bloquea y reasigna cualquiera del equipo y asigna las nuevas [D-04].
9. Pasar a Blocked exige motivo y recuerda la columna de origen; al desbloquear vuelve a esa columna; el detalle muestra el bloqueo como tag [D-05].
10. Refresco por polling cada 30 s; sin websockets; última escritura gana [D-07].

**Sprints**
11. El lead crea sprints con fecha de inicio y fin; máximo un activo y uno programado [D-14, D-26, D-31].
12. El sprint se autocierra a las 23:59 del último día (fecha fin inclusive) en la zona horaria del equipo [D-19, D-26].
13. El lead puede cerrar antes de la fecha fin; el programado se activa en ese momento [D-20, D-26].
14. Al cerrar (manual o automático): lo completado queda en el sprint cerrado como histórico de solo lectura para el lead; lo no completado pasa al siguiente en la misma columna [D-15, D-08].
15. Si al cerrar no había siguiente programado, el sistema crea un sprint temporal sin fecha fin; el lead se la fija cuando quiera; hasta entonces no se autocierra [D-25, D-31].
16. El sprint cerrado no se reabre en v1; v1 no calcula métricas [D-15, D-26].

**Categorías**
17. El admin gestiona el catálogo global [D-04, D-24].
18. El lead crea y edita las categorías de su equipo y activa qué globales usa su equipo [D-28, D-29].
19. El miembro solicita una categoría; el lead aprueba o rechaza; el solicitante ve el estado [D-32].
20. Máximo una categoría por tarjeta, opcional; una categoría en uso no se borra [D-24/D-32, recomendación aceptada].

**Admin, auditoría y emulación**
21. El admin no ve el tablero; ve el log, y gestiona usuarios, equipos y categorías globales [D-04, D-11].
22. Toda mutación de datos queda en el log con actor, equipo, entidad, antes→después y fecha; nunca valores sensibles; solo lo lee el admin [D-17, D-23].
23. El admin puede emular a un member o lead en solo lectura, con banda visible y registro de inicio y fin en el log; no puede emular a otro admin ni requiere la contraseña del emulado [D-22, D-27].

**Plataforma**
24. Docker para el entorno de pruebas; PostgreSQL; API .NET + SPA React con proxy delante para que la cookie httpOnly viva en el mismo origen [D-09, D-03].
25. Job que evalúa sprints activos con fecha fin vencida, aunque nadie abra la aplicación [D-26, D-31].

## 7. Fuera de v1 (no pedido; no se asume)

- Tiempo real / websockets, notificaciones por correo o push.
- Cálculo de métricas: v1 solo guarda las transiciones para calcularlas en v1.x.
- OAuth, auto-registro abierto, app móvil.
- Prioridad, fecha límite por tarjeta, checklists, comentarios, adjuntos, dependencias.
- Backlog separado o quinta columna, límites de WIP, reapertura de sprints cerrados, sprint abierto creado a mano (sin fecha fin), borrado físico de cuentas, emulación con escritura.

## 8. Pendiente de verificar (no bloquea la idea)

- Versiones exactas de .NET, React y PostgreSQL: las verifica el architect contra documentación oficial [D-09].
- Recuperación de contraseña: depende de si hay correo saliente; sin él, la hace el admin [D-17].
- Dónde corre el job de autocierre y cómo se modela el `timezone` del equipo: decision del architect [D-26].

## 9. Handoff

Idea cerrada. **Siguiente rol: planner** — trocear v1 a partir de la checklist de la sección 6 y las decisiones D-01 a D-32. Después, **architect** para el contrato de la API, el modelo de datos y el job de autocierre con el stack de D-09.
