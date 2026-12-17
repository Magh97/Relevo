# P-18 — Revisión de seguridad v1 (informe)

> Fecha: 2026-12-16 · Rol: security (revisión estática read-only; sin pruebas HTTP empíricas salvo lo indicado).
> Estado: **completa** · Veredicto: **no bloquea v1 en local**; M1, M2 y M3 (Medios) deben corregirse o declararse antes de exponer fuera de localhost → **quick-wins asignados a dev en `task/P-18`**.

## 1. Controles verificados

| Control | Estado | Evidencia |
|---|---|---|
| Aislamiento por equipo / IDOR (cards, sprints, categorías, solicitudes, invitaciones, miembros) | PASS | `TeamAccess.RequireMemberForUserAsync` (team+user, 404 si no miembro), `RequireLeadAsync` (`role=='lead'`); consultas y mutaciones siempre con `team_id` del path; member sólo propias y sprint activo (`CardQueries.cs`, `CardEndpoints.cs`) |
| Admin fuera del tablero; `/api/admin` sólo admin | PASS | filtro `user.IsAdmin` en grupo admin (`Program.cs:131-146`); `CreateCard/UpdateCard/MoveCard` rechazan admin; emulación sólo admin y sólo en las 4 lecturas emuladas (`EmulationContext.cs`) |
| Mass assignment | PASS | DTOs cerrados (`UserUpdateDto` sólo `IsActive`; sin binding de `isAdmin`/`teamId` en body) |
| Sesiones/cookie | PASS | token 32 B aleatorio, sólo SHA-256 en BD; `HttpOnly; SameSite=Lax; Path=/` + `Secure` según `COOKIE_SECURE`; 12 h; revocación en logout/desactivación/reset; login no enumera + hash dummy; Argon2id PHC (m=65536,t=3,p=1) con `FixedTimeEquals`; política ≥12; seed no re-activa desactivados |
| Invitaciones | PASS | token 256 bits, sólo hash en BD, un solo uso con `FOR UPDATE`, 7 días, no se relee en listados, `EMAIL_MISMATCH`, admin bloqueado, duplicado pendiente bloqueado, sin token en auditoría |
| Emulación (guardia solo lectura) | PASS | `EmulationGuardMiddleware` bloquea POST/PATCH/PUT/DELETE con `EMULATION_READ_ONLY` salvo `POST /api/auth/logout` y `DELETE /api/admin/emulations/{id}` (regex anclada); delete filtra `admin_user_id` + `ended_at IS NULL`; un solo emulado abierto por admin |
| Auditoría | PASS | append-only con triggers; `/api/audit` sólo admin; filtros parametrizados; `pageSize ≤ 200`; blacklist de claves sensibles (`AuditWriter`); todas las mutaciones auditadas en la misma transacción |
| SQL / inyección | PASS | Npgsql parametrizado en todas las consultas revisadas; interpolaciones sólo de fragmentos constantes |
| XSS frontend | PASS | sin `innerHTML`/`eval`/`new Function`/`document.write`/`contentEditable`; único `dangerouslySetInnerHTML` en `Icon.jsx` sobre sprite constante; `detail`/`errors` de `problem+json` se renderizan como texto React (`Alert.jsx`, `api.js`) |
| Open redirect / href dinámico / `target=_blank` | PASS | router propio sólo navegación interna; `encodeURIComponent` en navegación; sin `target="_blank"` en `web/src` |
| Token de invitación en frontend | PASS / PARCIAL | no se guarda en `localStorage` ni logs (sólo `tablero.teamId`); leído del path; el `Referer` hacia terceros queda cubierto por M2 (`Referrer-Policy`) |
| Endpoints mutantes por GET | PASS | todas las `MapGet` son lecturas; cierre de sprint = POST |
| CORS | PASS (N.A.) | sin CORS (mismo origen vía proxy) |
| Infra/compose | PASS | sólo proxy publica `8080:80`; db/api/web en red interna; imágenes por digest; logs sin secretos |
| Rate limiting en login/accept | **FAIL (M3)** | sin `RateLimiter` en `api/` |
| Validación `Origin` en mutaciones | **FAIL (M1)** | sin chequeo de `Origin` (requisito `ARQUITECTURA.md` §9) |
| Cabeceras de seguridad proxy/nginx | **FAIL (M2)** | `proxy/Caddyfile` y `web/nginx.conf` sin CSP/nosniff/Referrer-Policy/X-Frame-Options/HSTS |
| Límites de longitud | **PARCIAL (B1)** | título 120, categoría 80, motivo de solicitud 500 sí; `description` de tarjeta y `blockedReason` de bloqueo sin tope |

## 2. Hallazgos

| ID | Sev. | Título | Archivo:línea | Impacto | Repro | Fix recomendado | Esfuerzo |
|---|---|---|---|---|---|---|---|
| M1 | **Media** | Falta validación de `Origin` en métodos mutantes | `api/Program.cs:39-40` (vs `ARQUITECTURA.md` §9) | CSRF depende sólo de `SameSite=Lax` (subdominios same-site, navegadores viejos, login-CSRF) | `POST /api/auth/login` o `POST /api/teams/{t}/cards` con `Origin: https://evil.example` → no hay código que lo rechace | middleware/filtro en POST/PATCH/PUT/DELETE: si `Origin` está presente y ≠ origen público (`PUBLIC_BASE_URL`) → 403 `FORBIDDEN_ORIGIN`; ausente se permite (clientes no navegador; los navegadores envían `Origin`) | S |
| M2 | **Media** | Sin cabeceras de seguridad en proxy/nginx (incl. `Referrer-Policy`) | `proxy/Caddyfile:1-9`, `web/nginx.conf:1-11` (vs `ARQUITECTURA.md` §9) | clickjacking, MIME sniffing, sin CSP; el token de `/invite/{token}` puede viajar en `Referer` a terceros | `curl -I http://localhost:8080/` sin `X-Content-Type-Options`, `Referrer-Policy`, `Content-Security-Policy`, `X-Frame-Options` | bloque `header` en Caddy (`X-Content-Type-Options nosniff`, `Referrer-Policy no-referrer`, `X-Frame-Options DENY`, CSP `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`; HSTS sólo con TLS) y equivalentes en nginx | S |
| M3 | **Media** | Sin rate limiting/lockout en `POST /api/auth/login` y `POST /api/invitations/{token}/accept` | `api/Program.cs:44-100`, `api/Invitations/InvitationEndpoints.cs:408-712` | fuerza bruta de contraseñas (Argon2id encarece pero no limita intentos); creación masiva con token válido | N `POST /api/auth/login` seguidos → todos 401 sin 429 | `AddRateLimiter`: login 10/min por (IP+email) y accept 10/min por IP; rechazo 429 `application/problem+json` `code: RATE_LIMITED`; IP real vía forwarded headers del proxy; configurable por entorno | S |
| B1 | Baja | `description` de tarjeta y `blockedReason` sin límite de tamaño | `api/Cards/CardEndpoints.cs:269-272,449-452,918-935`, `db/migrations/0001_schema.sql:157,162` | autenticado puede almacenar MB por petición (hasta ~30 MB de Kestrel) y degradar tablero/auditoría/BD | `PATCH /api/cards/{id}` con `description` de 1 MB → 200 | API: `description` ≤ 4000, `blockedReason` ≤ 500 (422 `VALIDATION_ERROR`); migración `0003` con `CHECK` de longitud | S |
| B2 | Baja | `AuditPayloadGuard` es lista negra | `api/Audit/AuditWriter.cs:47-116` | un campo sensible futuro con otro nombre podría auditarse | revisión de código | lista blanca por entidad (o ampliar patrones + test) | M |
| B3 | Baja | `/api/audit`: `entityId` sin tope y `page` grande | `api/Audit/AuditEndpoints.cs:85-87,118-126,169-172,195` | consultas costosas hechas por admin (DoS interno, riesgo bajo) | `/api/audit?page=1000000` | `entityId` ≤ 100 chars y `page` ≤ 10000 (422) | S |
| I1 | Info | Secretos de desarrollo en `docker-compose.yml` (`COOKIE_SECURE=false`, password de BD dev) | `docker-compose.yml:8-10,31-34` | sólo entorno local | — | documentar en README (P-20); no usar en producción | — |

**Gaps declarados (aceptados en docs, no nuevos):** sin correo saliente y enlace de invitación visible una sola vez al lead y para el tenedor (D-13, AD-16/AD-19); `POST /admin/users` acepta `isAdmin` sólo desde admin y `PATCH` sólo `isActive` (AD-04); login/sesiones no se auditan (AD-01); recuperación de contraseña sólo por reset del admin; la página pública de invitación muestra email/equipo/estado; `PUBLIC_BASE_URL` default localhost.

## 3. Veredicto

**No bloquea v1 en el entorno local actual. Antes de exponer fuera de localhost deben corregirse M1, M2 y M3** (los tres son requisitos/quick-wins de esfuerzo S) y decidirse B1/B3; B2 queda como mejora futura. No hay hallazgos **Alta**. Los fixes M1/M2/M3/B1/B3 están asignados a dev en la rama `task/P-18` (ver `docs/PLAN.md`).

## 4. Cierre (2026-12-16)

Fixes en `task/P-18`: commit **`4f75a68`** (M1/M2/M3/B1/B3: middleware de `Origin`, rate limiting, cabeceras, límites + migración `0003`, límites de auditoría) + commit **`25d06e8`** (portabilidad de fechas en smokes). `dotnet test` **187/187**; **12/12 smokes exit 0**; `tests/authz`, `tests/sprints`, `tests/e2e` PASS. Verificación en vivo: cabeceras `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, CSP presentes y SPA/assets 200; `Origin: https://evil.example` → 403 `FORBIDDEN_ORIGIN` (correcto/ausente → OK); 31.er login con el mismo email → 429 `RATE_LIMITED` (otro email en la misma IP no bloqueado); `description` 4001 → 422; `blockedReason` 501 → 422; `entityId` 101 → 422; `page=10001` → 422. Sin regresiones.

| Hallazgo | Estado tras cierre |
|---|---|
| M1 `Origin` en mutaciones | **Corregido y verificado en vivo** |
| M2 cabeceras de seguridad | **Corregido y verificado en vivo** |
| M3 rate limit login/accept | **Corregido y verificado en vivo** (`AUTH_RATE_LIMIT_PER_MINUTE` default 30) |
| B1 límites `description`/`blockedReason` | **Corregido y verificado** (API 422 + CHECK migración `0003`) |
| B3 límites `/api/audit` | **Corregido y verificado** |
| B2 lista blanca de auditoría | **Corregido** en `2a66478` (lista blanca por entidad; claves desconocidas/sensibles se descartan; 199/199 tests .NET; `smoke-audit` verde) |
| I1 secretos de dev | Documentado en README (P-20) |

**P-18 cerrado.** No queda hallazgo Alto/Medio abierto.
