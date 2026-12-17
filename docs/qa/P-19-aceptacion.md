# P-19 — Aceptación de v1 (checklist `index.md` §6) sobre entorno limpio

> Fecha: 2026-12-16/17 (hora local del host; UTC ya 2026-12-17) · Estado: **PASS — 25/25 puntos** (0 FAIL, 0 BLOCKED).
> Método: stack levantado desde cero con `docker compose down -v` + `docker compose up -d --build`; suites independientes (`tests/**`), 12 smokes (`scripts/smoke-*.sh`) en serie, sonda API puntual (`tests/qa-p19/probe-api-acceptance.mjs`) y Chrome headless por CDP (`tests/qa-p19/run-ui-acceptance.mjs`, 88 checks).
> Evidencia cruda: `tests/qa-p19/reports/` (salidas, exit codes y resumen de suites/smokes).

## 1. Entorno limpio

- `docker compose down -v` eliminó contenedores, redes y volumen `tablero_pgdata`; `docker compose up -d --build` recreó todo con imágenes cacheadas. `db` healthy y `api`, `web`, `proxy` arriba; `GET http://localhost:8080/api/health` → `{"status":"ok"}`. Log: `tests/qa-p19/reports/00-reset.log`.
- Esquema nuevo verificado en PostgreSQL (`docker compose exec db psql ...`):
  - `memberships.lead_kind` con `ck_memberships_lead_kind` y `ck_memberships_lead_kind_pair`.
  - Índices únicos parciales `ux_memberships_one_principal_per_team` y `ux_memberships_one_successor_per_team`; 39 índices en `public`.
  - Índices de la v1 presentes (`ux_sprints_one_active`, `ux_sprints_one_scheduled`, `uq_invitations_token_hash`, `ux_emulations_open_per_admin`, `ix_audit_*`, etc.).
- Seed de dev presente: `admin@example.com` (admin semilla por entorno), `admin@demo.local`, `lead@demo.local`, `member@demo.local`; equipo `Equipo Demo` (`America/Mexico_City`); 1 sprint activo (`number=1`, `end_on 2027-01-15`); 2 categorías; 0 tarjetas.
- Contraseñas de `lead@demo.local` y `member@demo.local` reseteadas a `Demo-Password-2026` por API admin (`POST /api/admin/users/{id}/password-reset` → HTTP 204; login OK con ambos). Log: `tests/qa-p19/reports/01-demo-passwords.log`.
- Al terminar la tarea el stack quedó **arriba** (`api`, `db` healthy, `proxy`, `web`; health `{"status":"ok"}`).

## 2. Suites y smokes

| Suite / script | Resultado | Evidencia |
|---|---|---|
| `node tests/authz/run-authz.mjs` | **PASS** exit 0 — matriz **45/45** (21 permitidas / 24 denegadas) + extras **6/6** | `reports/suite-authz.txt` (`suite-authz.exit`=0) |
| `node tests/sprints/run-sprints.mjs` | **PASS** exit 0 — **27/27** (tick1 3.0 s, tick2 30.2 s, total 34.9 s) | `reports/suite-sprints.txt` (`suite-sprints.exit`=0) |
| `node tests/e2e/run-e2e.mjs` | **PASS** exit 0 — **10/10** (Chrome headless, 5.8 s) | `reports/suite-e2e.txt` (`suite-e2e.exit`=0) |
| `scripts/smoke.sh` | **PASS** exit 0 | `reports/smoke.txt` |
| `scripts/smoke-auth.sh` | **PASS** exit 0 | `reports/smoke-auth.txt` |
| `scripts/smoke-admin.sh` | **PASS** exit 0 | `reports/smoke-admin.txt` |
| `scripts/smoke-invitations.sh` | **PASS** exit 0 | `reports/smoke-invitations.txt` |
| `scripts/smoke-audit.sh` | **PASS** exit 0 | `reports/smoke-audit.txt` |
| `scripts/smoke-categories.sh` | **PASS** exit 0 | `reports/smoke-categories.txt` |
| `scripts/smoke-cards.sh` | **PASS** exit 0 | `reports/smoke-cards.txt` |
| `scripts/smoke-emulation.sh` | **PASS** exit 0 | `reports/smoke-emulation.txt` |
| `scripts/smoke-lead-succession.sh` | **PASS** exit 0 | `reports/smoke-lead-succession.txt` |
| `scripts/smoke-members.sh` | **PASS** exit 0 | `reports/smoke-members.txt` |
| `scripts/smoke-sprints.sh` | exit 1 — **artefacto de fecha Git Bash/MSYS**, no producto (ver §5) | `reports/smoke-sprints.txt` |
| `scripts/smoke-autoclose.sh` | exit 1 — **mismo artefacto de fecha Git Bash/MSYS**, no producto (ver §5) | `reports/smoke-autoclose.txt` |
| `tests/qa-p19/probe-api-acceptance.mjs` | **PASS** exit 0 — **11/11** | `reports/probe-api.txt` (`probe-api.exit`=0) |
| `tests/qa-p19/run-ui-acceptance.mjs` (Chrome headless CDP) | **PASS** exit 0 — **88/88** (70.6 s) | `reports/ui-acceptance.txt` (`ui-acceptance.exit`=0) |

Notas de ejecución: los smokes se corrieron **en serie** (comparten sesión admin/emulación). La sonda API confirmó en el mismo entorno limpio, sobre un equipo nuevo con lead, que `POST /sprints` con `endOn` de ayer local devuelve **422 `SPRINT_END_IN_PAST`**, el tercer sprint devuelve **409 `SPRINT_ALREADY_SCHEDULED`**, fechas invertidas **422 `VALIDATION_ERROR`**, `DELETE` de categoría en uso **405** (no hay borrado), tarjeta sin categoría 201, y última escritura gana (`PATCH A → PATCH B → GET B`).

## 3. Flujos UI verificados en Chrome headless (CDP)

Script: `tests/qa-p19/run-ui-acceptance.mjs` (Chrome real headless, viewport 1280×800 y luego 900×768; sesiones limpiando cookies entre usuarios; datos propios con sufijo `12fqu-2p49`). Salida completa en `reports/ui-acceptance.txt`.

1. **`/login` real** — PASS: admin `admin@example.com` → `/admin` (consola Equipos, sin tablero); `lead@demo.local` → `/t/…` con `#team-switch` «Equipo Demo · Lead» y nav Tablero/Sprints/Miembros/Categorías/Solicitudes; `member@demo.local` → shell con «Equipo Demo · Member» y nav sólo Tablero/Solicitudes.
2. **Invitación** — PASS: lead invita por UI (Miembros) 3 emails; diálogo «Invitación creada» con aviso de un solo uso, `#invite-url` y «Copiar enlace» → «Enlace copiado»; revocar con confirmación → estado `Revocada`; en contexto limpio: cuenta nueva crea contraseña y queda `member` (verificado con `/api/me`), token reusado muestra «ya fue utilizada»/«no válida», enlace inválido y revocado y **vencido** (invitación desechable con `expires_at` pasado en BD de dev) muestran su mensaje; cuenta existente muestra formulario de login y al iniciar sesión queda `member` del equipo.
3. **Tablero** — PASS: lead ve «Todas las tarjetas del equipo», crea tarjetas con responsable+categoría y sin responsable; mueve To-do→In Progress; bloquea con validación de motivo vacío y motivo obligatorio; detalle muestra tag «Bloqueada», motivo y «Vuelve a: In Progress»; reasigna ida y vuelta; desbloquea volviendo a In Progress; member ve «Sólo sus tarjetas», ve su tarjeta y **no** la del lead, detalle sin «Reasignar», formulario de nueva tarjeta sin campo «Responsable», crea tarjeta asignada a sí; **polling**: 1 `GET /board` nuevo tras 31,5 s sin recargar (`any-stay`, `fetches=1`); sin `WebSocket`/`EventSource` en `web/src`.
4. **Lead** — PASS:
   - *Sprints*: crear Sprint 1 activo con fechas y Sprint 2 programado; cerrar Sprint 1 con confirmación `btn--danger` que menciona el programado e irrevocabilidad → Sprint 2 activo; cerrar Sprint 2 sin programado con aviso de temporal → Sprint 3 `Temporal (sistema)` «Sin fecha de fin»; «Fijar fecha de fin» → «Cambiar fecha de fin» con fecha visible; histórico «Ver detalle» sólo muestra botón «Cerrar» (solo lectura).
   - *Miembros*: invitar con enlace de una sola vez + copiar, revocar con confirmación, dar de baja member con confirmación `btn--danger` que aclara que la cuenta sigue existiendo; la cuenta sigue pudiendo iniciar sesión y queda sin el equipo.
   - *Categorías*: crear propia, duplicado → alerta 409 `CATEGORY_NAME_DUPLICATE`, activar global → «Activada en el equipo · Disponible».
   - *Solicitudes*: member envía 3 solicitudes por UI y las ve Pendientes; lead aprueba (Aprobada sin acciones), intenta aprobar duplicado → 409 `CATEGORY_NAME_DUPLICATE` y sigue Pendiente con acciones, rechaza (Rechazada sin acciones); member ve los estados finales Aprobada/Pendiente/Rechazada.
5. **Admin** — PASS: *Equipos* crear con timezone `America/Mexico_City`, asignar lead principal, designar sucesor (`En preparación`), promover con confirmación `btn--danger` (texto cruzado), «Retirar lead principal» deshabilitado con ayuda sin sucesor, designar y retirar sucesor; *Cuentas* crear 4 cuentas, resetear contraseña (nueva funciona, vieja 401), desactivar con confirmación `btn--danger` (fila Inactiva, login 401), reactivar (Activa); *Categorías globales* crear, duplicado 409 `CATEGORY_NAME_DUPLICATE`, desactivar (Inactiva) y reactivar (Activa); *Auditoría* fila expandible con detalle Antes/Después en dos paneles `<pre>`; *Emulación* iniciar sobre member → banda «Emulando a … — solo lectura» + «Equipos para abrir el tablero» → «Abrir tablero» → aviso solo lectura, sin «Nueva tarjeta», detalle sólo «Cerrar» → «Salir de emulación» vuelve a `/admin` y `/api/me` devuelve `emulation: null`.
6. **Layout 900×768** — PASS en las 10 pantallas: admin Equipos/Cuentas/Categorías globales/Log de auditoría/Emulación (`scrollWidth=885 ≤ innerWidth=900`) y lead Tablero/Sprints/Miembros/Categorías/Solicitudes (`900/900/885/885/900 ≤ 900`), sin scroll horizontal de página.

También se verificó en navegador que el E2E de `tests/e2e/run-e2e.mjs` (10/10) sigue pasando en el entorno limpio: login lead, crear/mover/bloquear/desbloquear, logout y member sólo sus tarjetas.

## 4. Tabla de los 25 puntos (`index.md` §6)

| # | Punto | Resultado | Evidencia | Cómo se verificó |
|---|---|---|---|---|
| 1 | Admin crea equipo y le asigna lead | **PASS** | UI 5B: equipo `P19 Equipo 12fqu-2p49` con `America/Mexico_City`, lead principal asignado; `smoke-admin` exit 0; authz 45/45 (acción 10) | Chrome CDP + smoke + suite authz |
| 2 | Lead invita: email nuevo crea contraseña y queda en equipo; existente inicia sesión y se une; token de un solo uso | **PASS** | UI 2A/2B 7 checks PASS (nueva, existente, reuso, inválido, revocado, vencido, copiar); `smoke-invitations` exit 0; authz acción 8 | Chrome CDP + smoke + suite authz |
| 3 | Usuario member de un equipo y lead de otro; todo equipo al menos un lead | **PASS** | authz extras 6/6 (usuario mixto member A / lead B); `smoke-admin` (principal obligatorio `PRIMARY_LEAD_REQUIRED`, sucesor/relevo); `smoke-lead-succession` exit 0; UI 5B sucesor/promover/retirar | Suite authz + smokes + Chrome CDP |
| 4 | Lead da de baja a member de su equipo; la cuenta sigue existiendo | **PASS** | UI 4C: confirm `btn--danger`, desaparece del roster, login 200 y `/me` sin el equipo; `smoke-invitations` (baja 204, login sigue 200); authz acción 9 | Chrome CDP + smoke + suite authz |
| 5 | Admin desactiva cuenta (no borra); no inicia sesión; su trabajo permanece | **PASS** | UI 5A: fila Inactiva, login API 401, Reactivar vuelve a Activa; `smoke-admin`; `smoke-audit` conserva log; authz acción 11 | Chrome CDP + smokes + suite authz |
| 6 | Member no ve tarjetas ni contadores de compañeros; lead ve todo su equipo | **PASS** | E2E 10/10 (member no ve tarjeta del lead); UI 3A/3B (lead ve todas; member ve Card A y no Lead Only); `smoke-cards` (boards); authz acción 1 | Chrome CDP (E2E + P-19) + smoke + authz |
| 7 | Cuatro columnas fijas; tarjeta con título, descripción, responsable opcional, categoría opcional y motivo de bloqueo | **PASS** | UI 3A: 4 columnas, Card A con título/descripción/categoría/responsable, Card B sin responsable; probe 11/11 (tarjeta sin categoría 201); `smoke-cards` exit 0 | Chrome CDP + probe + smoke |
| 8 | Member crea asignadas a sí y edita/mueve/bloquea sólo las suyas; lead mueve/edita/bloquea/reasigna y asigna nuevas | **PASS** | UI 3A/3B (lead crea asigna, mueve, bloquea, reasigna; member sin campo Responsable crea asignada a sí, sin Reasignar); E2E 10/10; authz acciones 2–6; `smoke-cards` | Chrome CDP + authz + smoke |
| 9 | Pasar a Blocked exige motivo y recuerda origen; desbloquear vuelve a esa columna; detalle muestra tag | **PASS** | UI 3A: validación motivo vacío, Blocked con motivo, detalle tag «Bloqueada» + «Vuelve a: In Progress», «Desbloquear → In Progress» vuelve a In Progress; E2E 10/10; `smoke-cards` | Chrome CDP + E2E + smoke |
| 10 | Polling cada 30 s; sin websockets; última escritura gana | **PASS** | UI 3A: 1 `GET /board` en 31,5 s sin recargar (`mark=stay`, `fetches=1`); `grep WebSocket/EventSource` en `web/src` sin resultados; `BoardPage` `setInterval(…, 30000)`; probe: PATCH A→PATCH B→GET B; authz/smoke sin tiempo real | Chrome CDP + probe + inspección de código |
| 11 | Lead crea sprints con inicio y fin; máx. 1 activo y 1 programado | **PASS** | UI 4A: Sprint 1 activo y Sprint 2 programado con fechas; probe: tercer sprint 409 `SPRINT_ALREADY_SCHEDULED`, fechas invertidas 422; suite-sprints 27/27; `smoke-sprints` falló sólo por fecha MSYS (ver §5) | Chrome CDP + probe + suite-sprints |
| 12 | Autocierre a las 23:59 del último día (inclusive) en zona del equipo | **PASS** | `suite-sprints` 27/27 (tick real: `endsAt` = 00:00 del día siguiente local `-06:00`, cierre `closedBy=null`, `movedCards`); `smoke-autoclose` falló por fecha MSYS (ver §5) | Suite-sprints contra job real |
| 13 | Lead cierra antes de fecha fin; el programado se activa en ese momento | **PASS** | UI 4A: confirm danger «Cerrar Sprint 1» → Sprint 2 activo + aviso «Sprint 1 cerrado.»; `suite-sprints` 27/27; `smoke-sprints` (cierre/activación pasos previos OK) | Chrome CDP + suite-sprints |
| 14 | Al cerrar: completado queda en sprint cerrado como histórico solo lectura; no completado pasa al siguiente en la misma columna | **PASS** | UI 4A: histórico «Ver detalle» sólo `Cerrar`; `suite-sprints` 27/27 (completed en cerrado; blocked pasa conservando columna/motivo/origen; `movedCards`); `smoke-cards` (cierre mueve 2, cerrado 409 `SPRINT_CLOSED`) | Chrome CDP + suite-sprints + smoke |
| 15 | Si no había siguiente programado nace temporal sin fecha fin; lead la fija; hasta entonces no autocierra | **PASS** | UI 4A: cierre Sprint 2 sin programado → Sprint 3 `Temporal (sistema)` «Sin fecha de fin», «Fijar fecha de fin» → «Cambiar fecha de fin» con fecha; `suite-sprints` 27/27 (temporal 3/4, `endOn/endsAt null`); `smoke-autoclose` cubre mismo flujo (artefacto fecha) | Chrome CDP + suite-sprints |
| 16 | Sprint cerrado no se reabre en v1; v1 no calcula métricas | **PASS** | `suite-sprints` 27/27 paso 6: PATCH/segundo close sobre cerrado → 409 `SPRINT_CLOSED`; UI histórico solo lectura; sin pantallas de métricas en `web/src` | Suite-sprints + Chrome CDP + inspección |
| 17 | Admin gestiona catálogo global | **PASS** | UI 5C: crear (Activa), duplicado 409 `CATEGORY_NAME_DUPLICATE`, desactivar/reactivar; `smoke-categories` exit 0; authz acción 12; UI muestra que nunca se borra | Chrome CDP + smoke + authz |
| 18 | Lead crea y edita categorías de su equipo y activa globales | **PASS** | UI 4B: crear propia, duplicado 409, activar global («Activada en el equipo · Disponible»); `smoke-categories` (PATCH renombrar y duplicados, opt-in global); authz acción 12 | Chrome CDP + smoke + authz |
| 19 | Member solicita categoría; lead aprueba o rechaza; solicitante ve estado | **PASS** | UI 3B/4D/4E: member envía 3 (Pendientes), lead aprueba (Aprobada), duplicado 409 `CATEGORY_NAME_DUPLICATE` sigue Pendiente, rechaza (Rechazada); member ve Aprobada/Pendiente/Rechazada; `smoke-categories` exit 0; authz acción 15 | Chrome CDP + smoke + authz |
| 20 | Máx. una categoría por tarjeta, opcional; categoría en uso no se borra | **PASS** | UI 3A/3B: tarjeta con y sin categoría, una por tarjeta; probe: tarjeta sin categoría 201, `DELETE` categoría en uso → 405; `smoke-categories` (sólo renombrar/activar, sin borrado; `DELETE` de activación); UI no ofrece «Borrar» | Chrome CDP + probe + smoke |
| 21 | Admin no ve tablero; ve log y gestiona usuarios, equipos y categorías globales | **PASS** | UI 1 (admin sólo consola, sin tablero); UI 5A–5D; `smoke-admin`, `smoke-audit`, `smoke-categories`; authz 45/45 (admin denegado en acciones de tablero, `GET /cards/{id}` 404) | Chrome CDP + smokes + authz |
| 22 | Toda mutación queda en log con actor, equipo, entidad, antes→después y fecha; nunca sensibles; sólo admin | **PASS** | UI 5D: fila + `Ver detalle` con paneles Antes/Después en JSON; `smoke-audit` exit 0 (filtros, paginación, sin hashes/tokens/campos sensibles); `smoke-emulation`/`smoke-lead-succession` auditan; authz acción 13 | Chrome CDP + smokes + authz |
| 23 | Admin emula member o lead solo lectura, banda visible, registro inicio/fin; no admin; sin contraseña del emulado | **PASS** | UI 5E: emular member → banda «Emulando a … — solo lectura», tablero solo lectura sin controles de escritura, salir → `emulation:null`; authz acción 14 (member y lead; escritura 403 `EMULATION_READ_ONLY`; admin 422 `TARGET_NOT_ELIGIBLE`); `smoke-emulation` exit 0 (5 create + 5 update auditados) | Chrome CDP + authz + smoke |
| 24 | Docker para pruebas; PostgreSQL; API .NET + SPA React con proxy delante; cookie httpOnly mismo origen | **PASS** | Reset limpio: 4 servicios (`db` postgres:18.7, `api` .NET, `web` nginx React, `proxy` caddy :8080); `smoke.sh` exit 0 (HTML 200); `smoke-auth` exit 0 (cookie `HttpOnly; SameSite=Lax`, logout invalida); `docker-compose.yml` | Docker + smokes + inspección |
| 25 | Job que evalúa sprints activos con fecha fin vencida aunque nadie abra la aplicación | **PASS** | `SprintAutoCloseJob : BackgroundService` registrado en `Program.cs`; `suite-sprints` 27/27 con tick real del job sin abrir SPA (cierre automático, activa programado, temporal, auditoría `actorKind=system`, `closedBy=null`); `smoke-autoclose` falló por fecha MSYS (ver §5) | Suite-sprints contra job real + inspección |

**Resumen: 25 PASS · 0 FAIL · 0 BLOCKED.**

## 5. Bugs y observaciones

**Bugs de producto: ninguno.** No se encontró ningún FAIL de v1 en los 25 puntos ni en los flujos UI.

1. **Observación de harness (no bloquea, no es producto): `smoke-sprints` y `smoke-autoclose` fallan en Git Bash/MSYS de Windows por la fecha.** Ambos scripts calculan `TODAY="$(TZ=America/Mexico_City date +%Y-%m-%d)"`; en este Git Bash `TZ=America/Mexico_City date` ignora el huso IANA y devuelve la fecha UTC (`2026-12-17`), cuando en `America/Mexico_City` aún era `2026-12-16` 21:38. Consecuencias: `smoke-sprints` envía `endOn` = día local actual (no pasado) y recibe 409 `SPRINT_ALREADY_SCHEDULED` donde esperaba 422; `smoke-autoclose` fija `endOn` = hoy local cuyo `endsAt` sigue siendo futuro y el job (correctamente) no cierra. La suite Node `tests/sprints/run-sprints.mjs` (calcula fechas con `Intl.DateTimeFormat` en la zona del equipo) pasa 27/27 en el mismo entorno y la sonda API confirma 422 `SPRINT_END_IN_PAST` para ayer local. Se recomienda que los smokes calculen la fecha con Node/`Intl` (o documentar GNU `date`/WSL); no se modificaron los scripts por regla de la tarea.
2. **Observación menor de UI (heredada de P-15):** la página pública `/invite/{token}` muestra el vencimiento en UTC (`formatExpiration` fuerza `timeZone: 'UTC'`), a diferencia de la convención de hora nativa del resto de la UI. Cosmético, no bloquea.
3. **Datos de prueba en dev:** el entorno limpio recibió datos desechables de las suites/smokes/sonda/UI (equipos y usuarios con sufijos `authz-`, `sprints-`, `e2e-`, `p19…`, `probe…`); la API no tiene borrado de equipos/usuarios y no se limpió la BD. El stack quedó arriba y sano (`/api/health` OK).

## 6. Veredicto global

**PASS — v1 apta para release.** Los 25 criterios de `index.md` §6 se cumplen sobre un entorno recreado desde cero, con evidencia ejecutada de API, suites, smokes (10/12 directos + 2 con artefacto de fecha del harness cubiertos por `suite-sprints` y sonda API) y navegador real (Chrome headless/CDP, 88/88 checks). Sin bugs de producto abiertos.
