# Plan de entrega — v1 del tablero de tareas por estado

> **Estado:** plan v1.1 (2026-12-16; respuestas del master A-1 a A-4 incorporadas) · rol: planner.
> **Avance (2026-12-16): P-01 a P-20 entregados y verificados; v1 completa (P-18 cerrado con fixes `4f75a68`+`25d06e8`; P-19 PASS 25/25; P-20 README de operación en la raíz). Deuda v1 resuelta (P-21/P-22): auditoría con lista blanca por entidad, `/invite` en hora nativa, maqueta v1.2 sincronizada. Marca (2026-12-17): «Relevo» (D-35), rename en UI/README/docs (P-23/P-24); conceptos de marca (`docs/brand/CONCEPTOS.md`, brand) y decisiones Q1–Q8 aceptadas (P-25/P-26: portada del README + maqueta v1.3).**
> **Compuerta de UI (decisión del master, 2026-12-16; versionado 2026-12-16):** antes de implementar pantallas, el rol **ui** entrega una **maqueta** versionada en `docs/design/vX.Y/` (p. ej. `v1.1`, `v1.2` tras cada ronda de observaciones) como HTML + CSS + JS limpio con interactividad básica, sin dependencias ni red, más `docs/design/vX.Y/NOTAS.md` (vistas/estados cubiertos, decisiones, lista numerada de cambios propuestos) y `docs/design/README.md` (índice y changelog de versiones). El operador revisa la versión, pide ajustes o la valida; recién con la versión validada **dev** implementa en `web/**`. Aplica a P-13 a P-16.
> **Cambio post-cierre (2026-12-16):** **C-01 y C-02 cerrados y verificados** (commits `4bdbcc8` y `096d69d` en `task/C-02`); **C-03 cerrada**: maqueta `docs/design/v1.1` validada por el operador → compuerta de UI cumplida y **P-13 desbloqueado** (implementación en `web/**`). Detalle en §9.
> - P-01: `docs/ARQUITECTURA.md` + `docs/openapi.yaml`; lint `@redocly/cli@2.94.0` → válido, 0 errores, 58 warnings semánticos.
> - P-02: `db/migrations/0001_schema.sql`, `db/seed/dev_seed.sql`, `db/README.md`; aplicado por el init de Postgres: **12 tablas**, seed idempotente (3 usuarios / 2 membresías / 1 sprint), `audit_log` rechaza UPDATE con SQLSTATE 55000. (Commit `6483da0`, `Task: P-02`.)
> - P-03: 4 servicios en origen único; `docker compose up -d --build` con `db` healthy y sólo `proxy` publicando `8080:80`; `scripts/smoke.sh` OK (`/api/health` → `{"status":"ok"}`, `/` → HTML 200). Rama `task/P-03`, commit `0e4764d`. Sin remoto: sin push.
> - P-04: `POST /api/auth/login` (cookie `tablero_session` HttpOnly + SameSite=Lax, token 256 bits sólo en cookie, SHA-256 en `sessions`, 12 h), `POST /api/auth/logout`, `GET /api/me`; Argon2id PHC; errores `application/problem+json` con códigos estables; admin semilla por entorno idempotente. `scripts/smoke-auth.sh` OK; 16 unit tests en verde; tras `restart api`, `admin@example.com` sigue en 1 (total 4 usuarios). Rama `task/P-04`, commit `44ddac8` (`Task: P-04`). ADR-09 (API First) registrado en `ARQUITECTURA.md`.
> - P-05: admin de equipos/leads/cuentas: `GET/POST /admin/teams`, `PATCH /admin/teams/{id}` (cambio de zona recalcula `ends_at` de sprints activo/programado: 06:00Z → 05:00Z → 06:00Z verificado con psql), `POST/DELETE /admin/teams/{id}/leads` (`LAST_LEAD_REQUIRED`, `ADMIN_NOT_MEMBER`), `/admin/users` (alta con Argon2id, activar/desactivar con revocación de sesiones, `CANNOT_DEACTIVATE_SELF`, `password-reset`). `scripts/smoke-admin.sh` OK; 34 unit tests. Rama `task/P-05`, commit `823a4bb` (`Task: P-05`). AD-17 y AD-18 en `ARQUITECTURA.md` §10.
> - P-06: invitaciones como membresía: `POST/GET/DELETE /teams/{id}/invitations` (token 256 bits sólo en `inviteUrl` `{PUBLIC_BASE_URL}/invite/{token}`, SHA-256 en `invitations.token_hash`, 7 días), `GET /invitations/{token}` público, `POST /invitations/{token}/accept` (crea cuenta+sesión si no existe; si existe exige sesión del mismo email) y `DELETE /teams/{id}/members/{userId}` (sólo `member`; al lead lo revoca el admin). `scripts/smoke-invitations.sh` OK (un solo uso, `INVITATION_EXPIRED/REVOKED/USED/PENDING`, `EMAIL_MISMATCH`, `ADMIN_CANNOT_JOIN`, `ALREADY_MEMBER`, 403/404 por rol/equipo); 34 unit tests. Rama `task/P-06`, commit `4b8b537` (`Task: P-06`).
> - P-07: auditoría de toda mutación con `AuditWriter` transaccional (lista blanca); retrofits de P-05/P-06 (equipos, usuarios, membresías, invitaciones, recálculo de `endsAt` de sprints, admin semilla como `system`); `GET /api/audit` sólo admin con filtros/paginación. `scripts/smoke-audit.sh` OK (sin `$argon2`, placeholder, tokens, `token_hash`, hashes ni sesiones en el JSON del log); 50 unit tests. Rama `task/P-07`, commit `22fb9aa` (`Task: P-07`). `X-Timezone` no se honra aún en `/audit` (UTC `Z`): ver AD-20.
> - P-08: ciclo de vida de sprints: `GET/POST /teams/{id}/sprints`, `GET/PATCH …/{sprintId}`, `POST …/close`; `endsAt = (endOn+1) 00:00 zona equipo` con offset (`-06:00`; `X-Timezone` → `-05:00`), `SPRINT_END_IN_PAST`, único activo/programado, el programado activado sobrescribe `startOn` local, cierre sin programado crea el temporal `origin=system` (`endOn/endsAt null`), tarjetas no `completed` arrastradas conservando columna (`movedCards`), cerrado inmutable (`SPRINT_CLOSED`), auditoría por sprint y por tarjeta movida. `SprintClosureService.CloseActiveAsync(…, AuditActor, closedBy)` reutilizable por el job de P-11. `scripts/smoke-sprints.sh` OK; 59 unit tests. Rama `task/P-08`, commit `2ee9ddb` (`Task: P-08`).
> - P-09: categorías: globales del admin (`GET/POST /admin/categories`, `PATCH …/{id}`, nunca se borran), del equipo y activación opt-in del lead (`GET/POST /teams/{id}/categories`, `PATCH …/{categoryId}`, `PUT/DELETE …/global-categories/{categoryId}`; el lead ve globales+propias con `activated/available`, el member sólo disponibles), solicitudes (`GET/POST /teams/{id}/category-requests`, `approve/reject`; duplicado al crear o aprobar → 409 `CATEGORY_NAME_DUPLICATE` y la solicitud sigue `pending`), auditoría en cada mutación. `scripts/smoke-categories.sh` OK; 70 unit tests. Rama `task/P-09`, commit `ff11b23` (`Task: P-09`). Notas: `entityId` de activación = `"{teamId}:{categoryId}"` (PK compuesta); nombres con sufijo único en smokes para ser repetibles.
> - P-10: tarjetas y tablero: `GET /teams/{id}/board` (member: activo, sólo propias, `nextSprint:null`; lead: todas + programado; admin sin emular 403), `POST /teams/{id}/cards` (sprint activo; member asignada a sí; lead asigna/omite; 409 `NO_ACTIVE_SPRINT`), `GET/PATCH /cards/{id}` (member propia del activo; lead cualquiera del equipo incluidos cerrados en lectura; admin 404), `POST /cards/{id}/move` (transiciones de §5, `BLOCKED_REASON_REQUIRED`, `blocked` sólo sale a `previousColumn`, `completed→blocked` prohibido, `INVALID_COLUMN_TRANSITION`, renumeración de posiciones en pasos de 1000), categoría disponible (`CATEGORY_NOT_AVAILABLE`), sprint cerrado → 409 `SPRINT_CLOSED`, auditoría `entity=card` (hermanas reordenadas no se auditan, AD-21). `scripts/smoke-cards.sh` OK; 100 unit tests. Rama `task/P-10`, commit `47bdae2` (`Task: P-10`).
> - P-11: job de autocierre `SprintAutoCloseJob` (`BackgroundService`, `TimeProvider`, `AUTOCLOSE_INTERVAL_SECONDS` 30, primer tick inmediato) + `SprintAutoCloseProcessor` (candidatos `state='active' AND ends_at <= @now`, re-verificación bajo lock, cadena con tope 50, error por equipo aislado) usando `SprintClosureService.CloseActiveAsync(…, System(), closedBy:null)`; temporal (`ends_at NULL`) nunca candidato; `PATCH` del temporal con fecha pasada ajusta `start_on` (AD-23). `scripts/smoke-autoclose.sh` OK en ~40 s (2 ticks): cierre `closed_by:null`, temporal #2, arrastre de `blocked` y `completed` en el cerrado, auditoría `actorKind=system`/`actorEmail:null`; extra: programado activado en un tick. 117 unit tests (17 nuevos con reloj falso, CST/NY, tope). Rama `task/P-11`, commit `f7d4289` (`Task: P-11`).
> - P-12: emulación de solo lectura: `POST /admin/emulations` (422 `TARGET_NOT_ELIGIBLE`, 409 `EMULATION_ALREADY_OPEN` por carrera, auditoría `create`), `DELETE /admin/emulations/{id}` (propia abierta, 404 si no); guardia por middleware → toda mutación 403 `EMULATION_READ_ONLY` salvo cerrar emulación/logout; lecturas emuladas (board, sprints lista/detalle, card) con rol del emulado; `Me.emulation`/`Board.emulation`; logout cierra y audita. `scripts/smoke-emulation.sh` OK; 132 unit tests (15 nuevos del guardia). Rama `task/P-12`, commits `9e7668b` + `31cdbbd` (`Task: P-12`). Nota: ramas locales re-apuntadas (`task/P-10`→`47bdae2`, `task/P-11`→`f7d4289`, `task/P-12`→`31cdbbd`), sin push.
> - P-13: UI real en `web/` (React 19.3.1 + Vite): tokens y componentes portados de `docs/design/v1.1` (IBM Plex autoalojada con `@fontsource`), router propio con History API, sesión contra `/api/me`, login/logout, `/invite/:token` con las tres variantes (cuenta nueva / cuenta existente / sesión del mismo email) y manejo de errores, shell con combobox de equipos (último en `localStorage`) y nav por rol, consola admin con sidebar 224 px y secciones placeholder, banda de emulación como enganche. `npm run build` OK; **27/27 tests** (Vitest + Testing Library: combobox, mapeo de errores, rutas); curl `/`, `/login`, `/invite/x` 200 HTML y `smoke.sh` OK. Sin probar en navegador (relay desconectado). Rama `task/P-13`, commit `f96346d` (`Task: P-13`).
> - P-14: tablero real (member/lead) y solicitudes del member + `GET /teams/{id}/members` (lectura de apoyo lead-only, AD-27; `smoke-members`). `BoardPage`/`RequestsPage`: 4 columnas fijas, sprint activo con fechas y zona, «Actualizado hace N s», polling 30 s (Chrome: `GET /board` nuevos a 29 973 y 59 969 ms, sin recarga, `navEntries=1`; se salta con `document.hidden` y refresca al volver), crear/editar/detalle/«Mover a…» con sólo destinos válidos, bloquear con motivo obligatorio (error en línea si vacío) y desbloquear a `previousColumn`, reasignar (lead) con roster de activos, member ve sólo sus tarjetas y no tiene «Reasignar» ni campo Responsable, solicitud de categoría con estado y 409 `CATEGORY_NAME_DUPLICATE` visible (probado con «Ventas»); lead en `/solicitudes` ve «La bandeja del lead llega en P-15». Verificado en Chrome: scroll horizontal sólo dentro del tablero a 900/768 y sin scroll de página (fix `ae7aca2`; 1280 sin cambios, columnas 299). `npm run build` OK; **39/39 tests** Vitest; .NET **132/132**; smokes `smoke-members`, `smoke-cards`, `smoke-emulation`, `smoke` verdes; lint OpenAPI 0 errores / 60 warnings. Rama `task/P-14`, commits `def61e4` + `ae7aca2` + `326f4c4` (`Task: P-14`; `326f4c4` = `allowedCardActions` puro: «Bloquear tarjeta» sólo en `todo`/`in_progress`, verificado en Chrome — detalle en Completed sin Bloquear, en To-do con Bloquear; **42/42 tests**). Nota: ruta de solicitudes en español `/t/:teamId/solicitudes`.
> - P-15: UI del lead en React — Sprints, Miembros, Categorías y bandeja de Solicitudes (reemplaza placeholders). Dev: rama `task/P-15`, commit `4ced157` (`Task: P-15`), 55/55 tests Vitest, build OK, `web` reconstruido; rutas `/t/:teamId/{sprints,miembros,categorias,solicitudes}`. Verificación parcial del master en Chrome (lead, Equipo Demo): Sprints completo (Sprint 2 programado → cierre con confirmación dinámica y `btn--danger` → Sprint 2 activo, Sprint 1 al histórico con toast «Se movieron 2 tarjetas»; cierre sin programado → confirmación menciona temporal → Sprint 3 `Temporal (sistema)` sin fecha; «Fijar fecha de fin» → 15/02/2027 y acción «Cambiar fecha de fin»; detalle de cerrado solo lectura); Miembros (roster con Lead principal sin acciones y member con «Dar de baja»; invitar → diálogo con enlace una sola vez + vencimiento + «Copiar enlace» → «Enlace copiado»; revocar invitación con confirmación no destructiva → estado Revocada; confirmación de baja `btn--danger` y Cancelar conserva al member); Categorías carga (propias `Ventas`, 7 globales con estados) pero **acciones pendientes**; **bandeja de Solicitudes pendiente**; layout 900/768 pendiente. → **Verificación QA/master en Chrome (2026-12-16, relay) — PASS 5/5** (`docs/qa/P-15-aceptacion.md`): Categorías (crear, duplicado 409 `CATEGORY_NAME_DUPLICATE`, renombrar, desactivar/activar, activar global → «Disponible», global inactiva → «No disponible» aunque activada, sin Borrar); bandeja del lead (Aprobar `Logistica` → categoría creada, Aprobada sin acciones; Aprobar `logistica` → 409 y sigue Pendiente; Rechazar → Rechazada); invitación + alta de member por `/invite/{token}` + **baja end-to-end** (confirm `btn--danger`, rostro actualizado, la cuenta sigue existiendo y entra a `/sin-equipos`); layout 1280/900/768 sin scroll horizontal de página en `/tablero`, `/sprints`, `/miembros`, `/categorias`, `/solicitudes`. Observación menor: la página de invitación muestra vencimiento «… UTC» (unificar a hora local/equipo al tocar `InvitePage`). **P-15 cerrado.** Nota de entorno: el subagente `qa` abrió el relay pero no tenía shell/escritura; el recorrido y el reporte los completó el master en su pestaña.
> - P-16: consola admin y emulación: API `GET /admin/teams/{teamId}/members` (admin-only, AD-28) + UI (AdminTeamsPage con crear equipo, zona horaria combobox, Lead principal / En preparación, Asignar principal, Designar sucesor, Promover sucesor con confirm `btn--danger`, «Retirar lead principal» deshabilitado sin sucesor; AdminUsersPage crear/activar-desactivar/resetear contraseña; AdminCategoriesPage globales sin borrar; AdminAuditPage paginado + filtros + ANTES→DESPUÉS en dos paneles mono; AdminEmulationPage + `BoardPage` read-only con banda). Dev: rama `task/P-16`, commits `d8845a9` (API+smoke) + `cea4d95` (web); 67/67 tests Vitest; build OK; smokes `smoke-members`, `smoke-lead-succession`, `smoke-emulation` en serie exit 0. **Verificación master en Chrome (2026-12-16): PASS** (`docs/qa/P-16-aceptacion.md`): equipo+lead+sucesor+promote con confirmaciones, cuentas (desactivar con confirm; fila Inactiva), categorías globales (crear, 409 duplicado, desactivar/reactivar), log con ANTES→DESPUÉS (JSON), emulación member con banda + tablero read-only + 404 de equipo ajeno + salir (`/me` emulation null), layout 1280/900/768 sin scroll de página. **P-16 cerrado.** Nota: primera carga puede requerir recarga forzada si el navegador tenía el bundle anterior en caché (no es defecto).
> - P-17: suite independiente en `tests/**` (ejecutada por un agente `general` con shell+escritura; `tester` no tenía shell): `tests/authz/run-authz.mjs` **45/45 celdas PASS** (21 permitidas / 24 denegadas) + 6/6 extras (mixto member A/lead B, lead ajeno 404, member en acción lead 403, emulación completa, solicitud de categoría), `tests/sprints/run-sprints.mjs` **27/27 PASS** (~40.7 s: autocierre con tick real, programado activado, temporal, PATCH fecha pasada, arrastre `movedCards`, cerrado inmutable), `tests/e2e/run-e2e.mjs` **10/10 PASS** (Chrome headless CDP: login lead → crear/mover/bloquear/desbloquear; logout → member sólo sus tarjetas); **sin bugs**. Rama `task/P-17`, commit `09dcd83` (`Task: P-17`, 8 archivos sólo `tests/**`; una rama previa `task/P-17` preservada como `task/P-17-prev`). Límite del E2E: camino feliz 1280×800; admin/emulación/responsive quedan para P-19. **P-17 cerrado.**
> - P-18: revisión de seguridad (security, read-only) → **sin hallazgos Alta**; **Medios**: M1 sin validación de `Origin` en mutaciones (requisito ARQ §9), M2 sin cabeceras de seguridad en Caddy/nginx (incl. `Referrer-Policy`), M3 sin rate limit en login/accept; **Bajos**: B1 `description`/`blockedReason` sin tope, B2 blacklist de auditoría (futuro), B3 `entityId`/`page` de `/audit` sin tope; Info: secretos de dev. Controles PASS: IDOR/aislamiento, admin fuera del tablero, mass assignment, sesión/Argon2id, invitaciones, emulación, auditoría, SQL parametrizado, XSS frontend, infra. Informe en `docs/security/P-18-revision.md`; veredicto: **no bloquea v1 en local; M1–M3 (y B1/B3) a corregir antes de exponer fuera de localhost** → dev en rama `task/P-18` (AD-29); fix commit **`4f75a68`** (13 archivos; `OriginValidationMiddleware` 403 `FORBIDDEN_ORIGIN`, rate limit `AUTH_RATE_LIMIT_PER_MINUTE` default 30/min por IP+email para login y por IP para accept → 429 `RATE_LIMITED`, cabeceras en Caddy/nginx, `description ≤ 4000`/`blockedReason ≤ 500` + migración `0003` + mount `16-…`, `entityId ≤ 100`/`page ≤ 10000`; **187/187 tests .NET**). Follow-up (2026-12-16): `up -d --build` + migración `0003` aplicada (CHECK `ck_cards_description_len`, `ck_cards_blocked_reason_len`); **12/12 smokes exit 0** (portabilidad de fechas corregida en `smoke-sprints/autoclose/cards/emulation`, commit `25d06e8`); `tests/authz/sprints/e2e` PASS; verificación en vivo: cabeceras `nosniff`/`no-referrer`/`DENY`/CSP + SPA y assets 200; `Origin: https://evil.example` → 403 `FORBIDDEN_ORIGIN` (correcto/ausente → 201); 31.er login mismo email → 429 `RATE_LIMITED`, otro email no; `description` 4001 → 422, `blockedReason` 501 → 422, `entityId` 101 → 422, `page=10001` → 422. Sin regresiones. **P-18 cerrado.**
> - P-19: QA sobre entorno limpio (`docker compose down -v` + `up -d --build`): **PASS 25/25** (0 FAIL, 0 BLOCKED) — v1 apta para release; informe `docs/qa/P-19-aceptacion.md` (evidencia cruda en `tests/qa-p19/reports/`). Suites: `tests/authz` 45/45 + 6/6 extras, `tests/sprints` 27/27, `tests/e2e` 10/10; UI Chrome headless/CDP **88/88 PASS** (login real; invitaciones nueva/existente/reuso/inválida/revocada/vencida/copiar/revocar; tablero lead/member con bloqueo, tag «Bloqueada», reasignar, desbloquear, polling 30 s medido; lead sprints/miembros/categorías/solicitudes; admin equipos/cuentas/globales/auditoría Antes→Después/emulación solo lectura; layout 900×768 en 10 pantallas). Smokes **10/12 exit 0**; `smoke-sprints` y `smoke-autoclose` fallan sólo por artefacto de fecha de Git Bash/MSYS (`TZ=America/Mexico_City date` devuelve fecha UTC) — no es bug de producto (`tests/sprints` 27/27 y sonda API 11/11 cubren lo mismo). Observaciones: harness de smokes con fecha IANA en Git Bash (portabilidad recomendable); `/invite` muestra vencimiento en UTC (cosmético heredado). **Sin bugs de producto. P-19 cerrado.**
> - P-20: `README.md` de operación en la raíz del repo (verificado contra el repo y el stack): qué es, requisitos, arranque rápido (`docker compose up -d --build`), admin semilla y cómo habilitar usuarios demo (reset de contraseña), invitaciones sin correo (`/invite/{token}`), tabla de variables (`ADMIN_EMAIL/PASSWORD`, `ConnectionStrings__Default`, `COOKIE_SECURE`, `AUTOCLOSE_INTERVAL_SECONDS`, `PUBLIC_BASE_URL`, `ALLOWED_ORIGIN`, `AUTH_RATE_LIMIT_PER_MINUTE`, `POSTGRES_*`), zona horaria del equipo + job de autocierre + convención UTC/hora nativa, reglas de negocio (lead principal/sucesor D-33, bloqueo con motivo, categorías, emulación solo lectura, auditoría), datos/migraciones `0001`→`0003`, pruebas/smokes/suites, seguridad operativa (Origin, rate limit, cabeceras, límites), estructura del repo, problemas comunes y fuera de alcance v1. **P-20 cerrado**; commit de cierre de documentación en `task/P-20`.
> - P-21 (deuda): **B2** `AuditPayloadGuard` por **lista blanca por entidad** (10 entidades; claves desconocidas/sensibles se descartan antes de serializar, también anidadas; los payloads de los endpoints no cambian) y **`/invite`** con vencimiento en **hora nativa** (`formatNativeDateTime`, `Intl.DateTimeFormat` con locale/zona del navegador; sin «UTC»; barrido de `UTC` en `web/src`). Rama `task/P-21`, commit `2a66478` (`Task: P-21`); **199/199** tests .NET, **71/71** Vitest, build OK; `smoke-audit`, `smoke-invitations`, `smoke-emulation`, `smoke`, `smoke-cards` exit 0; deploy api/web.
> - P-22 (deuda docs): maqueta **`docs/design/v1.2`** (copia de v1.1 con el fix responsive de la sidebar admin sincronizado desde la app `2edb92b`, `NOTAS.md`, changelog en `docs/design/README.md`; v1.1 intacta) + actualización de `docs/PLAN.md` y `docs/security/P-18-revision.md` (B2 corregido, obs. `/invite` resuelta, known issue sincronizado). Rama `task/P-22` (commit al cierre).
> - P-23 (marca, dev): rename de presentación a **Relevo** en `web/**` — título `Relevo — Tablero de equipo`, wordmark «Relevo» en header/login/invitación, favicon geométrico de dos cuadrados desplazados (sin naranja de acento), textos de marca y tests/E2E si aplican; sin tocar identificadores técnicos (`tablero`, `tablero_session`, `Tablero.Api`). Rama `task/P-23`, commit `Task: P-23`.
> - P-24 (marca, docs): D-35 en `docs/ACLARACIONES.md` §9 (decisión, alternativas, colisiones), `README.md` (marca/descriptor), `docs/PLAN.md`. Rama `task/P-24`, commit `Task: P-24`.
> - P-25 (marca, docs): decisiones Q1–Q8 del operador (todas las recomendaciones; Q8 = maqueta v1.3 + portada) registradas en `docs/brand/CONCEPTOS.md` y `docs/ACLARACIONES.md` §9; portada del `README.md` con tagline A («El trabajo cambia de manos; el registro queda.») e isotipo `docs/brand/isotipo.svg` (copia del favicon de dos cuadrados); `docs/PLAN.md`. Rama `task/P-25`, commit `Task: P-25`.
> - P-26 (marca, maqueta): `docs/design/v1.3/` — copia de v1.2 con la marca Relevo aplicada (título `Relevo — Tablero de equipo`, wordmark Relevo, favicon/isotipo de dos cuadrados, línea de marca en login/invitación y tagline A como pie opcional sólo en login/invitación; «Tablero» se conserva como sección/nav/board), `NOTAS.md` y changelog en `docs/design/README.md`; `v1…v1.2` intactas. Commit en `task/P-25`.
> - P-27 (sitio, ui — ADR-11/D-36 aceptados por el operador 2026-12-17): **maqueta estática del sitio de presentación en `docs/design/sitio-v1/`** (`index.html`, `styles.css`, `NOTAS.md`, `README.md`; fila/nota en `docs/design/README.md`) con la marca Relevo, secciones trazables a D-01…D-35, tagline A sólo en portada, `noindex`, sin JS/externos; revisable con doble clic. Luego `ui`/`dev` implementan en `web/public/sitio/` (ruta `/sitio/`, nginx existente; sin cambios de compose/Caddyfile/nginx), `qa` verifica en Chrome 1280/900/768 + `curl`/smoke/E2E y `docs` actualiza README. Cumplir criterios de aceptación de `docs/adr/ADR-11-sitio-presentacion.md`. Rama `task/P-27`, commit `Task: P-27`.
> - **Siguiente:** P-27 (maqueta del sitio de presentación, ver ADR-11 en `docs/adr/ADR-11-sitio-presentacion.md` y D-36 en `docs/ACLARACIONES.md` §10).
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

## 9. Cambio post-cierre C-01 a C-03 (en curso, 2026-12-16)

Origen: revisión de la maqueta `docs/design/v1` por el operador → D-33 y D-34 (`docs/ACLARACIONES.md` §8). El contrato y el dossier ya están actualizados; la implementación va **antes** de P-17..P-20.

| ID | Subtarea | Rol | Entrega | Aceptación |
|---|---|---|---|---|
| C-01 | Migración de designación de lead y semilla | dba | `db/migrations/0002_lead_designation.sql` (`memberships.lead_kind`; backfill determinista: 1.º lead `principal`, 2.º `sucesor`, resto degradado a `member`; CHECK `ck_memberships_lead_kind`, `ck_memberships_lead_kind_pair`; únicos parciales `ux_memberships_one_principal_per_team`, `ux_memberships_one_successor_per_team`), `db/seed/dev_seed.sql` (lead@demo.local → `principal`), `db/README.md` | Sobre base vacía (0001→0002→seed) el esquema aplica y el seed sigue idempotente; insertar un 2.º principal o un 2.º sucesor en un equipo falla; un `role='lead'` con `lead_kind NULL` falla. Depende de — |
| C-02 | API: lead principal + sucesor, desactivación con relevo, auditoría y smokes | dev | Cambios en `api/` según contrato: `POST /admin/teams/{t}/leads {userId, kind}` (409 `PRIMARY_LEAD_ALREADY_ASSIGNED`, `PRIMARY_LEAD_REQUIRED`, `SUCCESSOR_ALREADY_ASSIGNED`), `DELETE …/leads/{userId}` (sucesor sale; principal con sucesor → promueve+sale; sin sucesor → 409 `PRIMARY_LEAD_REQUIRED`), nuevo `POST …/leads/{userId}/promote`, `Membership.leadKind` en respuestas, `PATCH /admin/users/{id}` `isActive=false` con relevo automático/409, auditoría con `leadKind`; compose monta `0002` como `15-lead-designation.sql`; smokes previos actualizados (todos los que asignan lead pasan `kind:"principal"`) + nuevo `scripts/smoke-lead-succession.sh` | Todos los smokes verdes (incluido el nuevo: principal único, sucesor con permisos de lead, promote, retiro con y sin sucesor, desactivación con relevo, auditoría) y 132+ unit tests. Depende de C-01 (archivos de `db/`) |
| C-03 | Maqueta v1.1: Equipos con Lead principal / En preparación + combobox autocompletables | ui | `docs/design/v1.1/` (copia de v1 con `admin-teams.html` mostrando Lead principal + sucesor y acciones asignar principal / designar sucesor / promover sucesor / retirar principal bloqueado sin sucesor / retirar sucesor; combobox autocompletado en todos los controles de selección, incluido el selector de equipo del header; `design-system.md` con el componente; `NOTAS.md` con cambios; `docs/design/README.md` índice y changelog) | La maqueta v1.1 abre offline; Equipos muestra la regla de sucesión y sus confirmaciones; ningún `<select>` de formulario queda sin autocompletado; validada por el operador. Depende de — |

Coste/reversibilidad: C-01..C-03 son aditivos salvo el reemplazo del código `LAST_LEAD_REQUIRED` → `PRIMARY_LEAD_REQUIRED` y la semántica de `LeadAssign`; revertir exige migración nueva y volver a «varios leads».

## 10. Verificación de UI en Chrome — regla del master (2026-12-16)

A partir de P-13 (y para P-14 a P-16, P-19 y cualquier cambio de interfaz): **la verificación de UI se hace en Chrome real** con el relay `browse` (`status` connected → `navigate` → `snapshot`/`click`/`fill`/`eval`/`emulate`/`screenshot`), no sólo con build + tests + curl. Mínimos antes de dar una tarea de UI por cerrada:

1. **Viewports:** 1280×800 (escritorio), 900×800 (md) y 768×800 (límite «usable desde 768»); emular con `browse.emulate`.
2. **Por pantalla tocada:** login/flujo real → layout sin solapamientos ni scroll horizontal no deseado (`scrollWidth ≤ innerWidth`), header y nav en su lugar, medir `getBoundingClientRect()` de las piezas clave (sidebar, main, controles) y que los estados vacío/carga/error se vean; teclado/ARIA del combobox y foco visible; consola sin errores (`browse.console`).
3. **Cerrar las pestañas** abiertas por el agente al terminar (grupo propio).
4. Si el relay no está conectado o no hay Chrome disponible: reportar **«no verificado en navegador»**; no se afirma probado.

**Lección del caso P-13:** el CSS responsive portado de la maqueta tenía un defecto no visible sin navegador — en `@media (max-width: 1023px)` la sidebar admin se estiraba a 272 px con enlaces de 255 px bajo el header (faltaban `align-content: start` en `.admin-shell` y `align-self: start; align-items: center` en `.sidebar`). Se corrigió en la app en `web/src/styles/base.css` (commit `2edb92b`) y se verificó en Chrome a 900/768/1280: sidebar 55 px horizontal / enlaces 38 px / main en y=103 en md, y 224×752 vertical intacta en 1280. **La maqueta no es prueba:** `docs/design/v1.1` conserva la regla latente; sincronizar en la próxima versión de maqueta.

**Reparto (2026-12-16):** la verificación en navegador pasa a **tester (P-17: E2E automatizado y suites independientes)** y **qa (P-19: aceptación por checklist)**, con los viewports y criterios de esta sección; el master revisa reportes y hace spot-check puntual. Si tester/qa no tienen relay `browse`, usan Chrome headless por CDP (como dev en `ae7aca2`) — navegador real al fin y al cabo; si no hay navegador posible, reportan BLOCKED y no PASS. **P-15:** verificación parcial del master (Sprints completo; Miembros invitar/copiar/revocar y confirmación de baja); pendientes (acciones de Categorías, bandeja de Solicitudes, baja real con usuario desechable, layout 900/768) asignados a **qa**. **Nota de entorno (2026-12-16):** los subagentes `qa` y `tester` de esta sesión no tuvieron `shell` ni escritura de archivos: QA abrió el relay pero no pudo ejecutar/guardar; tester no pudo crear `tests/`; el master completó la verificación de P-15 en la pestaña de QA y escribió `docs/qa/P-15-aceptacion.md`. Para P-17 se usa un agente con shell+escritura (`general`) con el spec de tester; `tests/**` queda sin commitear hasta que el master lo commitee con `Task: P-17`.

**Estado (2026-12-16):**
- **C-01 y C-02 cerrados.** Rama `task/C-02`: commits `4bdbcc8` (`Task: C-01`) y `096d69d` (`Task: C-02`). Stack arriba reconstruido en limpio (`down -v` + `up`); init corrió `10-schema.sql`, `15-lead-designation.sql`, `20-seed.sql`.
- **Evidencia BD:** columna `lead_kind`; `ck_memberships_lead_kind`, `ck_memberships_lead_kind_pair`; `ux_memberships_one_principal_per_team`, `ux_memberships_one_successor_per_team`; checks psql con ROLLBACK: 2.º principal → `23505`, 2.º sucesor → `23505`, `lead` con `lead_kind NULL` → `23514`.
- **Evidencia API:** los **11 smokes** exit 0 (`smoke`, `smoke-auth`, `smoke-admin`, `smoke-invitations`, `smoke-audit`, `smoke-sprints`, `smoke-categories`, `smoke-cards`, `smoke-autoclose`, `smoke-emulation`, `smoke-lead-succession`) y **132/132 unit tests**. Sucesor con permisos de lead; `promote`; retiro/deactivation con relevo o 409 `PRIMARY_LEAD_REQUIRED`; auditoría `membership` con `leadKind`. El fallo visto en (f) era un assert del script (leía sprints en vez de `/me`), no un bug de la API. Sin desviaciones de contrato; `LAST_LEAD_REQUIRED` eliminado del código.
- **C-03 cerrada:** `docs/design/v1.1/` validada por el operador (2026-12-16) → compuerta de UI cumplida; **P-13 desbloqueado** (implementación en `web/**`). Entrega: 22 comboboxes (15 `<select>` + 7 selectores de equipo del header), `admin-teams.html` con Lead principal / sucesor y acciones, textos cruzados, `design-system.md`, `README.md`, `NOTAS.md` y `docs/design/README.md`. `docs/design/v1/` intacta.
- **Pendiente del master:** commitear los cambios de `docs/**` (ACLARACIONES, ARQUITECTURA, PLAN, openapi) y `docs/design/**`, hoy sin commitear en el working tree.
