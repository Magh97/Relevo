# P-39 — Revisión de seguridad: setup web, compose y publicación pública (`v1.1.1`)

> **Fecha:** 2026-12-17 · **rol:** security (read-only) · **revisión del árbol:** `41dc317` (`main`), release `v1.1.1` (tag `92cd75e`) · **repo:** `https://github.com/Magh97/Relevo` (público, MIT).
> **Alcance:** cambios desde la revisión P-18 (`docs/security/P-18-revision.md`, ADR-29): instalación inicial guiada por web (ADR-14/D-39; commits P-31 `79d6a8f`, P-32 `e1511fe`, P-36 `908ded8`), split de compose base/dev (P-33 `3f8059f`), compose de prueba aislado en 9091 (P-35 `3f31872`), sitio comunitario y publicación GitHub Pages/Releases con repo público (ADR-11/12/13; P-27…P-30, P-37 `92cd75e`).
> **Método:** revisión estática de código, configuración y documentos; listado/escaneo del árbol remoto vía API de GitHub (416 archivos en `41dc317`, 37 reportes de QA trackeados escaneados); sin ejecución de POST ni modificación de stacks/archivos.

## Resumen ejecutivo / veredicto

**No hay hallazgos Alta ni Media nuevos. No bloquea usar ni publicar `v1.1.1`; apto para herramienta interna y para instalación comunitaria con las mitigaciones y gaps declarados.** Se registran **1 Baja nueva** (reportes de QA trackeados en repo público, sin secretos reales), **3 Bajas preexistentes/aceptadas** y **5 observaciones Info/aceptadas**; además 1 mejora menor de test.

## Hallazgos

| ID | Sev. | Título | Evidencia | Impacto | Recomendación | Esf. | Tipo |
|---|---|---|---|---|---|---|---|
| S-1 | **Baja** | Reportes QA trackeados en repo público (`tests/qa-p19/reports/*.txt/.exit`, `tests/reports/*.txt`) | Árbol remoto `41dc317`: 37 archivos; escaneo de `tablero_session=valor`, `$argon2`, SHA-256, JWT, Bearer → 0 hits; sólo texto `OK:`/emails demo (`smoke-admin.txt:1`, `smoke-auth.txt:2`); `*.log` no trackeados (`.gitignore:27`) | Muy bajo: sin cookies/tokens/hashes reales; expone salidas de QA/emails demo ya públicos y ruido | Añadir `tests/**/reports/` a `.gitignore` y sacar del índice (`git rm -r --cached tests/qa-p19/reports tests/reports`) si no se quiere historial de QA | S | Nueva (aceptada implícitamente, no documentada) |
| S-2 | **Baja** | `COOKIE_SECURE` default `false` en compose base | `docker-compose.yml:33` (`${COOKIE_SECURE:-false}`); API default secure (`Program.cs:25`); README:215/345 advierte `true` en TLS | Si se expone por HTTPS sin fijar `COOKIE_SECURE=true`, la cookie viaja sin `Secure` (riesgo de downgrade/red) | Documentar en VPS como obligatorio (ya está) o cambiar default (rompe LAN HTTP local); mantener y resaltar en guía VPS | S | Preexistente/aceptada (I1 P-18) |
| S-3 | **Baja** | Credenciales demo en repo público y compose (`tablero_dev_password`, `admin-dev-password`) | `docker-compose.yml:10,32`; `docker-compose.dev.yml:12-13`; README:39/131/203-215 | Hosts que no las cambien quedan con credenciales conocidas; usar `dev.yml` en prod crea admin demo | README ya advierte; considerar generación/plantilla `.env.example` en una iteración | S | Preexistente/aceptada (I1, ADR-14 alt. 5) |
| S-4 | **Info/Baja** | Acciones de Pages fijadas por tag, no por SHA | `.github/workflows/pages.yml:26,29,34,39` (`@v4/@v5/@v3/@v4`) | Supply chain si un tag upstream se mueve; el workflow sólo corre en `push main`/dispatch, permisos acotados y sube sólo `web/public/sitio` | Fijar acciones por SHA de commit | S | Preexistente/aceptada |
| S-5 | **Info** | GitHub Pages sin CSP propia | `docs/adr/ADR-13-publicacion-landing-github-pages.md` (§1/aceptado); sitio sin JS/formularios/cookies, rutas relativas y `href` a GitHub | Defensa en profundidad ausente en el host estático | Opcional: `<meta http-equiv="Content-Security-Policy" content="default-src 'self'">` (evaluar compatibilidad con estilos propios) | S | Aceptada (ADR-13) |
| S-6 | **Info** | `Origin` ausente permitido en `POST /api/setup/complete` (y resto API) | `OriginValidationMiddleware.cs:120-128,140-150`; tests `SetupTests.cs:294,306-324` | Sin cookie de sesión + token de 256 bits: CSRF/login-CSRF no aplica al setup; clientes no-navegador requieren ausente | Mantener (documentado AD-29/D-39) | — | Aceptada |
| S-7 | **Info** | Token de instalación visible una vez en `docker compose logs api` | `SetupService.cs:51-56`; `SetupState.cs:32` (32 bytes aleatorios), `:48-57` (SHA-256 + `FixedTimeEquals`) | Quien lea logs del host ve el token; sólo mientras pendiente; en memoria, no BD/auditoría/respuesta | Documentar acceso a logs como privilegio del operador (ya en ADR-14) | — | Aceptada (ADR-14) |
| S-8 | **Info/PASS** | `base_url` usado directo en `inviteUrl` | `InvitationEndpoints.cs:257-259`; validación estricta `SetupValidation.cs:8-55` (sin userinfo/path/query/fragmento, ≤200); JSON por `Results.Json` | Sin inyección/escape: lo fija el operador autenticado con token | Ninguna | — | PASS/diseño |
| S-9 | **Info/Mejora** | Falta test explícito de invitación pública bloqueada mientras está pendiente | `SetupTests.cs:406-442` prueba rutas de negocio genéricas; middleware `SetupRequiredMiddleware.cs:20-30` no exime rutas de negocio; orden `Program.cs:82-88` | Cobertura indirecta; el guardia se aplica por prefijo `/api/` a todo endpoint no exento | Añadir caso `GET /api/invitations/{token}` → `409 SETUP_REQUIRED` | S | Mejora menor |

## Controles PASS relevantes

- **Token de instalación y una sola vez:** `SetupState.cs:32,48-57` (32 bytes aleatorios, comparación SHA-256 + `FixedTimeEquals`, sólo en memoria); `SetupService.cs:94-101,146,150-244` (`FOR UPDATE`, `EXISTS admin`, email duplicado, `COMMIT`, `201` sin `Set-Cookie`, `MarkInitialized`); concurrencia test `SetupTests.cs:964`; cierre tras inicializar `SetupService.cs:164-167`; `SETUP_TOKEN` opcional sin imprimirse; nunca en BD/auditoría/respuesta.
- **Rate limit del setup:** `SetupRateLimits.cs:27-42` (IP, 5/min), `Program.cs:44,60`; `429 RATE_LIMITED` + `Retry-After: 60` (`Program.cs:47-57`); tests `SetupTests.cs:454-480`.
- **Guardia de estado pendiente:** `SetupRequiredMiddleware.cs:20-30` sólo exime `/api/health`, `/api/setup/status`, `/api/setup/complete` y OPTIONS; no exime negocio/login/invitaciones/emulación/admin; tests `:406-451`.
- **Fix P-36 de `Origin`:** `OriginValidationMiddleware.cs:66-97,138-154`: con instancia pendiente y `POST /api/setup/complete`, compara contra `{Request.Scheme}://{Request.Host}` normalizado y rechaza `/\?#@`; mismo origen/puerto no default → sigue; `Origin` ajeno → `403 FORBIDDEN_ORIGIN`; ausente → permitido; mayúsculas/puertos default normalizados; con instancia inicializada y resto de endpoints se mantiene `base_url`/env/default. Tests `SetupTests.cs:267-374,815-904`.
- **Auditoría:** `AuditWriter.cs:66` (lista blanca `instance_settings` sólo `baseUrl`/`setupCompleted`), `:161-179` (guardia `$argon`, `tablero_session`, SHA-256, `passwordHash`); `SetupService.cs:217-239` actor `System`; contraseña/hash/token nunca en auditoría ni logs (salvo línea única del token al arrancar pendiente).
- **Secretos en repo público:** 0 `.env`/`.pem`/`.key`/`.crt`/`.zip`/`.log` trackeados; sólo credenciales demo documentadas (`tablero_dev_password`, `admin-dev-password`, `admin@example.com`); fixtures `$argon2id$` en tests sin valor real; reportes QA escaneados sin cookies/hashes/tokens reales.
- **Compose y despliegue:** base comunitario sin admin semilla ni `dev_seed.sql` (`docker-compose.yml`), `backend: internal`, sólo `proxy` publica `8080:80`, imágenes por digest; dev separado (`docker-compose.dev.yml`); test aislado (`docker-compose.test.yml`, `name: relevo-test`, `9091`, sin seed); DB no publicada.
- **Sitio/Pages:** HTML sin `<script>`, formularios ni cookies; `href` relativos y a GitHub (`v1.1.1`); workflow sin `pull_request`, sube sólo `web/public/sitio`, permisos acotados (`contents: read`, `pages: write`, `id-token: write`), `environment: github-pages`, sin secrets.
- **Cabeceras:** `proxy/Caddyfile` y `web/nginx.conf` sin cambios desde P-18 (`4f75a68`): mismas cabeceras/CSP; `/sitio/` bajo las mismas cabeceras.
- **Sin dependencias nuevas:** `Tablero.Api.csproj` (Konscious.Argon2 1.3.1, Npgsql 10.0.4; sin paquetes de setup); `web/package.json` sin paquetes de setup.
- **OpenAPI:** `/api/setup/status` y `/api/setup/complete` con `security: []`, `no-store`, 403/409/422/429/503 y contrato sin cookie (`docs/openapi.yaml:55-107`).
- **Cobertura de pruebas:** `.NET` `SetupTests.cs` (base URL, token, Origin P-36, middleware, rate limit, admin seeder, migración 0004, concurrencia, email/admin existente), `SecurityHardeningTests.cs` (Origin, rate limit, límites); Vitest `SetupPage.test.jsx` (bootstrap, 403/409/422/429, red, resumen sin secretos), `setup.test.js`; `scripts/smoke.sh:13-60`, `tests/e2e/run-e2e.mjs:170-181`.

## Gaps declarados y observaciones (sin cambio)

- Repo público con credenciales demo (ADR-13/README; S-3).
- Pages sin CSP propia (ADR-13; S-5).
- Acciones de Pages por tag (S-4).
- `Origin` ausente permitido (AD-29; S-6).
- Token de instalación en logs del host mientras está pendiente (ADR-14; S-7).
- `COOKIE_SECURE` default `false` en compose local/LAN y `POSTGRES_PASSWORD` demo (I1 P-18/README; S-2/S-3); en VPS usar `COOKIE_SECURE=true` y credenciales propias.
- Reportes QA trackeados (S-1) y caso de test de invitaciones pendiente (S-9).

## Recomendaciones si se decide corregir (no aplicadas en esta revisión)

- **S-1:** añadir `tests/**/reports/` a `.gitignore` y retirar del índice `tests/qa-p19/reports` y `tests/reports` (no elimina del historial público, pero evita más ruido; no hay secretos reales).
- **S-2:** mantener el default `false` para LAN HTTP y resaltar en README/VPS que `COOKIE_SECURE=true` es obligatorio sobre TLS (o adoptar un default true con override explícito para LAN).
- **S-4:** fijar `actions/checkout`, `actions/configure-pages`, `actions/upload-pages-artifact` y `actions/deploy-pages` por SHA de commit.
- **S-9:** agregar a `SetupTests.cs` el caso `GET /api/invitations/{token}` → `409 SETUP_REQUIRED` con instancia pendiente.
- **S-5:** opcional, evaluar meta CSP en `web/public/sitio/index.html` (`default-src 'self'`), validando que los estilos propios sigan aplicando.

## Aplicación de mejoras — P-40 (2026-12-17)

El operador aprobó aplicar S-1, S-2, S-4 y S-9. Commit **`192386172f91165edc0ea29fcbc8e5f313048b2f`** (`task/P-40`, `fix(P-40): mejoras de seguridad S-1/S-2/S-4/S-9...`, push fast-forward `main` `d505773..1923861`; tags `v1.0.0`/`v1.1.0`/`v1.1.1` intactos):

- **S-1 aplicada:** `.gitignore` incluye `tests/**/reports/`; los 37 reportes de QA (`tests/qa-p19/reports`, `tests/reports`) se retiraron del índice con `git rm -r --cached` (siguen en disco, ignorados; no se reescribió el historial público, donde no había secretos reales). `git ls-files tests/qa-p19/reports tests/reports` vacío.
- **S-2 aplicada (sin cambiar el default `false`):** comentario en `docker-compose.yml` y `docker-compose.test.yml` junto a `COOKIE_SECURE`: «En VPS/producción detrás de TLS: COOKIE_SECURE=true (obligatorio; el default false es para HTTP local/LAN).»; `README.md` §VPS/TLS y §10 con aviso en negrita «Obligatorio `COOKIE_SECURE=true` cuando se sirve por HTTPS/TLS».
- **S-4 aplicada:** `.github/workflows/pages.yml` con acciones fijadas por SHA de commit (comentario de versión mayor): `actions/checkout@11d5960a326750d5838078e36cf38b85af677262 # v4`; `actions/configure-pages@983d7736d9b0ae728b81ab479565c72886d7745b # v5`; `actions/upload-pages-artifact@56afc609e74202658d3ffba0e8f6dda462b719fa # v3`; `actions/deploy-pages@d6db90164ac5ed86f2b6aed7e0febac5b3c0c03e # v4`. YAML válido, sin `@v*` sueltos; workflow Pages run `50217258501` (headSha P-40) **success**; landing 200 con `v1.1.1.zip`.
- **S-9 aplicada:** nuevo test `PendingInstance_PublicInvitationEndpoint_ReturnsSetupRequiredWithoutCallingNext` en `api.Tests/SetupTests.cs`: con instancia pendiente `GET /api/invitations/{token}` → `409 SETUP_REQUIRED` (`application/problem+json`), sin invocar `next` ni mutar estado; con instancia inicializada no bloquea. Suite .NET **271/271** (270 + 1 nuevo).
- **Pendientes opcionales:** S-5 (meta CSP en la landing) no aplicada; S-3/S-6/S-7/S-8 se mantienen como gaps declarados/aceptados.
- **Estado:** `main` remoto en `1923861`; árbol limpio; sin cambios en API de producción, web, compose funcional ni releases (los tags no se movieron).

## Archivos/insumos inspeccionados

`api/Setup/*`, `api/Program.cs`, `api/Security/{OriginValidationMiddleware,AuthRateLimits,SessionTokens,Argon2idPasswordHasher}.cs`, `api/Auth/AdminSeeder.cs`, `api/Audit/AuditWriter.cs`, `api/Invitations/InvitationEndpoints.cs:100-329`, `api/Errors/ApiJson.cs`, `db/migrations/0004_instance_settings.sql`, `docs/openapi.yaml:55-107`, `web/src/pages/SetupPage.jsx`, `web/src/lib/setup.js`, `web/src/session/InstallationContext.jsx`, `web/src/App.jsx`, `docker-compose.yml`, `docker-compose.dev.yml`, `docker-compose.test.yml`, `proxy/Caddyfile`, `web/nginx.conf`, `.github/workflows/pages.yml`, `web/public/sitio/index.html`, `api.Tests/SetupTests.cs`, `api.Tests/SecurityHardeningTests.cs`, Vitest de setup, `tests/e2e/run-e2e.mjs`, `scripts/smoke.sh`, `README.md`, `docs/adr/ADR-11…14`, `docs/ACLARACIONES.md`, `docs/PLAN.md`, `docs/security/P-18-revision.md`, árbol remoto `41dc317` (416 archivos) y reportes trackeados (37).
