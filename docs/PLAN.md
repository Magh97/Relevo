# Plan de entrega — v1 del tablero de tareas por estado

> **Estado:** plan v1.1 (2026-12-16; respuestas del master A-1 a A-4 incorporadas) · rol: planner.
> **Avance (architect):** P-01 entregado en `docs/ARQUITECTURA.md` + `docs/openapi.yaml`. Pendiente de P-01: pasar el validador OpenAPI (primer comando de P-03). P-03 debe levantar los 4 servicios de ADR-01; P-02 crea **12 tablas** (10 entidades + `team_category_activations` + `sessions`).
> **Insumos:** `index.md` (idea 1.0, checklist de aceptación §6) y `docs/ACLARACIONES.md` (D-01 a D-32, matriz de autorización §2).
> **Alcance:** v1 completo según `index.md` §6; lo de §7 queda fuera. Nada de lo listado en §7 se asume.
> **Despacho:** los roles son *sugeridos*; el reparto y el orden de ejecución los decide el master.

## 1. Resumen

20 subtareas en una cadena casi lineal con tres tramos paralelizables. Primero se fija el contrato y el esquema (P-01, P-02), luego el esqueleto dockerizado (P-03), la sesión (P-04) y la identidad (P-05 a P-07); después la lógica del tablero (P-08 a P-12), la UI (P-13 a P-16) y el cierre (P-17 a P-20).

| Ola | Subtareas (las de la misma ola pueden ir en paralelo si el master lo permite) |
|---|---|
| 0 | P-01 |
| 1 | P-02 ∥ P-03 |
| 2 | P-04 |
| 3 | P-05 |
| 4 | P-06 |
| 5 | P-07 |
| 6 | P-08 ∥ P-09 ∥ P-13 |
| 7 | P-10 |
| 8 | P-11 |
| 9 | P-12 |
| 10 | P-14 |
| 11 | P-15 ∥ P-16 |
| 12 | P-17 |
| 13 | P-18 |
| 14 | P-19 |
| 15 | P-20 |

## 2. Supuestos del plan

1. **Repositorio vacío y sin git.** P-03 inicializa estructura, control de versiones y arranque local.
2. **Sin correo saliente en v1.** La invitación produce un enlace de un solo uso que la UI del lead muestra para copiar y compartir por su medio. No se manda email (coherente con §7 y con D-17: el reseteo de contraseña lo hace el admin).
3. **Admin semilla por variables de entorno** al primer arranque (`ADMIN_EMAIL`, `ADMIN_PASSWORD`); no hay auto-registro.
4. **Zona horaria del equipo** = identificador IANA (`America/Mexico_City`, etc.) en el equipo; la fija el admin al crearlo y el lead puede cambiarla (queda en el log) [D-26].
5. **Job de autocierre dentro de la API** (un solo proceso de aplicación; sin worker extra). El architect lo confirma en P-01; si prefiere otro arranque, solo cambia P-03/P-11.
6. **«Una sentada»** = una sesión de trabajo acotada de un agente: un cambio cohesivo con sus pruebas. Sin estimación en horas (no pedida).
7. **Versiones exactas** de .NET, React y PostgreSQL las fija el architect en P-01 tras verificar documentación oficial [D-09].
8. **Reloj controlable en pruebas** para P-11/P-17 (para el autocierre a las 23:59 de la zona del equipo, incluido DST).
9. **Cada subtarea de dev deja sus pruebas automatizadas** de su criterio de aceptación; el tester (P-17) agrega la suite independiente de la matriz.
10. **Convención horaria (A-4, confirmada por el master).** La aplicación y la base de datos trabajan en **UTC**; en la **frontera front↔API** las fechas viajan en **hora nativa con desplazamiento** (p. ej. `2026-12-16T23:59:00-06:00`, PST/CST/EST…); la UI muestra la hora nativa. La zona horaria IANA del equipo define el instante de las **23:59 del último día**, que el API convierte a UTC antes de guardar/evaluar. Hay una sola frontera de conversión y la fija el contrato de P-01.

**Confirmación del master (2026-12-16):** A-1 sí (enlace de invitación copiado y compartido por el lead, sin SMTP) · A-2 sí (admin semilla por variables de entorno) · A-3 sí (job de autocierre dentro de la API) · A-4 sí, con la convención horaria del punto 10.

## 3. Respuestas del master (2026-12-16) — sin preguntas abiertas

| # | Pregunta | Respuesta | Efecto en el plan |
|---|---|---|---|
| A-1 | ¿El enlace de invitación se copia y comparte desde la UI del lead (sin SMTP)? | Confirmado | Sin cambios: P-06, P-13, P-15 |
| A-2 | ¿Admin semilla por variables de entorno? | Confirmado | Sin cambios: P-03, P-04 |
| A-3 | ¿Job de autocierre dentro de la API? | Confirmado | Sin cambios: P-01, P-03, P-11 |
| A-4 | ¿Zona horaria IANA del equipo? | Confirmado, con convención: **UTC en aplicación y BD; hora nativa en la frontera front↔API (PST, CST, EST…); UI en hora nativa** | Ajustes en P-01, P-02, P-11, P-14, P-17, P-20 |

No quedan supuestos sin confirmar. Las subtareas conservan su numeración; las que cambiaron ya llevan la convención horaria dentro de su alcance y su aceptación.

## 4. Índice de subtareas

| ID | Subtarea | Rol sugerido | Depende de |
|---|---|---|---|
| P-01 | Dossier técnico: contrato de API, modelo de datos y topología | architect | — |
| P-02 | Esquema físico, migración inicial y semilla | dba | P-01 |
| P-03 | Esqueleto dockerizado en origen único y health | dev | P-01 |
| P-04 | Sesión: login, cookie httpOnly, `GET /me` y admin semilla | dev | P-02, P-03 |
| P-05 | Admin: equipos, leads y cuentas | dev | P-04 |
| P-06 | Invitaciones (membresía) y baja de miembro | dev | P-05 |
| P-07 | Auditoría de toda mutación (append-only + exclusiones + lectura) | dev | P-06 |
| P-08 | Sprints: crear, programar, cerrar antes e histórico inmutable | dev | P-05, P-07 |
| P-09 | Categorías: globales, de equipo, activación y solicitudes | dev | P-05, P-07 |
| P-10 | Tarjetas: crear, editar, listar, mover, bloquear y reasignar | dev | P-08, P-09 |
| P-11 | Autocierre por fecha, zona horaria, sprint temporal y arrastre | dev | P-08, P-10 |
| P-12 | Emulación de solo lectura del admin | dev | P-07, P-10 |
| P-13 | UI de acceso, invitación y shell con selector de equipo | ui | P-04, P-06 |
| P-14 | UI del tablero (member y lead), polling 30 s y solicitud de categoría | ui | P-10, P-11, P-13 |
| P-15 | UI de gestión del lead: sprints, miembros, categorías y solicitudes | ui | P-08, P-09, P-11, P-14 |
| P-16 | UI de la consola admin: equipos, cuentas, globales, log y emulación | ui | P-05, P-07, P-09, P-12, P-13 |
| P-17 | Suite independiente: 45 celdas de autorización + reglas de sprint con reloj | tester | P-04 a P-12 |
| P-18 | Revisión de seguridad de la v1 | security | P-16 |
| P-19 | Verificación de la checklist §6 sobre docker compose | qa | P-17, P-18 |
| P-20 | README de operación (arranque, semilla, variables, tz, job) | docs | P-19 |

## 5. Subtareas ordenadas

### P-01 · Dossier técnico: contrato de API, modelo de datos y topología
- **Rol sugerido:** architect · **Depende de:** —
- **Incluye:** verificar versiones de .NET/React/PostgreSQL contra documentación oficial; contrato OpenAPI de todos los endpoints de la checklist §6; modelo de las 10 entidades (User, Team, Membership, Invitation, Sprint, Card, Category, activación equipo-categoría, CategoryRequest, AuditLog, EmulationSession); mapeo de las 45 celdas de autorización a regla de servidor; topología de 4 servicios (db, api, web, proxy) en origen único; dónde corre el job de autocierre y el reloj/huso; **convención horaria de A-4**: aplicación y BD en UTC, frontera front↔API en hora nativa con desplazamiento (PST/CST/EST…), UI en hora nativa, y representación de una fecha de sprint (día de calendario en la zona del equipo) con su instante de cierre.
- **Aceptación:** existe el dossier en `docs/` con el OpenAPI validado por un validador, el modelo que cubre las 10 entidades y la tabla de las 45 celdas cada una con su regla de servidor; la topología nombra los 4 servicios y el origen único de la cookie; el contrato declara el formato de fecha en la frontera (nativo con desplazamiento), el almacenamiento en UTC y un ejemplo de ida y vuelta para una fecha de cierre en CST.

### P-02 · Esquema físico, migración inicial y semilla
- **Rol sugerido:** dba · **Depende de:** P-01
- **Incluye:** DDL/migración, restricciones que el modelo exige (p. ej. un solo sprint activo y uno programado por equipo; integridad de membresía), índices para listados por equipo/sprint, seed de desarrollo.
- **Aceptación:** aplicada sobre una base vacía, la migración crea todas las tablas del modelo con las restricciones del dossier (un segundo sprint activo en el mismo equipo es rechazado por la base) y las marcas de tiempo se guardan en UTC; el seed es idempotente al ejecutarse dos veces: deja admin, un equipo con su lead, un member y un sprint activo.

### P-03 · Esqueleto dockerizado en origen único y health
- **Rol sugerido:** dev · **Depende de:** P-01
- **Incluye:** estructura del repo, `docker-compose` (db, api, web, proxy), Dockerfile de API .NET y de SPA React, proxy que sirve la SPA y reenvía `/api`, endpoint de salud, comando único de pruebas.
- **Aceptación:** `docker compose up --build` levanta los 4 servicios y, contra el proxy en un solo host:puerto, `GET /api/health` responde 200 y `GET /` sirve la SPA.

### P-04 · Sesión: login, cookie httpOnly, `GET /me` y admin semilla
- **Rol sugerido:** dev · **Depende de:** P-02, P-03
- **Incluye:** hash de contraseña, login/logout, cookie httpOnly en el origen único, `/api/me` con roles y equipos del usuario, alta del admin semilla.
- **Aceptación:** `POST /api/auth/login` con las credenciales semilla responde 200 con cookie `HttpOnly` y `GET /api/me` identifica al admin con sus equipos; contraseña incorrecta da 401 y sin cookie `/api/me` da 401.

### P-05 · Admin: equipos, leads y cuentas
- **Rol sugerido:** dev · **Depende de:** P-04
- **Incluye:** crear equipo con zona horaria; asignar, nombrar y revocar leads sin dejar un equipo con cero leads; crear cuentas, desactivarlas (nunca borrar), resetear contraseña; un admin no es miembro de equipos.
- **Aceptación:** por API, el admin crea un equipo con su zona horaria y le asigna un lead; revocar al único lead devuelve error; crea un usuario, lo desactiva (no inicia sesión después) y le resetea la contraseña; una cuenta admin no puede quedar como miembro de un equipo.

### P-06 · Invitaciones (membresía) y baja de miembro
- **Rol sugerido:** dev · **Depende de:** P-05
- **Incluye:** el lead crea invitación (email + equipo) con token de un solo uso con expiración; flujo de aceptación: si el email no tiene cuenta se crea con contraseña, si ya tiene inicia sesión y se une; el lead da de baja a un miembro de su equipo; el token no se puede reutilizar; un lead de otro equipo no invita ni da de baja.
- **Aceptación:** por API, un email nuevo recibe enlace, crea su contraseña y queda como member; el mismo email (ya con cuenta) invitado a otro equipo inicia sesión y queda member de ese equipo; el segundo uso del token falla; tras la baja el ex-miembro ya no ve el tablero del equipo pero su cuenta sigue existiendo.

### P-07 · Auditoría de toda mutación (append-only + exclusiones + lectura)
- **Rol sugerido:** dev · **Depende de:** P-06
- **Incluye:** registro append-only generado por toda escritura de la API (incluidas las de P-05 y P-06, que se retrofitean), con actor, equipo, entidad, identificador, antes→después y fecha; lista explícita de campos excluidos (contraseñas, hashes, tokens, ids de sesión); endpoint de lectura solo para admin.
- **Aceptación:** tras una secuencia crear→editar→desactivar por la API, el log contiene las filas con antes→después y su actor; buscar en el log serializado contraseñas, hashes, tokens o ids de sesión no devuelve coincidencias; `GET /api/audit` responde 403 a no-admin y 200 al admin.

### P-08 · Sprints: crear, programar, cerrar antes e histórico inmutable
- **Rol sugerido:** dev · **Depende de:** P-05, P-07
- **Incluye:** crear sprint (siempre con fecha inicio y fin; queda activo si el equipo no tiene activo, si no queda programado); máximo un activo y uno programado; el lead cierra el activo antes de su fecha fin; al cerrar, el programado se activa en ese momento (se valida que su fecha fin sea futura al programarlo); el sprint cerrado no admite cambios; sin reapertura en v1; el tablero expone el sprint activo y el programado.
- **Aceptación:** por API, el lead crea un sprint con fechas y queda activo; programa otro; al cerrar el activo, el programado pasa a activo; un segundo activo y un programado con fecha fin pasada se rechazan; cerrar un sprint ya cerrado o editar su contenido se rechaza.

### P-09 · Categorías: globales, de equipo, activación y solicitudes
- **Rol sugerido:** dev · **Depende de:** P-05, P-07
- **Incluye:** catálogo global gestionado por admin (crear, renombrar, desactivar; no borrar en uso); categorías de equipo creadas/editadas por su lead; activación por equipo de globales (opt-in: una global no activada no aparece en ese equipo); solicitudes de categoría por un member (nombre + motivo opcional): pendiente/aprobada/rechazada, el solicitante ve las suyas, solo un lead del equipo resuelve, aprobar crea la categoría activa del equipo, nombre repetido se rechaza en el acto, no vence y no bloquea crear tarjetas.
- **Aceptación:** por API, un miembro solicita una categoría y ve su estado; el lead la aprueba y nace activa en el catálogo del equipo; una categoría global no activada no aparece en la lista disponible de ese equipo y tras activarla sí; un no-admin no toca el catálogo global y un lead no toca el catálogo global.

### P-10 · Tarjetas: crear, editar, listar, mover, bloquear y reasignar
- **Rol sugerido:** dev · **Depende de:** P-08, P-09
- **Incluye:** tarjeta con título (≤120), descripción, responsable opcional, posición, una categoría opcional del catálogo disponible del equipo, columna (To-do / In Progress / Blocked / Completed) y motivo de bloqueo + columna de origen; el member crea asignada a sí, edita/mueve/bloquea solo las suyas y solo ve las suyas; el lead crea asignando a otro, ve todo su equipo, reasigna, edita/mueve/bloquea y asigna nuevas; aislamiento entre equipos; pasar a Blocked sin motivo da error; desbloquear devuelve la tarjeta a la columna de origen; el detalle expone el bloqueo como tag.
- **Aceptación:** por API, el member lista solo sus tarjetas y un lead de otro equipo recibe 403/404 sobre tarjetas ajenas; el lead crea una tarjeta asignada a un member, la reasigna y la mueve; pasar a Blocked sin motivo da 400 y con motivo guarda motivo y origen; desbloquear la devuelve a la columna de origen; una categoría fuera del catálogo del equipo o una segunda categoría se rechaza.

### P-11 · Autocierre por fecha, zona horaria, sprint temporal y arrastre
- **Rol sugerido:** dev · **Depende de:** P-08, P-10
- **Incluye:** job que evalúa en UTC los sprints activos con fecha fin vencida; el instante de cierre es el que corresponde a las 23:59 del último día (fecha fin inclusive) en la zona horaria del equipo; la fecha fin cruza la frontera front↔API en hora nativa con desplazamiento; cierre automático con arrastre: lo de Completed queda en el sprint cerrado (histórico de solo lectura para el lead) y lo no completado pasa al sprint nuevo en la misma columna; si no hay programado se crea un sprint temporal sin fecha fin (nombre consecutivo, inicio = momento del cierre); el lead fija o cambia la fecha fin del temporal (queda en el log; si ya pasó, el job cierra en la siguiente evaluación); mientras no tenga fecha fin el job no lo toca y solo el lead puede cerrarlo a mano.
- **Aceptación:** con reloj controlado, un sprint activo con fecha fin se autocierra exactamente a las 23:59 de la zona del equipo (no antes ni a medianoche UTC en un equipo de otro huso), con la fecha fin entrando en hora nativa con desplazamiento y guardada/evaluada en UTC; lo no completado aparece en el siguiente en la misma columna y lo completado queda en el cerrado; sin programado se crea un temporal sin fecha fin que el job no cierra; al fijarle una fecha fin pasada, el job lo cierra en la siguiente evaluación.

### P-12 · Emulación de solo lectura del admin
- **Rol sugerido:** dev · **Depende de:** P-07, P-10
- **Incluye:** el admin inicia emulación de un member o lead; durante la emulación las lecturas del tablero devuelven el alcance del emulado; toda escritura bajo emulación se rechaza; inicio y fin de la emulación quedan en el log; no se puede emular a otro admin; sin emular, el admin no accede al tablero.
- **Aceptación:** por API, un admin emulando a un lead obtiene el tablero de su equipo y cualquier escritura (crear, mover, bloquear, reasignar, cerrar sprint) devuelve 403; sin emular, el tablero le da 403; intentar emular a otro admin se rechaza; el log tiene las filas de inicio y fin de la emulación.

### P-13 · UI de acceso, invitación y shell con selector de equipo
- **Rol sugerido:** ui · **Depende de:** P-04, P-06
- **Incluye:** login, logout; página de invitación (crear contraseña si el email no tiene cuenta, o iniciar sesión y unirse); selector de equipo para usuarios en N equipos; navegación según el rol activo en el equipo elegido.
- **Aceptación:** en el navegador, un invitado nuevo crea su contraseña desde el enlace y entra al tablero; un usuario con dos equipos cambia de equipo con el selector y las opciones de navegación cambian según su rol en cada uno; cerrar sesión vuelve al login.

### P-14 · UI del tablero (member y lead), polling 30 s y solicitud de categoría
- **Rol sugerido:** ui · **Depende de:** P-10, P-11, P-13
- **Incluye:** 4 columnas con el sprint activo (y su fecha fin si la tiene); member ve solo sus tarjetas, lead todas las del equipo; crear/editar tarjeta (título, descripción, responsable para el lead, categoría disponible); mover entre columnas; bloquear pidiendo motivo y desbloquear; tag de bloqueo en el detalle; reasignar (lead); refresco por polling cada 30 s; el member pide categoría y ve sus solicitudes con estado; fechas y horas mostradas en hora nativa del usuario a partir de lo que entrega la API (hora nativa con desplazamiento).
- **Aceptación:** en el navegador, el member ve solo sus tarjetas en las 4 columnas, crea una, la mueve, la bloquea con motivo (tag visible en el detalle) y la desbloquea; el lead ve las del equipo y reasigna; el tablero se actualiza cada 30 s sin recargar; el member envía una solicitud de categoría y la ve con estado pendiente.

### P-15 · UI de gestión del lead: sprints, miembros, categorías y solicitudes
- **Rol sugerido:** ui · **Depende de:** P-08, P-09, P-11, P-14
- **Incluye:** crear/programar/cerrar sprints; fijar la fecha fin del sprint temporal; invitar (mostrar el enlace de un solo uso y su expiración) y dar de baja miembros; categorías del equipo y activación de globales; bandeja de solicitudes para aprobar o rechazar.
- **Aceptación:** en el navegador, el lead completa en la UI: crear un sprint con fechas, programar el siguiente, cerrar el activo antes de tiempo, fijar fecha fin a un temporal, invitar a un email y copiar el enlace, retirar a un miembro, crear una categoría del equipo, activar una global y aprobar una solicitud pendiente.

### P-16 · UI de la consola admin: equipos, cuentas, globales, log y emulación
- **Rol sugerido:** ui · **Depende de:** P-05, P-07, P-09, P-12, P-13
- **Incluye:** equipos (crear con zona horaria, asignar/revocar lead); cuentas (crear, desactivar, resetear contraseña); catálogo global de categorías; visor del log de auditoría con actor, entidad y antes→después; iniciar/salir de emulación con banda visible «Emulando a X» mientras dura.
- **Aceptación:** en el navegador, el admin crea un equipo y le asigna lead, desactiva una cuenta, crea una categoría global, consulta una fila del log con antes→después y, al emular a un member, ve el tablero con la banda «Emulando a X» y sin ningún control de escritura disponible.

### P-17 · Suite independiente: 45 celdas de autorización + reglas de sprint con reloj
- **Rol sugerido:** tester · **Depende de:** P-04 a P-12 (API completa)
- **Incluye:** pruebas de integración contra la API para las 15 acciones × 3 roles de la matriz (`docs/ACLARACIONES.md` §2), incluida la dependencia del equipo en las celdas por membresía; reglas de sprint con reloj controlado (autocierre, programado, temporal, arrastre, fecha fin pasada); conversión de frontera UTC↔hora nativa (p. ej. un sprint con fecha fin en CST se autocierra a las 23:59 CST = 05:59 UTC del día siguiente); doble pasada por `docker compose` limpio.
- **Aceptación:** la suite corre en verde contra el entorno limpio y su reporte marca cada una de las 45 celdas como permitida/denegada coincidiendo con la matriz de `docs/ACLARACIONES.md` §2, más los escenarios de sprint (autocierre a las 23:59 en la zona del equipo, conversión UTC↔hora nativa, temporal sin fecha fin, arrastre en la misma columna) con PASS.

### P-18 · Revisión de seguridad de la v1
- **Rol sugerido:** security · **Depende de:** P-16
- **Incluye:** aislamiento entre equipos (IDOR en tarjetas, sprints, categorías, miembros), cookie/CSRF, tokens de invitación (un solo uso, expiración, no adivinables), emulación sin escrituras, secretos y valores sensibles fuera del log, contraseñas con hash, sesión tras desactivación.
- **Aceptación:** existe un informe de revisión con veredicto y hallazgos por severidad; no queda ningún hallazgo alto/medio abierto sin corregir y con prueba que lo cubra, o justificado explícitamente por el master.

### P-19 · Verificación de la checklist §6 sobre docker compose
- **Rol sugerido:** qa · **Depende de:** P-17, P-18
- **Incluye:** arranque desde cero con `docker compose`, recorrido de los 25 puntos de la checklist de `index.md` §6, verificación manual de los flujos de UI que la suite de API no cubre, evidencia por punto.
- **Aceptación:** el reporte de QA da veredicto PASS/FAIL con evidencia para cada uno de los 25 puntos de `index.md` §6 corriendo desde un entorno limpio, y no queda ningún punto en FAIL.

### P-20 · README de operación (arranque, semilla, variables, tz, job)
- **Rol sugerido:** docs · **Depende de:** P-19
- **Incluye:** arranque desde cero con Docker, variables de entorno (credenciales semilla, conexión a BD), cómo funciona la zona horaria del equipo y la convención horaria (BD y aplicación en UTC, frontera front↔API y UI en hora nativa), cómo corre el job de autocierre, cómo se comparte una invitación sin correo saliente, enlace a la checklist de aceptación.
- **Aceptación:** una persona nueva, siguiendo solo el README, levanta el entorno con `docker compose`, inicia sesión con el admin semilla, crea equipo y lead, y ve el log de auditoría; el README nombra las variables de entorno, la zona horaria del equipo, la convención UTC/hora nativa y el job de autocierre.

## 6. Trazabilidad checklist §6 → subtareas

| Checklist `index.md` §6 | Puntos | Subtareas |
|---|---|---|
| Acceso y cuentas | 1-6 | P-05, P-06, P-13, P-16 |
| Tablero y tarjetas | 7-10 | P-10, P-11, P-14 |
| Sprints | 11-16 | P-08, P-10, P-11 (arrastre), P-15 |
| Categorías | 17-20 | P-09, P-10 (campo en tarjeta), P-14, P-15, P-16 |
| Admin, auditoría y emulación | 21-23 | P-05, P-07, P-09, P-12, P-16 |
| Plataforma | 24-25 | P-03, P-04, P-11 |

Todas las 45 celdas de la matriz se verifican de forma independiente en P-17 y de extremo a extremo en P-19.

## 7. Riesgos y notas de secuencia

- **P-08 ∥ P-09 ∥ P-13** son paralelizables (sprints, categorías, shell UI) si el master quiere acortar; P-10 depende de las dos primeras porque la tarjeta usa sprint y categoría.
- **P-15 ∥ P-16** (UI de lead y de admin) comparten shell de P-13; coordinar los componentes comunes.
- **P-11** (autocierre) necesita reloj controlable en pruebas; sin él, la aceptación no es demostrable. DST y husos distintos al del servidor son el caso de prueba que importa.
- **P-07** se hace después de P-05/P-06: el primer intento de auditoría incluye retrofitar esas mutaciones; quien lo ejecute debe revisar que ningún endpoint de escritura quede sin registrar.
- **P-12** es la única rendija de «admin no ve el tablero»: la aceptación exige 403 en toda escritura bajo emulación y auditoría de inicio/fin.
- **Sin correo saliente**: si el master responde A-1 distinto (hay SMTP), P-06 y P-15 crecen con envío y plantilla; por eso se aisló en un solo supuesto.
- **Convención horaria (A-4):** si una capa mezcla UTC con hora nativa sin una sola frontera de conversión, el autocierre se corre de día. El contrato de P-01 fija la frontera (front↔API en hora nativa con desplazamiento; aplicación y BD en UTC) y P-11/P-17 lo prueban en ambos lados, incluido un huso con DST.

## 8. Siguiente paso

El master decide despacho y paralelismo. Arranque recomendado: **P-01 (architect)**; con el dossier, **P-02 (dba) ∥ P-03 (dev)**. El planner queda disponible para re-trocear cualquier subtarea que en P-01 resulte tener dos entregables o superar una sentada.
