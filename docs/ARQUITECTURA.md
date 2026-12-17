# Dossier técnico — P-01 · Tablero de tareas por estado

> **Estado:** entregado 2026-12-16 · rol: architect.
> **Insumos:** `index.md` (idea 1.0, checklist §6), `docs/PLAN.md` (P-01), `docs/ACLARACIONES.md` (D-01 a D-32, matriz §2, nota A-4 §7).
> **Contrato:** `docs/openapi.yaml` (OpenAPI 3.1, `servers: /api`). Este dossier fija lo que el contrato no puede expresar (reglas de servidor, datos, topología, job).

## 0. Decisiones de arquitectura (ADR) y alternativas rechazadas

| ADR | Decisión | Alternativas rechazadas (razón) |
|---|---|---|
| ADR-01 | **4 servicios en origen único**: `proxy` (Caddy) → `/api` a `api` (.NET), resto a `web` (nginx con la SPA React); `api` → `db` (PostgreSQL). Solo el proxy expone puerto | API sirviendo la SPA desde `wwwroot` (2 servicios: acopla el build de UI al de API y mete el fallback de SPA en el backend); SPA y API en orígenes distintos con CORS (cookie de sesión `SameSite=None`, CORS con credenciales y superficie CSRF extra); proxy sirviendo los estáticos sin `web` (mezcla configuración de proxy con releases de UI) |
| ADR-02 | **`sprints.ends_at` (instante UTC) persistido**: se calcula al crear/editar fechas o al cambiar la zona del equipo, en la misma transacción y con auditoría. El job solo compara `ends_at <= now()` | Calcularlo al vuelo en cada tick (conversión por fila y por tick; un cambio de tz de un equipo cambia el límite sin rastro); `endOn` como `timestamptz` a medianoche local (mueve el límite al día anterior y rompe "fecha inclusive") |
| ADR-03 | **Job de autocierre = `BackgroundService` dentro de la API**, cada 30 s, idempotente, con `FOR UPDATE SKIP LOCKED` por equipo | `pg_cron` (extensión y configuración extra en BD); worker/contenedor aparte (servicio nuevo sin necesidad); cron del host (sale de compose y no es portable) |
| ADR-04 | **Sesión opaca de servidor** (token aleatorio 256 bits, hash en `sessions`, cookie `HttpOnly`) | JWT en cookie (revocación inmediata al desactivar cuenta/sesión exige lista negra); cookie firmada sin estado (no revocable) |
| ADR-05 | **Autorización centralizada**: un `Permission` enum + `PolicyService.Authorize(user, teamId, permission)`; deny-by-default por endpoint | `[Authorize(Roles=…)]` disperso por controlador (no expresa ownership ni emulación); OPA/Cedar como servicio (servicio nuevo) |
| ADR-06 | **Auditoría en la capa de servicio con serializador por lista blanca** (`audit_log` append-only, trigger que bloquea UPDATE/DELETE) | Triggers de BD (no conocen al actor ni el antes/después de dominio en todos los casos); event sourcing (fuera de alcance de v1) |
| ADR-07 | **Hash Argon2id** (librería mantenida; parámetros fijados en P-03) | PBKDF2 integrado (`PasswordHasher<T>`): sin dependencia pero sin dureza de memoria; bcrypt: longevidad/dependencia similar y peor frente a GPUs |
| ADR-08 | **Hora**: BD/lógica en UTC (`timestamptz`); frontera front↔API en ISO-8601 con offset; `X-Timezone` (IANA) elige el offset emitido; por defecto zona del equipo o UTC | Devolver solo UTC `Z` (obliga al front a convertir y contradice A-4); guardar fechas locales por equipo (ambigüedad DST y en cambios de tz) |
| ADR-09 | **API First (design-first)**: `docs/openapi.yaml` es la fuente de verdad; se edita y valida (`@redocly/cli lint`) **antes** de tocar código; servidor y SPA se implementan contra él. Sin generadores obligatorios en v1 (tipo TS opcional desde el YAML) | Code-first (anotaciones/controladores generan el OpenAPI: el contrato queda como subproducto, puede atrasarse y el front no avanza en paralelo); contract-first con generación total de servidor + cliente (generador y ruido para 35 operaciones; se puede adoptar luego sin cambiar la spec) |
| ADR-10 | **Sucesión de lead (D-33)**: `memberships.lead_kind ∈ {principal, sucesor}` sólo para `role='lead'` (CHECK `(role='lead') = (lead_kind IS NOT NULL)`), índices únicos parciales: máximo 1 principal y 1 sucesor por equipo; el sucesor es lead con todos los permisos (el chequeo `RequireLead` no cambia); el relevo (promover sucesor / retirar principal / desactivar principal) corre en **una transacción** que actualiza al sucesor y elimina la membresía del principal | Varios leads planos sin jerarquía (rechazado por el operador al revisar la maqueta); reemplazo directo del principal sin sucesor (deja al equipo sin lead en la transición); marca de sucesor en `users` (el rol es por equipo, no global) |
| ADR-11 | **Sitio de presentación estático en `web/public/sitio/`**, servido por el `web` (nginx) existente bajo `/sitio/` en el mismo origen/puerto (LAN-only, `noindex`, sin JS, sin recursos externos, sin backend ni formularios; ver `docs/adr/ADR-11-sitio-presentacion.md`, D-36). Sin cambios en compose, Caddyfile ni nginx | Sitio público con SSG y despliegue aparte (nueva superficie pública, contradice LAN-only y Q6=A, build/dependencias fuera de 1,5 GB, DNS/TLS extra); landing como ruta pública de la SPA React (mete marketing en el bundle/router y guards); contenedor `site` o `file_server` en Caddy con segundo puerto/subdominio (servicio/configuración nuevos sin necesidad); CMS/landing SaaS externo (depende de Internet, cookies/terceros); generador en Go/Hugo (toolchain y cuota Go sin beneficio) |
| ADR-12 | **Sitio comunitario de Relevo con descarga e instalación autoinstalable** (reemplaza parcialmente ADR-11/D-36: audiencia comunidad, CTA «Descargar Relevo» → releases del repositorio público, sección «Descarga e instalación» para on-premise/LAN, VPS y Docker local, sin `noindex` ni «uso interno»). Sigue siendo HTML/CSS estático en `web/public/sitio/` servido por `web` en `/sitio/`; instalación soportada = Docker Compose existente; Q6 reabierta (búsqueda formal antes de publicar); el enlace requiere URL real y licencia del operador (ver `docs/adr/ADR-12-sitio-comunitario-descarga.md`, D-37) | Servir el zip del código desde `/sitio/descargas/` en la imagen (contexto de build `./web`, binarios en el historial, desactualización); imagen en registry como descarga principal (cuenta/pipeline/credenciales; igual exige compose/TLS); mantener «Abrir Relevo»/demo alojada (no existe demo ni hosting gestionado; `localhost` no aplica al visitante); instalador nativo/`curl \| bash` (sólo hay Docker Compose; riesgo); segundo sitio/SSG (ya rechazado en ADR-11); publicar con URL supuesta o «próximamente» (enlaces muertos, viola sin datos inventados) |
| ADR-13 | **Landing publicada gratis en GitHub Pages y distribución por GitHub Releases** desde `https://github.com/Magh97/Relevo` (público, licencia **MIT**): workflow Actions `.github/workflows/pages.yml` publica sólo `web/public/sitio` en `https://magh97.github.io/Relevo/` (rutas relativas, sin build/Node/Go); «Descargar Relevo» → archivo fuente de la etiqueta `v1.0.0`; la app/API/BD nunca se publican; Q6: riesgo de colisión aceptado sin dominio ni inversión (ver `docs/adr/ADR-13-publicacion-landing-github-pages.md`, D-38) | Cloudflare Pages (cuenta/plataforma externa extra; plan B si hiciera falta); Netlify/Vercel free (config extra, condiciones Hobby, innecesaria); GitLab/Codeberg Pages (obliga a migrar/espejar repo); túnel a la LAN o abrir puertos/VPS (servicio y exposición extra; contradice LAN-only); publicar app/API/demo en host gratuito (fuera de alcance, superficie de seguridad, necesita PostgreSQL/secretos); zip commiteado en `/sitio/descargas/` (ya rechazado en ADR-12) |
| ADR-14 | **Setup inicial guiado por web (una sola vez, D-39)**: tabla singleton `instance_settings` (migración `0004`, estado `setup_completed_at` + `base_url`); `GET /api/setup/status`, `POST /api/setup/complete` con token de instalación aleatorio en logs, Argon2id, transacción con `FOR UPDATE`, auditoría sin secretos; guardia `SETUP_REQUIRED` para `/api/*` mientras está pendiente; SPA `/setup` y redirección; `AdminSeeder` por env conservado para dev/legado; compose base sin admin demo ni `dev_seed.sql` (pasan a `docker-compose.dev.yml`); sin servicios nuevos (ver `docs/adr/ADR-14-instalacion-guiada-web.md`) | Wizard pidiendo conexión a BD al estilo Gitea (PostgreSQL ya es servicio del compose; exigiría escribir config, reiniciar API, guardar credenciales de BD y probador sin auth); servicio/instalador separado o CLI/script `setup` (servicio nuevo/SSH, duplica validaciones); setup abierto sin token (toma de control si la instancia es alcanzable; restringir por IP/LAN frágil tras proxy/NAT); admin con credenciales por defecto o env base (contraseñas conocidas); estado en archivo/SQLite (otro almacén/volumen, sin transacción); dejar `dev_seed.sql` en el compose base (usuarios demo conocidos); reabrir setup por API/web (vía de toma de control) |

## 1. Contexto y restricciones

- 32 decisiones de producto cerradas (`docs/ACLARACIONES.md`): N equipos, roles por membresía, admin fuera del tablero, bloqueo con motivo/origen, sprints con autocierre y temporal, categorías globales + equipo + solicitudes, auditoría de toda mutación, emulación solo lectura.
- 45 celdas de autorización (15 acciones × 3 roles) → cada una tiene regla de servidor en §5.
- Restricciones fijas: sin tiempo real (polling 30 s), sin correo saliente, Docker para pruebas, el admin nunca ve el tablero salvo emulando en solo lectura.
- Lo que no esté en la checklist de `index.md` §6 queda fuera (ver §7 del idea).

## 2. Topología y despliegue (ADR-01)

```
navegador
   │  http://localhost:8080  (único origen)
   ▼
proxy (Caddy) ── /api/* ──────────────► api (.NET 10, :8080)
   │                                        │  ├─ Npgsql/EF Core ─► db (PostgreSQL 18)
   └── /* (SPA) ──► web (nginx)             │  └─ SprintAutoCloseJob (BackgroundService)
                                            └─ sessions, audit, emulación (mismo proceso)
```

- **Servicios compose:** `db` (`postgres:18.7`, volumen `pgdata`, sin puerto al host), `api` (imagen .NET 10, sin puerto al host), `web` (nginx con el build de React 19.3), `proxy` (Caddy, único puerto publicado, `8080:80`). Red interna `backend`; `proxy` es el único en `edge`.
- **Sitio de presentación (ADR-11, D-36; comunitario por ADR-12, D-37; publicación por ADR-13, D-38):** archivos estáticos en `web/public/sitio/` copiados por el build de `web`; nginx los sirve en `/sitio/` con su `try_files` existente. Sin servicio, puerto ni cambio de compose/Caddyfile; sin JS ni recursos externos; las únicas salidas son `href` a GitHub (descarga del archivo fuente de la release, repo y `LICENSE`). La misma carpeta estática se publica como landing gratuita en GitHub Pages (`https://magh97.github.io/Relevo/`, workflow de Actions que sube sólo `web/public/sitio`; sin build ni Go en Pages). La instalación soportada es el mismo Docker Compose (on-premise/LAN, VPS o Docker local); **la app, la API y la BD nunca se publican** en Pages ni en otro host: cada usuario corre su instancia.
- **Setup inicial guiado (ADR-14, D-39):** la primera ejecución de una instancia nueva se completa en `/setup` (SPA) contra `GET /api/setup/status` y `POST /api/setup/complete`, con estado en la tabla `instance_settings` (migración `0004`) y token de instalación impreso en el log del contenedor `api`. Mientras `setup_completed_at IS NULL`, los endpoints de negocio responden `409 SETUP_REQUIRED`. **En ese estado, `POST /api/setup/complete` valida `Origin` contra `{Request.Scheme}://{Request.Host}` de la propia petición (mismo origen real; `Origin` ajeno → `403 FORBIDDEN_ORIGIN`; ausente permitido), porque aún no existe `base_url` (fix P-36, `v1.1.1`);** con la instancia inicializada se sigue usando `base_url`/`PUBLIC_BASE_URL`. `docker-compose.yml` base (comunidad) no define admin semilla ni `dev_seed.sql` (van en `docker-compose.dev.yml` para dev/tests); `base_url` guardada por el wizard reemplaza a `PUBLIC_BASE_URL` como URL efectiva (ésta queda de fallback). La topología de 4 servicios y el único puerto de `proxy` no cambian. Existe además `docker-compose.test.yml` (`name: relevo-test`, puerto `9091`) para una instancia aislada de prueba (mismo compose base).
- **Cookie `tablero_session`**: la emite `api`, la ve el navegador bajo el origen del proxy (`Path=/; HttpOnly; SameSite=Lax`); `Secure` en el perfil de producción (en compose local sobre http se desactiva solo con `COOKIE_SECURE=false`).
- **Mismo origen ⇒** sin CORS; verificación de `Origin` en métodos mutantes (ver §9).
- Variables: `ADMIN_EMAIL`, `ADMIN_PASSWORD` (seed idempotente al arrancar), `ConnectionStrings__Default`, `COOKIE_SECURE`, `AUTOCLOSE_INTERVAL_SECONDS` (30 por defecto, solo pruebas).
- **Versiones verificadas (2026-12-16):** .NET SDK **10.0.405** / runtime **10.0.16** (canal 10.0 LTS, soporte hasta 2028-11-14; `releases-index.json` oficial). React **19.3** (`react.dev/versions`). PostgreSQL **18.7** rama 18, soporte hasta 2030-11-14 (`postgresql.org/support/versioning`); 19.0 (2026-11-19) se rechaza por llevar menos de un mes. Etiquetas de `postgres:18.7`, `nginx` y `caddy` fijadas por digest en P-03.

## 3. Modelo de datos

Convenciones: ids `uuid` v7; fechas `timestamptz` en UTC; enums como `text` + `CHECK`; sin borrado físico salvo `sessions` (infra). **10 entidades + 1 asociación + 1 tabla de infraestructura + 1 singleton de configuración del setup = 13 tablas.**

| Tabla | Columnas y reglas |
|---|---|
| `users` | `id`, `email` (minúsculas; único por `lower(email)`), `password_hash`, `is_admin` bool, `is_active` bool (desactivación; nunca se borra), `created_at`, `updated_at`. Regla de servicio: una cuenta admin no puede tener membresía |
| `sessions` *(infra, no se audita)* | `id`, `user_id`→users, `token_hash` único (SHA-256 del token de cookie), `created_at`, `expires_at` (+12 h absolutas), `revoked_at` null |
| `teams` | `id`, `name` (único por `lower(name)`), `timezone` (IANA, validado en app), `created_at`, `updated_at`. Regla de servicio: siempre ≥1 lead |
| `memberships` | `id`, `team_id`→teams, `user_id`→users, `role` ∈ {`member`,`lead`}, `lead_kind` ∈ {`principal`,`sucesor`} NULL (sólo si `role='lead'`: `ck_memberships_lead_kind_pair` `(role='lead') = (lead_kind IS NOT NULL)`), `created_at`, `updated_at`; `UNIQUE(team_id,user_id)`; índices únicos parciales `ux_memberships_one_principal_per_team (team_id) WHERE role='lead' AND lead_kind='principal'` y `ux_memberships_one_successor_per_team (team_id) WHERE role='lead' AND lead_kind='sucesor'`; «≥1 principal por equipo» es regla de servicio (migración `0002`) |
| `invitations` | `id`, `team_id`, `email` (minúsculas), `token_hash` único (SHA-256; el token plano solo viaja en el enlace, nunca se guarda ni se audita), `invited_by`→users, `created_at`, `expires_at` (+7 días), `accepted_at` null, `accepted_by`→users null, `revoked_at` null. Pendiente = `accepted_at IS NULL AND revoked_at IS NULL AND expires_at > now()`. Índice `(team_id, lower(email))`; la unicidad de pendiente la aplica el servicio (409) |
| `sprints` | `id`, `team_id`, `number` int (`UNIQUE(team_id,number)`), `state` ∈ {`scheduled`,`active`,`closed`}, `origin` ∈ {`lead`,`system`}, `start_on` date, `end_on` date null, `ends_at` timestamptz null, `started_at` null, `closed_at` null, `closed_by`→users null, `created_by`→users null (null si `origin='system'`), `created_at`, `updated_at`. Índices únicos parciales: `UNIQUE(team_id) WHERE state='active'` y `UNIQUE(team_id) WHERE state='scheduled'`. Checks: `(end_on IS NULL) = (ends_at IS NULL)`; `origin='system'` es el único que admite `end_on NULL`; `state='closed'` exige `closed_at`; `state='scheduled'` exige `started_at NULL` |
| `categories` | `id`, `team_id`→teams null (**null = global**), `name`, `is_active` bool, `created_by`, `created_at`, `updated_at`. Únicos parciales: `lower(name)` donde `team_id IS NULL`; `(team_id, lower(name))` donde `team_id IS NOT NULL`. Nunca se borra (se desactiva) |
| `team_category_activations` | `team_id`, `category_id`, `activated_by`, `activated_at`; PK `(team_id, category_id)`; solo categorías globales (regla de servicio). Activación opt-in de D-29 |
| `cards` | `id`, `sprint_id`→sprints, `title` varchar(120) no vacío, `description` null, `assignee_id`→users null (miembro activo del equipo), `column_key` ∈ {`todo`,`in_progress`,`blocked`,`completed`} default `todo`, `position` int, `category_id`→categories null, `blocked_reason` null, `previous_column` ∈ {`todo`,`in_progress`} null, `created_by`, `created_at`, `updated_at`. Check: `(column_key='blocked') = (blocked_reason IS NOT NULL AND previous_column IS NOT NULL)`. Índices `(sprint_id,column_key,position)`, `(assignee_id)`. Sin DELETE en v1 |
| `category_requests` | `id`, `team_id`, `requested_by`, `name`, `reason` null, `status` ∈ {`pending`,`approved`,`rejected`} default `pending`, `resolved_by` null, `resolved_at` null, `category_id`→categories null (solo si aprobada), `created_at`. Check de consistencia: `approved` ⇔ `category_id` y `resolved_at` presentes; `pending` ⇔ sin resolver. Índice `(team_id,status)` |
| `audit_log` | `id` bigint identity, `occurred_at` timestamptz default UTC, `actor_kind` ∈ {`user`,`system`}, `actor_user_id` null (obligatorio si `user`), `team_id` null, `entity` (lista §7), `entity_id` text, `action` ∈ {`create`,`update`,`delete`}, `before` jsonb null, `after` jsonb null. Índices `(occurred_at DESC)`, `(entity,entity_id)`, `(team_id)`. Trigger que rechaza UPDATE/DELETE |
| `emulation_sessions` | `id`, `admin_user_id`, `target_user_id`, `started_at`, `ended_at` null. `UNIQUE(admin_user_id) WHERE ended_at IS NULL` (una abierta por admin) |
| `instance_settings` *(singleton, migración `0004`)* | `id smallint` PK `CHECK (id = 1)`, `setup_completed_at timestamptz` null, `base_url text` null (CHECK de longitud), `created_at`, `updated_at`. Fila `id=1`; la migración infiere `setup_completed_at = now()` si ya existe un admin. Fuente de verdad del setup (ADR-14/D-39); `base_url` efectiva con `PUBLIC_BASE_URL` de fallback; mutaciones auditadas (`instance_settings`) |

**Restricciones que son regla de servicio, no de tabla** (documentadas para que P-17 las pruebe): ≥1 lead por equipo; cuenta admin sin membresía; el email de una invitación no puede ser de una cuenta admin; un miembro solo se asigna a tarjetas si pertenece (activo) al equipo; la categoría de una tarjeta pertenece al catálogo *disponible* del equipo; transiciones de columna (§5).

## 4. Ciclo de vida del sprint y job de autocierre (ADR-02, ADR-03)

**Estados:** `scheduled → active → closed`. `closed` es irreversible en v1.

- **Crear (lead):** `POST /teams/{teamId}/sprints {startOn, endOn}`. Validación: `endOn ≥ startOn` y `ends_at > now()` (ver §6). Si el equipo no tiene activo → queda `active` con `started_at = now()`; si tiene activo → queda `scheduled` (409 si ya hay uno).
- **Programado → activo:** al cerrarse el activo (manual o automático), el programado pasa a `active` en ese instante; `started_at = now()` y `start_on` se sobrescribe con la fecha local del equipo en ese momento; `end_on/ends_at` no cambian. Si su `ends_at` ya pasó, el job lo cerrará en el siguiente tick.
- **Cierre sin programado:** se crea un **sprint temporal**: `number = max+1`, `origin='system'`, `state='active'`, `start_on = fecha local de hoy`, `end_on = NULL`, `ends_at = NULL`, `created_by = NULL`. Sin `ends_at`, el job no lo toca y solo el lead puede cerrarlo. El lead le fija/cambia `end_on` por `PATCH`; en cuanto `ends_at ≤ now()` (aunque sea pasada) el job lo cierra en la siguiente evaluación.
- **Editar (lead):** `PATCH /teams/{teamId}/sprints/{sprintId}` admite `startOn`/`endOn` en `active` o `scheduled`; `endOn: null` solo es válido si el sprint es temporal y aún no tiene fecha (nunca se puede volver a null). Al fijar una fecha se recalcula `ends_at`. No se valida "futuro" en el PATCH (D-31: una fecha pasada se cierra en la siguiente evaluación).
- **Cerrar (manual, lead):** `POST …/sprints/{sprintId}/close` sobre el `active` (aunque no haya llegado su fecha). Mismo algoritmo que el job, con `closed_by = lead`.
- **Algoritmo de cierre (una transacción por equipo):**
  1. Bloquear el equipo y sus sprints (`FOR UPDATE`).
  2. Localizar el siguiente: el `scheduled` si existe; si no, crear el temporal (punto anterior).
  3. `UPDATE cards SET sprint_id = siguiente.id WHERE sprint_id = activo.id AND column_key <> 'completed'` — conserva `column_key`, `position`, `blocked_reason`, `previous_column` (un bloqueado pasa bloqueado, en "la misma columna"). Cada tarjeta movida deja fila de auditoría.
  4. Activo: `state='closed'`, `closed_at=now()`, `closed_by` (lead o null si es job).
  5. Si se creó el temporal, también se audita su `create`.
  - Lo que queda en el cerrado son solo tarjetas `completed`: lectura permitida al lead (`GET …/sprints/{id}`), toda escritura rechazada (409 `SPRINT_CLOSED`).
- **Job (`SprintAutoCloseJob`, ADR-03):** cada `AUTOCLOSE_INTERVAL_SECONDS` (30 s) busca `sprints WHERE state='active' AND ends_at IS NOT NULL AND ends_at <= now()` con `LIMIT … FOR UPDATE SKIP LOCKED`; por cada uno ejecuta el algoritmo; repite si el nuevo activo también está vencido (tope 50 cierres por equipo por tick). Varias instancias de la API son seguras por el bloqueo. Usa `TimeProvider` (reloj inyectable) para P-11/P-17.
- **Cambio de zona horaria del equipo** (admin, `PATCH /admin/teams/{id}`): recalcula `ends_at` de los sprints `active`/`scheduled` con `end_on` en la misma transacción; el cambio de zona y los `ends_at` recalculados quedan auditados.

## 5. Autorización: 45 celdas → regla de servidor (ADR-05)

Chequeo `(usuario, equipo, rol)` con la membresía del actor en `{teamId}`. `admin` = flag global, sin membresía. Bajo emulación se evalúa al **usuario emulado** y solo para lecturas (§8).

| # | Acción (matriz §2 de ACLARACIONES) | Endpoints | Regla de servidor |
|---|---|---|---|
| 1 | Ver tablero | `GET /teams/{t}/board`, `GET /cards/{id}` | member: solo `assignee_id = usuario`; lead: todas del equipo; admin: 403 (salvo emulación) |
| 2 | Crear tarjeta | `POST /teams/{t}/cards` | member: `assigneeId` forzado a sí mismo; lead: `assigneeId` opcional (miembro activo del equipo); exige sprint activo |
| 3 | Editar contenido | `PATCH /cards/{id}` | member: solo si es suya y sin tocar `assigneeId`; lead: cualquiera del equipo |
| 4 | Mover entre columnas | `POST /cards/{id}/move` | member: solo propias; lead: cualquiera; transiciones de la tabla siguiente |
| 5 | Reasignar responsable | `PATCH /cards/{id}` con `assigneeId` | solo lead (o admin emulando a lead: lectura ⇒ 403) |
| 6 | Bloquear / desbloquear | `POST /cards/{id}/move` con `column=blocked` / salida | member: propias; lead: cualquiera; `blocked` exige `reason` (400/422) y solo desde `todo`/`in_progress`; desbloquear solo a `previousColumn` y limpia `blockedReason`/`previousColumn` |
| 7 | Gestionar sprints | `POST/PATCH /teams/{t}/sprints…`, `…/close`, `GET /teams/{t}/sprints` | solo lead del equipo |
| 8 | Invitar miembro | `POST/GET/DELETE /teams/{t}/invitations…` | solo lead del equipo |
| 9 | Dar de baja a un miembro | `DELETE /teams/{t}/members/{userId}` | solo lead; el objetivo debe ser `member` del equipo (a un lead lo revoca el admin); no puede dejar el equipo sin lead |
| 10 | Crear equipo / nombrar o revocar lead (principal y sucesor en preparación) | `/admin/teams…`, `/admin/teams/{t}/leads…`, `/admin/teams/{t}/leads/{userId}/promote` | solo admin: `POST …/leads {userId, kind}` — `principal` sólo si no hay principal (409 `PRIMARY_LEAD_ALREADY_ASSIGNED`), `sucesor` exige principal (409 `PRIMARY_LEAD_REQUIRED`) y máximo 1 (409 `SUCCESSOR_ALREADY_ASSIGNED`); el sucesor es lead con los mismos permisos (`RequireLead` no distingue `lead_kind`); `DELETE …/leads/{userId}` — sucesor: sale del equipo; principal: exige sucesor y lo promueve en la misma tx (si no hay → 409 `PRIMARY_LEAD_REQUIRED`); `POST …/leads/{userId}/promote` — `userId` debe ser el sucesor actual (si no, 404): el sucesor pasa a principal y el principal sale del equipo |
| 11 | Gestionar cuentas | `/admin/users…`, `…/password-reset` | solo admin |
| 12 | Gestionar categorías | `/admin/categories…` (global, admin) · `/teams/{t}/categories…`, `/global-categories…`, `…/category-requests/{id}/approve|reject` (lead, su equipo) | admin: catálogo global; lead: categorías de su equipo, activación de globales, resolver solicitudes |
| 13 | Leer log de auditoría | `GET /audit` | solo admin |
| 14 | Emular a member/lead (solo lectura) | `POST /admin/emulations`, `DELETE /admin/emulations/{id}` + lecturas de tablero | solo admin; objetivo no admin y con membresía; una emulación abierta por admin; toda escritura bajo emulación 403 `EMULATION_READ_ONLY` salvo cerrar la emulación o logout |
| 15 | Solicitar categoría | `POST /teams/{t}/category-requests` | solo `member` del equipo (el lead crea la categoría directo) |

**Lectura de apoyo (no suma celdas a la matriz de 15 acciones):** `GET /teams/{teamId}/members` — sólo el **lead del equipo** (`member` → 403; no-miembro/admin → 404) → `[{userId, email, role, leadKind, isActive}]` ordenado por `lower(email)`; incluye inactivos (sólo los activos son asignables). Alimenta los combobox de responsable (P-14) y la gestión de miembros (P-15). Se considera parte de las acciones de gestión del lead (7/9/10). **Admin:** `GET /admin/teams/{teamId}/members` (admin-only, mismo `TeamMember[]`) alimenta la consola admin (P-16: mostrar lead principal/sucesor y candidatos); no cambia la matriz.

**Transiciones de columna de una tarjeta** (siempre en sprint activo y con permiso #4):

| Desde \ Hacia | `todo` | `in_progress` | `blocked` | `completed` |
|---|---|---|---|---|
| `todo` | reordenar | sí | sí (exige `reason`) | sí |
| `in_progress` | sí | reordenar | sí (exige `reason`) | sí |
| `blocked` | solo si era el origen | solo si era el origen | no | solo si era el origen |
| `completed` | sí | sí | **no** | reordenar |

`completed` → otra columna = reabrir; permitido (no contradice ninguna decisión). `blocked` solo sale a `previousColumn`. `position`: entero; el servidor renumera en pasos de 1000 al insertar/mover; sin `position` se añade al final.

**Convenciones de error:** 401 sin sesión; **404** si el recurso no existe o queda fuera del alcance del actor (equipo ajeno, tarjeta ajena no visible); **403** si está en el alcance pero el rol/ownership no permite la acción; **409** conflicto de estado; **422** validación. Formato `application/problem+json` (RFC 9457) con `code` estable (`AUTH_REQUIRED`, `FORBIDDEN`, `NOT_FOUND`, `EMULATION_READ_ONLY`, `SPRINT_CLOSED`, `SPRINT_ALREADY_ACTIVE`, `SPRINT_ALREADY_SCHEDULED`, `PRIMARY_LEAD_REQUIRED`, `PRIMARY_LEAD_ALREADY_ASSIGNED`, `SUCCESSOR_ALREADY_ASSIGNED`, `ADMIN_NOT_MEMBER`, `INVITATION_PENDING`, `INVITATION_EXPIRED`, `INVITATION_USED`, `ALREADY_MEMBER`, `ADMIN_CANNOT_JOIN`, `CATEGORY_NOT_AVAILABLE`, `CATEGORY_NAME_DUPLICATE`, `REQUEST_NOT_PENDING`, `INVALID_TIMEZONE`, `NO_ACTIVE_SPRINT`, …). `LAST_LEAD_REQUIRED` queda retirado: lo reemplaza `PRIMARY_LEAD_REQUIRED` (AD-25).

**Flujo API First (ADR-09):**
1. Se edita `docs/openapi.yaml` (y este dossier si cambia una regla de servidor) **antes** que el código.
2. Gate: `npx @redocly/cli lint docs/openapi.yaml` sin errores. Hoy no hay remoto ni CI: el lint es un gate manual; queda recomendado como paso obligatorio del pipeline en cuanto exista.
3. Recién se implementa en `api/` y se consume en `web/` contra el contrato. Si implementar revela un hueco, se corrige primero la spec; si es una decisión de producto, pasa por `docs/ACLARACIONES.md`.
4. Las pruebas (P-17 y QA) usan el contrato y la matriz de §2 como oráculo.
5. Sin generadores obligatorios en v1: servidor y SPA se escriben contra la spec; opcionalmente pueden generarse tipos TypeScript desde el YAML sin cambiar el contrato. El contrato ya se escribió (P-01) y validó (P-03) antes de implementar la primera operación de dominio (P-03 solo `/health`; P-04 empieza `auth`).

## 6. Convención horaria (A-4, ADR-08)

- **Almacenamiento y lógica:** todo instante en UTC (`timestamptz`; en .NET `DateTimeOffset` en UTC). Nada de hora local en BD.
- **Frontera front↔API:** todo instante viaja en ISO-8601 **con desplazamiento explícito** (p. ej. `2026-12-16T23:59:59.999-06:00`). El API acepta cualquier offset y lo normaliza a UTC.
- **Offset emitido:** el cliente puede pedir la hora nativa con la cabecera `X-Timezone: <IANA>` (el front envía la suya; en vistas de equipo, la del equipo). Sin cabecera: recursos de equipo → zona del equipo; resto → UTC (`Z`). Se aplica igual en todos los `date-time` de las respuestas.
- **Fechas de sprint:** `startOn`/`endOn` son fechas de calendario `YYYY-MM-DD` en la zona del equipo. `endsAt` es el instante en que expira `endOn`: **00:00 del día siguiente a `endOn` en la zona del equipo** (= todo el día `endOn` inclusive; equivale a "hasta 23:59:59.999 locales"). El job cierra en el primer tick con `now ≥ endsAt`.
- **Ejemplo ida y vuelta (CST):** equipo `America/Mexico_City` (−06:00), `endOn = 2026-12-15` → `endsAt = 2026-12-16T00:00:00-06:00` = `2026-12-16T06:00:00Z`. El último minuto local es `23:59` = `05:59Z`; el primer instante en que el job ve el sprint vencido es `06:00:00Z`. En la UI: "15 dic, 23:59 (CST)".
- En DST la zona resuelve el offset (p. ej. `America/Chicago`: −06:00 en invierno, −05:00 en verano); `ends_at` se recalcula si cambian fechas o zona.

## 7. Auditoría y categorías (reglas que el contrato no expresa)

**Auditoría (`audit_log`):**
- Se audita **toda escritura de tablas de dominio**: `users` (sin secretos), `teams`, `memberships`, `invitations`, `sprints`, `cards`, `categories`, `team_category_activations`, `category_requests`, `emulation_sessions`, `instance_settings`. `sessions`/login/logout **no** son datos de dominio y no se auditan (D-23: los inicios de sesión exitosos no se registran). El alta del admin del setup (`user:create`) y la actualización de `instance_settings` (`base_url`/cierre) se auditan con actor `system`, sólo con claves seguras (nunca contraseña, hash ni token).
- `action`: `create` (`before = null`), `update` (`before`/`after`), `delete` (solo `memberships` al dar de baja/revocar; `after = null`). En `users`, un cambio/reseteo de contraseña se registra como `update` con `after: {"passwordChanged": true}` sin hash.
- **Lista negra de campos en el serializador:** `password`, `password_hash`, `passwordHash`, `token`, `token_hash`, `tokenHash`, `session_id`, `token` de invitación. Prueba P-07/P-17: serializar el log completo y buscar hashes/tokens no debe encontrar ninguno.
- Cierre de sprint: fila(s) de `sprint` + **una fila por tarjeta movida** (`before {sprintId}`, `after {sprintId}`). Si el cierre es del job: `actor_kind='system'`, `actor_user_id=null`; si es manual: `actor_kind='user'`.
- Inicio de emulación = `create` de `emulation_session`; fin = `update` con `ended_at` (actor siempre el admin real).
- La fila se escribe en la **misma transacción** que la mutación. `GET /audit`: solo admin, `page/pageSize` (máx. 200), filtros `from`, `to`, `entity`, `entityId`, `teamId`, `actorId`, orden `occurred_at DESC, id DESC`.

**Categorías y solicitudes:**
- Disponible(equipo) = `{globales activas con activación del equipo} ∪ {categorías del equipo activas}`. `categoryId` de una tarjeta solo puede ser una categoría *disponible*; máximo una (un FK). Al desactivar, las tarjetas existentes conservan `category_id` y el nombre se sigue mostrando; la categoría solo deja de ofrecerse.
- Nombres únicos (case-insensitive): globales entre globales; de equipo entre las categorías de ese equipo **y** contra las disponibles del equipo. Validación al crear (409) y al aprobar una solicitud (409, la solicitud queda `pending`).
- Solicitud: solo `member` la crea (nombre + motivo opcional); lead ve todas las del equipo, el member solo las propias; resolver solo `pending` (409 `REQUEST_NOT_PENDING`); aprobar crea la categoría de equipo activa y enlaza `category_id`; rechazar no crea nada; no vencen.

## 8. Emulación (solo lectura)

- `POST /admin/emulations {targetUserId}` → sesión abierta (409 si el admin ya tiene una; 400 si el objetivo es admin o no tiene membresías). `DELETE /admin/emulations/{id}` la cierra; `POST /auth/logout` también la cierra. Ambas dejan fila de auditoría.
- Con emulación abierta (`Me.emulation != null`): las **lecturas de tablero** (`GET /teams/{t}/board`, `GET /teams/{t}/sprints…`, `GET /cards/{id}`) se resuelven con las membresías del **emulado** (404 si el emulado no pertenece a ese equipo). Las demás lecturas del admin siguen siendo de admin.
- **Toda** petición mutante (POST/PATCH/PUT/DELETE) con emulación abierta → 403 `EMULATION_READ_ONLY`, salvo `DELETE /admin/emulations/{id}` y `POST /auth/logout`. No hay escrituras "como el emulado": por eso el log no necesita doble actor.
- No requiere contraseña del emulado, no crea sesión de él y no se puede emular a otro admin.

## 9. Seguridad (base para P-18)

- **Contraseñas:** Argon2id (ADR-07); nunca se registran ni se devuelven.
- **Sesión:** token opaco 256 bits (base64url) en cookie `HttpOnly`, `SameSite=Lax`, `Secure` en producción; en BD solo SHA-256; 12 h absolutas; se revoca al desactivar cuenta, resetear contraseña o hacer logout; el logout también cierra emulación abierta.
- **Invitaciones:** token 256 bits en el enlace, solo hash en BD, un solo uso (`accepted_at`), 7 días; el enlace se devuelve **una sola vez** en la respuesta del `POST` (no se puede releer; si se pierde, el lead revoca y crea otra); la página pública solo muestra email, nombre del equipo, estado y si existe cuenta.
- **CSRF:** `SameSite=Lax` + validación de cabecera `Origin` en métodos mutantes (debe coincidir con el origen del proxy); sin CORS. Excepción acotada ADR-14/P-36: con la instancia **pendiente de setup**, `POST /api/setup/complete` compara `Origin` contra `{Request.Scheme}://{Request.Host}` de la propia petición (mismo origen real; ausente permitido; ajeno `403 FORBIDDEN_ORIGIN`), ya que todavía no hay `base_url`; tras inicializar se usa `base_url`/entorno.
- **No enumeración:** login genérico 401; invitación inválida/vencida/usada → 404/409 sin revelar si el email existe.
- **Cabeceras (las añade el proxy):** `X-Content-Type-Options`, `Referrer-Policy`, CSP básica para la SPA, HSTS en producción.
- No se registran valores sensibles en logs de aplicación.

## 10. Decisiones de arquitectura tomadas al no estar fijadas (revisables por el master)

| # | Decisión | Reversibilidad |
|---|---|---|
| AD-01 | `sessions`/login no se auditan (sí se audita la emulación) | Baja (añadir filas no rompe contrato) |
| AD-02 | Revocar lead = eliminar su membresía (no queda como member); asignar lead a un member existente = ascenderlo | Baja (cambio de regla, no de esquema) |
| AD-03 | Un lead solo da de baja a `member`; revocar leads es del admin | Baja |
| AD-04 | `POST /admin/users` acepta `isAdmin` (falso por defecto); `PATCH` solo `isActive`; no hay cambio de admin posterior | Baja |
| AD-05 | Categorías nunca se borran; desactivar siempre se permite; renombrar no cambia la tarjeta (referencia por id) | Baja |
| AD-06 | No hay `DELETE` de tarjetas en v1 | Media si se quisiera (añadir endpoint + auditoría) |
| AD-07 | `PATCH` de sprint acepta fechas pasadas (el job cierra); la validación "futuro" solo aplica al crear/programar | Baja |
| AD-08 | Primer sprint (sin activo) queda activo al crearse con `started_at=now()` | Baja |
| AD-09 | El programado sobrescribe `start_on` con la fecha local de su activación | Baja |
| AD-10 | Reordenar tarjetas: `position` entero en pasos de 1000, servidor renumera, last-write-wins | Baja |
| AD-11 | Invitación pendiente duplicada = 409; se revoca y se crea otra; no hay índice parcial único | Baja |
| AD-12 | Emulación = estado en servidor (no cabecera); bloquea todas las escrituras salvo cerrar emulación/logout | Baja |
| AD-13 | `X-Timezone` (IANA) elige el offset emitido; por defecto zona del equipo o UTC | Baja |
| AD-14 | Job cada 30 s; cierre efectivo en el primer tick con `now ≥ ends_at` (latencia ≤ 30 s tras el límite) | Baja (`AUTOCLOSE_INTERVAL_SECONDS`) |
| AD-15 | Cookies: sesión 12 h absolutas; sin "recordarme" | Baja |
| AD-16 | Sin SMTP: el enlace de invitación se muestra una vez en la respuesta del `POST` al lead | Baja (si hay SMTP después, se añade envío) |
| AD-17 | `PATCH /admin/users/{id}` rechaza que un admin desactive su propia cuenta (409 `CANNOT_DEACTIVATE_SELF`): evita dejarse fuera sin otro admin, y el admin semilla de entorno no reactiva cuentas existentes | Baja (levantar la regla no cambia esquema) |
| AD-18 | Elegibilidad de lead: asignar como lead un usuario inexistente → 404; cuenta `is_admin` → 409 `ADMIN_NOT_MEMBER`; usuario inactivo → 422 `USER_INACTIVE`; si era `member` del equipo se promueve a `lead` (AD-02) | Baja |
| AD-19 | `inviteUrl = {PUBLIC_BASE_URL}/invite/{token}` (`PUBLIC_BASE_URL` por entorno, default `http://localhost:8080`); la ruta `/invite/{token}` la sirve la SPA (fallback de nginx) y la página la implementa P-13; `GET /invitations/{token}` es la fuente de datos pública | Baja |
| AD-20 | `X-Timezone` todavía no se honra en los endpoints globales de P-04 a P-07 (`/audit` y sellos de tiempo salen en UTC `Z`); el front convierte. A partir de P-08 los recursos de equipo (sprint: `endsAt` y fechas) se emiten con el offset nativo de la zona del equipo (o de `X-Timezone` si se envía), según §6. Honrarla en `/audit` queda opcional para después | Baja (middleware de salida) |
| AD-21 | Reordenar/mover renumera `position` de las tarjetas hermanas de la columna (pasos de 1000) **sin auditar cada hermana**; se audita sólo la tarjeta movida con `{column, position, blockedReason, previousColumn}` | Baja |
| AD-22 | `GET /teams/{id}/board`: member → `sprint` activo, sólo sus tarjetas y `nextSprint: null`; lead → todas las del sprint activo + `nextSprint` si hay programado; admin sin emular → 403. `GET /cards/{id}`: member → sólo tarjeta propia del sprint activo; lead → cualquier tarjeta de su equipo (incluidos cerrados, lectura); admin → 404 | Baja |
| AD-23 | `PATCH` del **temporal** activo sin fecha con un `endOn` anterior a su `startOn` ajusta `start_on = end_on` (respeta `ck_sprints_dates` y permite el caso «fijar fecha pasada → el job lo cierra»); en sprints `origin='lead'` con `endOn < startOn` sigue siendo 422. Job: primer tick inmediato y luego cada intervalo; tope 50 cierres/equipo/tick | Baja |
| AD-24 | Emulación: objetivo admin/inactivo/sin membresía → 422 `TARGET_NOT_ELIGIBLE`; con emulación abierta, `POST /admin/emulations` → 403 `EMULATION_READ_ONLY` (409 `EMULATION_ALREADY_OPEN` sólo por carrera del índice); `DELETE` ajena/cerrada → 404; el guardia de solo lectura corre antes de permisos/validaciones; sólo se emulan `board`, `GET sprints`, `GET sprint`, `GET card`; logout cierra y audita la emulación | Baja |
| AD-25 | Contrato de sucesión: `POST /admin/teams/{t}/leads` recibe `{userId, kind:'principal'\|'sucesor'}` → 200 `Membership` (con `leadKind`); `DELETE …/leads/{userId}` sobre el principal con sucesor promueve y saca al principal en la misma tx → 204; nuevo `POST …/leads/{userId}/promote` → 200 `Membership` (si `userId` no es el sucesor actual → 404); `Membership` añade `leadKind ∈ {principal, sucesor, null}`; `LAST_LEAD_REQUIRED` se reemplaza por `PRIMARY_LEAD_REQUIRED` | Baja |
| AD-26 | Desactivar cuenta (`PATCH /admin/users/{id}` `isActive=false`): si es principal de algún equipo — con sucesor → el sucesor pasa a principal y la membresía del principal se elimina; sin sucesor en algún equipo → 409 `PRIMARY_LEAD_REQUIRED` (aborta todo, nada cambia); si es sucesor → se elimina su membresía (libera el cupo). Migración 0002: por equipo, el lead más antiguo queda `principal`, el segundo `sucesor` y los demás se degradan a `member` (determinista por `created_at, id`) | Baja |
| AD-27 | `GET /teams/{teamId}/members` (lead-only, `TeamMember`: `userId,email,role,leadKind,isActive`, orden `lower(email)`): lectura de apoyo para elegir responsable (P-14) y gestionar miembros (P-15); `member` 403; no-miembro/admin 404; no cambia la matriz de 15 acciones/45 celdas | Baja |
| AD-28 | `GET /admin/teams/{teamId}/members` (admin-only, mismo `TeamMember[]`, orden `lower(email)`, incluye inactivos): roster para la consola admin (P-16: mostrar lead principal/sucesor y candidatos); lectura de apoyo, no cambia la matriz | Baja |
| AD-29 | Endurecimiento tras P-18 (en `task/P-18`): (a) validación de `Origin` en métodos mutantes — si la cabecera está presente y no coincide con el origen público (`PUBLIC_BASE_URL`) → 403 `FORBIDDEN_ORIGIN`; ausente se permite (clientes no-navegador; los navegadores envían `Origin`); (b) rate limit: login 10/min por (IP+email) y accept 10/min por IP → 429 `RATE_LIMITED` (configurable por entorno; IP real vía forwarded headers); (c) cabeceras en Caddy (`X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, CSP `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`; HSTS sólo con TLS) y equivalentes en nginx; (d) límites: `description` ≤ 4000, `blockedReason` ≤ 500 (API + CHECK en migración 0003), `entityId` de auditoría ≤ 100, `page` ≤ 10000 | Media |

## 11. Consecuencias y documentos afectados

| Documento / subtarea | Qué cambia con este dossier |
|---|---|
| `docs/openapi.yaml` | Nuevo contrato (33 operaciones); fuente para P-04 a P-16; P-17 lo usa como oráculo |
| `docs/PLAN.md` | P-01 entregado salvo el validador OpenAPI (no ejecutado por el architect); P-02 debe crear **12 tablas** (10 entidades + activación + `sessions`); P-03 compose de 4 servicios (ADR-01); P-10 (job) = `BackgroundService` en la API (ADR-03); P-11/P-17 usan el ejemplo CST de §6; P-13 a P-16 usan `X-Timezone` y `Me.emulation` |
| `docs/ACLARACIONES.md` | Sin decisiones nuevas; §7 (A-4) queda implementada por §6 y ADR-08 |
| `index.md` | Sin cambios; checklist §6 intacta (P-19 la verifica) |
| Coste | 4 servicios + proxy en compose (ADR-01); job en proceso (sin servicio extra); Argon2id añade una dependencia NuGet |
| Reversibilidad | Topología 4→2 servicios: cambiar `docker-compose` y mover build SPA a `wwwroot` (sin tocar API); ADR-02/03: `ends_at` se puede recalcular o mover el job a cron sin cambiar contrato |

## 12. Aceptación de P-01

- [x] Dossier en `docs/` con OpenAPI, modelo de 10 entidades, 45 celdas con regla de servidor, topología de 4 servicios y origen único de cookie.
- [x] El contrato declara formato de fecha en la frontera (ISO-8601 con offset), almacenamiento en UTC, `X-Timezone` y ejemplo CST ida y vuelta (§6).
- [x] Alternativas rechazadas con razón (ADR-01 a ADR-08).
- [x] **Validación formal del OpenAPI**: ejecutada en P-03 con `@redocly/cli@2.94.0`: válido, 0 errores, 58 warnings semánticos (no bloqueantes). El YAML quedó con 5 correcciones formales (comillas en textos con `:`, coma entrecomillada y `servers` con `/api`). Se cerró la única casilla que el architect no podía ejecutar.
