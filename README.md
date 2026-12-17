# Relevo — Tablero de equipo · README de operación (v1)

<p><img src="docs/brand/isotipo.svg" width="44" height="44" alt="Isotipo de Relevo: dos cuadrados desplazados"> <strong>El trabajo cambia de manos; el registro queda.</strong></p>

**Relevo** es un tablero de tareas por estado con **4 columnas fijas** (To-do / In Progress / Blocked / Completed), multi-equipo y con roles **member / lead / admin**. Cada equipo tiene su propio tablero, sprint activo, zona horaria y categorías; un usuario puede pertenecer a varios equipos con rol distinto en cada uno. Esta es la **v1** (sin tiempo real, sin correo saliente y sin métricas). **Marca:** «Relevo» (descriptor «Tablero de equipo»); los identificadores técnicos internos (`tablero` como base/servicio, cookie `tablero_session`, proyecto `Tablero.Api`) conservan su nombre para no romper datos ni configuración.

**Comunidad:** presentación y descarga en la landing **<https://magh97.github.io/Relevo/>** · código fuente en **<https://github.com/Magh97/Relevo>** · licencia **MIT** ([`LICENSE`](LICENSE)). El sitio estático de `web/public/sitio/` se sirve en `/sitio/` en cada instalación y se publica **sólo** como página estática en GitHub Pages con [`.github/workflows/pages.yml`](.github/workflows/pages.yml); la app, la API y la base de datos no se publican: cada equipo instala su propia instancia.

---

## Instalación para la comunidad

Relevo se distribuye como **código fuente** de la etiqueta `v1.0.0` ([archivo `.zip`](https://github.com/Magh97/Relevo/archive/refs/tags/v1.0.0.zip)): no hay binario ni imagen publicada en un registry; la imagen se construye en su propio servidor. Los tres destinos usan el **mismo `docker-compose.yml`** (servicios `db`, `api`, `web` y `proxy`; único puerto publicado `8080` en `proxy`).

**Requisitos:** Docker Desktop / Docker Compose en el host. No hace falta .NET ni Node locales para levantar la aplicación (sólo si se corren las pruebas o el build de `web/`, ver §1).

### Destinos

| Destino | Cómo se ejecuta | Notas |
| :--- | :--- | :--- |
| **On-premise / LAN** | `docker compose up -d --build` desde la raíz del proyecto | Un solo puerto publicado (`8080`); funciona sin servicios externos; los datos quedan en el volumen `pgdata`. |
| **VPS** | La misma pila detrás de un proxy TLS del host | Configurá `COOKIE_SECURE=true`, `PUBLIC_BASE_URL` con el dominio real y `ALLOWED_ORIGIN` si aplica. La exposición a Internet (TLS, cortafuegos y respaldos del host) es responsabilidad del operador y queda fuera del compose. |
| **Docker local (prueba)** | Igual que on-premise en una máquina personal | Para probar la aplicación antes de instalarla en el servidor del equipo. |

### Puesta en marcha segura

1. **Cambiá las credenciales semilla antes del primer arranque:** definí `ADMIN_EMAIL` y `ADMIN_PASSWORD` propios (mínimo 12 caracteres). Los valores incluidos en `docker-compose.yml` (`admin@example.com` / `admin-dev-password`) y el resto de secretos del compose son **sólo de desarrollo**; no deben reutilizarse en un servidor real ni en un VPS. Ver §3 y §5.
2. **Respaldá el volumen `pgdata`:** contiene los datos de PostgreSQL. En una instalación con datos no ejecutes `docker compose down -v` (borra el volumen). Ver §2.
3. **Alta inicial:** el admin crea el equipo, designa al Lead principal y, de forma opcional, al Lead en preparación (sucesor).
4. **Invitaciones:** el lead comparte la invitación de un solo uso (válida 7 días); la persona invitada crea su cuenta o inicia sesión y se une al equipo. No hay alta pública ni correo saliente. Ver §4.

Las variables principales y los detalles de TLS/`Origin` están en §5 y §10.

---

## 1. Requisitos

- **Docker Desktop / Docker Compose** para levantar la aplicación completa (no hace falta .NET ni Node locales: `db`, `api`, `web` y `proxy` corren en contenedores).
- **Git Bash** en Windows para ejecutar los smokes (`C:\Program Files\Git\bin\bash.exe`).
- **Node.js 22+** (probado con `v22.23.3`) sólo si se corren las suites de `tests/`; **Node/npm** en el host (o en un contenedor Node) sólo si se corren las pruebas/build de `web/`.
- Para `tests/e2e/run-e2e.mjs`: **Google Chrome** instalado (por defecto `C:\Program Files\Google\Chrome\Application\chrome.exe`, sobreescribible con `CHROME_PATH`).
- `curl` para los ejemplos de este README (ya viene con Windows y Git Bash).

---

## 2. Arranque rápido

Desde la raíz del repo:

```bash
# Levantar y construir todo (db, api, web, proxy)
docker compose up -d --build

# Ver estado: deben quedar los 4 servicios arriba (db healthy)
docker compose ps

# Comprobar salud
curl -s http://localhost:8080/api/health
# -> {"status":"ok"}
```

Abrir **http://localhost:8080** en el navegador.

- Servicios: `db` (PostgreSQL 18.7), `api` (.NET 10), `web` (nginx con la SPA React) y `proxy` (Caddy).
- **Sólo `proxy` publica el puerto `8080:80`**; `db`, `api` y `web` quedan en la red interna de Docker (ADR-01).
- El proxy sirve la SPA y reenvía `/api/*` a la API: todo vive en un **único origen** (`http://localhost:8080`).

Parar y resetear:

```bash
# Parar sin borrar datos
docker compose down

# Reset total: borra contenedores, redes y el volumen de datos de desarrollo (pgdata)
docker compose down -v
```

> `docker compose down -v` **borra todos los datos de desarrollo**. En el siguiente `docker compose up -d --build` se recrean desde cero el admin semilla (por variables de entorno) y el seed de `Equipo Demo` (usuarios demo con contraseña placeholder, ver §4).

---

## 3. Primer acceso y usuarios demo

Al arrancar, la API crea un **admin semilla** sólo si el email no existe (idempotente; no lo modifica si ya existe), usando `ADMIN_EMAIL` y `ADMIN_PASSWORD`:

| Entorno | Email | Contraseña |
| :--- | :--- | :--- |
| Desarrollo (compose) | `admin@example.com` | `admin-dev-password` |

- La contraseña debe tener **al menos 12 caracteres**.
- **Cambiá las credenciales semilla en producción** (ver §5 y §11).
- Ingresá en http://localhost:8080/login y desde la consola admin creá equipos, asigná leads y gestioná cuentas y categorías globales.

### Usuarios del seed de desarrollo (`Equipo Demo`)

El seed `db/seed/dev_seed.sql` crea el equipo **Equipo Demo** (zona `America/Mexico_City`) con tres usuarios:

| Email | Rol / membresía | ¿Puede iniciar sesión? |
| :--- | :--- | :--- |
| `admin@demo.local` | admin global, sin membresía | **No** (placeholder) |
| `lead@demo.local` | `lead` principal de Equipo Demo | **No** (placeholder) |
| `member@demo.local` | `member` de Equipo Demo | **No** (placeholder) |

`admin@demo.local`, `lead@demo.local` y `member@demo.local` tienen `password_hash` **placeholder** (`!PLACEHOLDER_ARGON2ID_HASH!SET_VIA_P04_OR_ADMIN`), no un hash Argon2id real: **no pueden iniciar sesión** hasta que un admin les asigne contraseña.

### Cómo habilitar `lead@demo.local` y `member@demo.local`

Opción A — **desde la UI**: iniciá sesión como `admin@example.com` → consola admin → **Cuentas** → **«Resetear contraseña»** sobre `lead@demo.local` y `member@demo.local`, por ejemplo a `Demo-Password-2026`.

Opción B — **por API** (los UUID del seed son fijos):

```bash
# 1) Login admin y guardar cookie de sesión
curl -s -c .cookies -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"admin-dev-password"}' \
  http://localhost:8080/api/auth/login

# 2) Resetear contraseña de lead@demo.local (...0002) -> HTTP 204
curl -s -b .cookies -X POST -H "Content-Type: application/json" \
  -d '{"newPassword":"Demo-Password-2026"}' \
  http://localhost:8080/api/admin/users/00000000-0000-4000-8000-000000000002/password-reset

# 3) Resetear contraseña de member@demo.local (...0003) -> HTTP 204
curl -s -b .cookies -X POST -H "Content-Type: application/json" \
  -d '{"newPassword":"Demo-Password-2026"}' \
  http://localhost:8080/api/admin/users/00000000-0000-4000-8000-000000000003/password-reset
```

> `admin@demo.local` también tiene placeholder; si se resetea su contraseña queda utilizable como admin global (sin membresía). No es necesario para operar el sistema: el admin semilla `admin@example.com` es el que se crea por entorno.

---

## 4. Invitaciones sin correo saliente

No hay SMTP ni envío de correos en v1. La invitación **es la membresía** y el lead comparte el enlace por su propio medio (chat, email, etc.):

1. El **lead** del equipo ingresa a **Miembros** e invita por **email**.
2. La API devuelve `inviteUrl = {PUBLIC_BASE_URL}/invite/{token}` (por defecto `http://localhost:8080/invite/{token}`).
   - El enlace **se muestra una sola vez** en la UI (la base sólo guarda el hash SHA-256 del token).
   - **Vence a los 7 días** y es de **un solo uso**.
   - Si se pierde el enlace, hay que **revocar la invitación y crear otra** (no se puede volver a leer).
   - La página de invitación muestra la fecha de vencimiento en **UTC** (observación conocida; el resto de la UI usa hora nativa).
3. El **invitado** abre el enlace:
   - **Cuenta nueva** (email sin usuario): crea su contraseña (mínimo 12 caracteres) y queda como `member` del equipo, con sesión iniciada.
   - **Cuenta existente**: inicia sesión con el **mismo email** invitado y se une al equipo como `member`.
4. Casos rechazados: token inválido/usado/revocado/vencido, email de sesión distinto al invitado (`EMAIL_MISMATCH`), admin invitado (`ADMIN_CANNOT_JOIN`), ya miembro (`ALREADY_MEMBER`), invitación pendiente duplicada para el mismo equipo+email.

El lead puede **revocar** invitaciones pendientes y **dar de baja** a un `member` de su equipo (la cuenta sigue existiendo; sólo pierde la membresía).

---

## 5. Variables de entorno

Las variables del `docker-compose.yml` (desarrollo) y las que lee la API (`api/Program.cs` y servicios):

| Variable | Default en compose / API | Para qué sirve |
| :--- | :--- | :--- |
| `POSTGRES_DB` | `tablero` | Nombre de la base en PostgreSQL (servicio `db`). |
| `POSTGRES_USER` | `tablero` | Usuario de PostgreSQL. |
| `POSTGRES_PASSWORD` | `tablero_dev_password` | Contraseña de PostgreSQL **(sólo desarrollo)**. |
| `ADMIN_EMAIL` | `admin@example.com` (compose); **obligatoria** | Email del admin semilla que se crea al arrancar la API si no existe. |
| `ADMIN_PASSWORD` | `admin-dev-password` (compose); **obligatoria** | Contraseña del admin semilla; mínimo 12 caracteres. |
| `ConnectionStrings__Default` | `Host=db;Port=5432;Database=tablero;Username=tablero;Password=tablero_dev_password`; **obligatoria** | Cadena de conexión de la API a PostgreSQL. |
| `COOKIE_SECURE` | `false` en compose; **default API: `true`** | Atributo `Secure` de la cookie de sesión. En local va `false` porque se sirve por HTTP; en producción debe ser `true` con TLS. |
| `AUTOCLOSE_INTERVAL_SECONDS` | `30` | Intervalo (segundos) entre ticks del job de autocierre de sprints; mínimo 1 (si es inválido o <1, usa 30/1). |
| `PUBLIC_BASE_URL` | `http://localhost:8080` (default API) | Origen público usado para armar `inviteUrl` = `{PUBLIC_BASE_URL}/invite/{token}`. También es el origen permitido por defecto para validar `Origin` si `ALLOWED_ORIGIN` no está definida. |
| `ALLOWED_ORIGIN` | (vacía) | Opcional. Origen permitido para validar la cabecera `Origin` en mutaciones; **tiene prioridad** sobre `PUBLIC_BASE_URL` si está definida. |
| `AUTH_RATE_LIMIT_PER_MINUTE` | `30` | Límite por minuto del rate limit de login (por IP + email normalizado) y de aceptación de invitación (por IP). `0` desactiva el límite. |

> **Secretos del compose = sólo desarrollo.** En producción usá credenciales propias de PostgreSQL y del admin semilla, `COOKIE_SECURE=true` detrás de TLS, `PUBLIC_BASE_URL` con el dominio real (y `ALLOWED_ORIGIN` si aplica), y no reutilices `admin-dev-password` ni `tablero_dev_password`.

---

## 6. Zona horaria, fechas y autocierre

- Cada equipo tiene una **zona horaria IANA** (p. ej. `America/Mexico_City`). La fija el admin al crear el equipo; el lead puede editarla (queda en el log de auditoría).
- Las fechas de sprint `startOn` / `endOn` son fechas de calendario **`YYYY-MM-DD`** en la zona del equipo.
- El instante de cierre `endsAt` es **00:00 del día siguiente a `endOn` en la zona del equipo** (equivale a todo el día `endOn` inclusive, hasta 23:59:59.999 locales). Fórmula: `((end_on + 1)::timestamp AT TIME ZONE teams.timezone)`. Ejemplo para `America/Mexico_City`: `endOn = 2027-01-15` → `2027-01-16T06:00:00Z`.
- **Job de autocierre**: `SprintAutoCloseJob` corre **dentro de la API** como `BackgroundService`; hace un **primer tick inmediato** al arrancar y luego uno cada `AUTOCLOSE_INTERVAL_SECONDS` (30 s por defecto). Cierra los sprints `active` con `endsAt <= now()` aunque nadie abra la aplicación.
  - Al cerrar: lo `completed` queda en el sprint cerrado como histórico de solo lectura; lo no completado pasa al siguiente sprint **en la misma columna** (Blocked conserva motivo y columna de origen).
  - Si hay un sprint **programado**, se activa en ese momento (su `startOn` se ajusta al día local del cierre; `endOn` se conserva).
  - Si **no hay sprint programado**, el sistema crea un **sprint temporal** (`origin='system'`, **sin fecha de fin**: `endOn/endsAt = null`). El temporal no se autocierra hasta que el lead le fije una fecha de fin; si la fecha fijada ya pasó, el job lo cierra en el siguiente tick. Sólo el lead puede cerrarlo manualmente.
  - Los sprints cerrados son inmutables (no se reabren en v1).
  - El `PATCH` de un sprint temporal activo sin fecha con una fecha `endOn` anterior a su `startOn` ajusta `startOn = endOn` para permitir el caso de fecha pasada.

### Convención horaria (UTC vs hora nativa)

- **Base de datos y lógica de la aplicación: UTC** (`timestamptz`; nada de hora local almacenada).
- **Frontera API ↔ frontend:** los instantes viajan en **ISO-8601 con offset explícito** (p. ej. `2026-12-16T23:59:59.999-06:00`), en la **hora nativa del equipo**; el frontend muestra la hora nativa. La API acepta cualquier offset y normaliza a UTC.
- **`/api/audit`** emite sus marcas de tiempo en **UTC con `Z`** (AD-20; el front las muestra/interpreta).
- **Página de invitación** (`/invite/{token}`) muestra el vencimiento en **UTC** (observación conocida, cosmética).

---

## 7. Reglas de negocio clave (resumen operativo)

- **Member**: sólo crea (asignada a sí), ve, edita, mueve y bloquea **sus propias tarjetas**; no ve tarjetas ni contadores de compañeros; puede solicitar categorías para su equipo.
- **Lead (por equipo)**: ve todo el equipo; crea, edita, mueve, bloquea/desbloquea y **reasigna** cualquier tarjeta del equipo; gestiona **sprints**, **miembros** (invitar/revocar/baja de members), **categorías del equipo** (crear/editar, activar globales) y **solicitudes** de categoría.
- **Lead principal y sucesor (D-33)**: cada equipo tiene **exactamente un Lead principal** obligatorio y, opcionalmente, **un lead en preparación (sucesor)** — máximo 2 leads, un único principal y un único sucesor. El sucesor tiene **los mismos permisos de lead**; la distinción es de designación. **Sólo el admin** designa, promueve y retira leads:
  - Promover al sucesor: el principal sale del equipo y el sucesor pasa a principal en la misma operación.
  - Retirar al principal (o desactivar su cuenta) **exige que exista sucesor**: se promueve al sucesor en la misma operación; sin sucesor devuelve `409 PRIMARY_LEAD_REQUIRED`.
  - Desactivar a un sucesor libera su cupo/membresía.
- **Bloqueo**: pasar una tarjeta a **Blocked** exige **motivo obligatorio** y recuerda la **columna de origen** (`previousColumn`); al desbloquear vuelve a esa columna. En el detalle se muestra como tag «Bloqueada».
- **Categorías**: catálogo **global** (admin; crear/renombrar/desactivar, nunca se borra) + categorías **de equipo** (lead) + **activación opt-in** por equipo de las globales (una global no activada no aparece en ese equipo). Los **members** pueden **solicitar** una categoría (nombre + motivo opcional); el lead aprueba (nace categoría activa del equipo) o rechaza; estados `pending`/`approved`/`rejected`; el member ve las suyas; nombre duplicado se rechaza con `409 CATEGORY_NAME_DUPLICATE`. Máximo una categoría opcional por tarjeta.
- **Admin**: global, **no ve el tablero** ni es miembro de equipos; gestiona equipos (crear con zona IANA, asignar/promover/retirar leads), cuentas (crear, activar/desactivar, resetear contraseña), categorías globales, lee el **log de auditoría** y puede **emular** a un member o lead en **solo lectura** (banda visible «Emulando a … — solo lectura»; toda escritura se rechaza con `403 EMULATION_READ_ONLY`; inicio y fin quedan auditados). Sin emular, el admin recibe 403/404 en el tablero.
- **Auditoría**: toda mutación de datos queda en `audit_log` (append-only, triggers bloquean UPDATE/DELETE/TRUNCATE) con actor, equipo, entidad, `before`/`after` y fecha; **sin secretos** (contraseñas, hashes, tokens, sesiones excluidos). Sólo el admin la lee (`GET /api/audit`).
- **Cuentas**: desactivar una cuenta **no la borra**; se conservan sus datos y su historial, y se revocan sus sesiones. El lead da de baja a un member de su equipo (la cuenta sigue existiendo).

---

## 8. Datos y migraciones

Archivos SQL:

- `db/migrations/0001_schema.sql` — 12 tablas, constraints, índices y trigger append-only de `audit_log`.
- `db/migrations/0002_lead_designation.sql` — designación de lead (`memberships.lead_kind`: `principal` | `sucesor`, backfill determinista, únicos parciales).
- `db/migrations/0003_card_text_limits.sql` — límites de texto de tarjeta (`description` ≤ 4000, `blockedReason` ≤ 500) con CHECKs.
- `db/seed/dev_seed.sql` — seed de desarrollo idempotente (Equipo Demo, usuarios demo, sprint 1 activo, categorías).

En un **volumen nuevo**, `docker compose up` ejecuta automáticamente `0001`, `0002`, `0003` y `dev_seed.sql` vía `docker-entrypoint-initdb.d` (sólo sobre base vacía). Detalle en [`db/README.md`](db/README.md).

En un **volumen existente**, una migración nueva no se aplica sola: hay que ejecutarla a mano. Ejemplo con la `0003`:

```bash
docker compose exec -T db psql -U tablero -d tablero -v ON_ERROR_STOP=1 < db/migrations/0003_card_text_limits.sql
```

O resetear todo desde cero (pierde datos): `docker compose down -v` y luego `docker compose up -d --build`.

---

## 9. Pruebas y smokes

> Todo lo de esta sección requiere el **stack arriba y sano** en `http://localhost:8080` (`curl -s http://localhost:8080/api/health` → `{"status":"ok"}`), salvo los tests .NET y web que no dependen del stack. Las suites y smokes crean datos desechables con sufijo único; no modifican el Equipo Demo ni el admin semilla.

### Suites independientes (`tests/**`) — Node 22+

```bash
node tests/authz/run-authz.mjs     # matriz 45 celdas + extras (~5-10 s)
node tests/sprints/run-sprints.mjs # reglas de sprint con job real (~35-75 s)
node tests/e2e/run-e2e.mjs         # E2E UI con Chrome headless/CDP (~6 s)
```

Cada script imprime PASS/FAIL por verificación y termina con exit code ≠ 0 si algo falla. Variables opcionales: `BASE_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `CHROME_PATH`. Ver [`tests/README.md`](tests/README.md).

### Smokes (`scripts/smoke*.sh`) — Git Bash, en serie

Correr **en serie** (comparten sesión admin/emulación y estado). Desde Git Bash en la raíz del repo:

```bash
for s in smoke smoke-auth smoke-admin smoke-invitations smoke-audit smoke-categories \
         smoke-cards smoke-members smoke-lead-succession smoke-emulation \
         smoke-sprints smoke-autoclose; do
  echo "== $s"
  bash "scripts/$s.sh" || break
done
```

O uno por uno, p. ej.:

```bash
bash scripts/smoke.sh
bash scripts/smoke-auth.sh
bash scripts/smoke-admin.sh
```

- Desde PowerShell, invocar Git Bash explícitamente:
  `& "C:\Program Files\Git\bin\bash.exe" -lc 'cd /d/sources/Projects/kanban-test && bash scripts/smoke.sh'`
  (ajustá la ruta al repo si es distinta).
- `smoke-sprints.sh` y `smoke-autoclose.sh` tardan ~40 s (esperan ticks reales del job).
- **Nota Windows/Git Bash:** en este entorno `smoke-sprints` y `smoke-autoclose` pueden fallar por un artefacto de fecha de Git Bash/MSYS (`TZ=America/Mexico_City date` devuelve fecha UTC), no por un bug de producto. La suite `node tests/sprints/run-sprints.mjs` cubre las mismas reglas con `Intl` y pasa. Ver `docs/qa/P-19-aceptacion.md` §5.

### Tests .NET (`api.Tests`)

El repo fija el SDK `10.0.405` en `global.json` (`rollForward: latestPatch`). Si el SDK local no coincide, usar la imagen oficial:

```powershell
docker run --rm -v "${PWD}:/src" -w /src mcr.microsoft.com/dotnet/sdk:10.0.405 `
  dotnet test api.Tests/Tablero.Api.Tests.csproj
```

(La primera corrida descarga paquetes NuGet si no están en caché.)

### Tests y build web (`web/`)

Requiere Node/npm en el host o en un contenedor Node:

```bash
cd web
npm ci         # si no hay node_modules
npm test       # Vitest (suite unitaria/UI)
npm run build  # build de producción con Vite
```

---

## 10. Seguridad operativa (v1)

- **Sesión:** cookie `tablero_session` con `HttpOnly`, `SameSite=Lax`, `Path=/` y `Secure` cuando `COOKIE_SECURE=true` (default de la API; `false` sólo en el compose local sobre HTTP). Duración 12 h; el token sólo viaja en la cookie y en la BD se guarda su SHA-256. Logout, desactivación y reseteo de contraseña revocan sesiones. Contraseñas con **Argon2id** (PHC); mínimo 12 caracteres.
- **CSRF / `Origin`:** en métodos mutantes de `/api/*` (POST/PATCH/PUT/DELETE) se valida la cabecera `Origin`: si está presente y no coincide con el origen configurado (`ALLOWED_ORIGIN` o, si falta, `PUBLIC_BASE_URL`; default `http://localhost:8080`) responde **403 `FORBIDDEN_ORIGIN`**. Si `Origin` está **ausente** se permite (clientes no navegador como `curl`; los navegadores lo envían). No hay CORS: todo es mismo origen vía proxy.
- **Rate limit:** login limitado por **IP + email normalizado** y aceptación de invitación por **IP**; default **30 por minuto**, configurable con `AUTH_RATE_LIMIT_PER_MINUTE` (`0` desactiva). Al excederlo responde **429 `RATE_LIMITED`** con `Retry-After: 60`. La IP real se toma de `X-Forwarded-For` de Caddy (redes Docker internas/loopback).
- **Cabeceras de seguridad** en el proxy (Caddy, equivalentes en nginx): `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY` y `Content-Security-Policy` restrictiva (`default-src 'self'`, `script-src 'self'`, `frame-ancestors 'none'`, etc.). HSTS sólo debe activarse detrás de TLS (comentado en `proxy/Caddyfile`).
- **Límites de entrada:** `title` ≤ 120, `description` ≤ 4000, `blockedReason` ≤ 500 (API + CHECK en `0003`), `entityId` de auditoría ≤ 100, `page` de auditoría ≤ 10000.
- **Errores:** `application/problem+json` (RFC 9457) con un campo `code` estable (`INVALID_CREDENTIALS`, `FORBIDDEN_ORIGIN`, `RATE_LIMITED`, `PRIMARY_LEAD_REQUIRED`, `SPRINT_CLOSED`, etc.).
- **Secretos:** sin CORS, sin tokens en logs de auditoría, sin secretos en contenedores de producción; los valores del compose son sólo de desarrollo.

Referencia completa: [`docs/security/P-18-revision.md`](docs/security/P-18-revision.md).

---

## 11. Estructura del repo

```text
.
├── .github/workflows/   # pages.yml: publica sólo web/public/sitio en GitHub Pages (sin build)
├── api/                 # API .NET 10 (endpoints, reglas, auth, auditoría, job de autocierre)
├── api.Tests/           # tests unitarios .NET (xUnit) de la API
├── web/                 # SPA React 19 + Vite (Dockerfile nginx)
│   └── public/sitio/    # landing estática comunitaria (index.html, styles.css, assets/), servida en /sitio/ y en Pages
├── db/
│   ├── migrations/      # 0001_schema.sql, 0002_lead_designation.sql, 0003_card_text_limits.sql
│   ├── seed/            # dev_seed.sql (Equipo Demo y usuarios demo)
│   └── README.md        # esquema, índices, seed y notas de migración
├── proxy/               # Caddyfile (proxy inverso, cabeceras de seguridad)
├── scripts/             # 12 smokes en bash: smoke*.sh (Git Bash, en serie)
├── tests/               # suites independientes Node: authz/, sprints/, e2e/ (+ lib/, reports/)
├── docs/
│   ├── ARQUITECTURA.md  # dossier técnico, ADR/AD, topología, convención horaria
│   ├── ACLARACIONES.md  # decisiones D-01..D-34, matriz de autorización
│   ├── PLAN.md          # plan de entrega P-01…P-20 y avance
│   ├── openapi.yaml     # contrato OpenAPI 3.1
│   ├── design/          # maquetas v1, v1.1 y design-system
│   ├── qa/              # aceptaciones P-15, P-16 y P-19
│   └── security/        # informe de revisión P-18
├── index.md             # idea original, decisiones y checklist de aceptación §6
├── LICENSE              # licencia MIT (Copyright (c) 2026 Magh97)
├── docker-compose.yml   # 4 servicios: db, api, web, proxy (sólo proxy publica 8080:80)
├── global.json          # SDK .NET fijado (10.0.405)
└── README.md            # este documento
```

---

## 12. Documentación de referencia y estado

- [`index.md`](index.md) — idea 1.0, decisiones y **checklist de aceptación §6** (25 puntos).
- [`docs/ARQUITECTURA.md`](docs/ARQUITECTURA.md) — topología (ADR-01), modelo, contrato, ADR/AD (incluye AD-19, AD-20, AD-29) y §6 convención horaria.
- [`docs/ACLARACIONES.md`](docs/ACLARACIONES.md) — decisiones cerradas D-01…D-32, cambio post-cierre D-33/D-34 (§8) y notas de contrato.
- [`docs/openapi.yaml`](docs/openapi.yaml) — contrato OpenAPI 3.1 de la API.
- [`docs/PLAN.md`](docs/PLAN.md) — plan P-01…P-20, trazabilidad checklist → subtareas y avance.
- [`docs/qa/P-15-aceptacion.md`](docs/qa/P-15-aceptacion.md), [`docs/qa/P-16-aceptacion.md`](docs/qa/P-16-aceptacion.md) — aceptación de la UI del lead y de la consola admin.
- [`docs/qa/P-19-aceptacion.md`](docs/qa/P-19-aceptacion.md) — aceptación v1 sobre entorno limpio: **PASS 25/25** (v1 apta para release).
- [`docs/security/P-18-revision.md`](docs/security/P-18-revision.md) — revisión de seguridad y fixes aplicados.
- [`db/README.md`](db/README.md) y [`tests/README.md`](tests/README.md) — detalle de BD/seed y de las suites.

Estado al cierre de v1: **P-01 a P-19 entregados y verificados; P-19 PASS 25/25; P-20 (este README) en curso/entregado.**

---

## 13. Problemas comunes

| Síntoma | Causa / solución |
| :--- | :--- |
| Primera carga con estilos o comportamiento viejo | El navegador tiene un bundle anterior en caché: hacer **recarga forzada** (`Ctrl+F5`). |
| `lead@demo.local` / `member@demo.local` no inician sesión | Tienen `password_hash` placeholder. Un admin debe **resetearles la contraseña** (§3). |
| `429 RATE_LIMITED` en login o aceptación de invitación | Se superó el límite (30/min por defecto). Esperar 1 minuto o ajustar `AUTH_RATE_LIMIT_PER_MINUTE` (0 lo desactiva) y reiniciar la API. |
| `403 FORBIDDEN_ORIGIN` en mutaciones | La cabecera `Origin` no coincide con el origen configurado. Revisar `PUBLIC_BASE_URL` / `ALLOWED_ORIGIN` (y que el navegador use esa URL). |
| Los scripts `scripts/*.sh` fallan en Windows | Correrlos con **Git Bash** (`C:\Program Files\Git\bin\bash.exe`), no en PowerShell/cmd. |
| `smoke-sprints` o `smoke-autoclose` fallan en Git Bash | Artefacto conocido de `TZ` en Git Bash/MSYS (devuelve fecha UTC). Usar `node tests/sprints/run-sprints.mjs` como cobertura equivalente; ver §9. |
| Cambios en `db/migrations/` no aparecen en un stack ya levantado | El init de Postgres sólo corre con volumen vacío. Aplicar la migración a mano con `psql` o resetear con `docker compose down -v` (§8). |
| `docker compose ps` no muestra `db` como `healthy` | Esperar unos segundos; si persiste, revisar logs con `docker compose logs db api`. |

---

## 14. Fuera de alcance en v1

- Tiempo real / websockets (la UI refresca por **polling cada 30 s**; última escritura gana).
- Métricas o reportes (sólo se guardan transiciones/histórico para v1.x).
- Correo saliente (invitaciones por enlace copiado; reseteo de contraseña por el admin).
- OAuth, auto-registro abierto, recuperación de contraseña por email, app móvil.
- Prioridades, fechas límite por tarjeta, comentarios, adjuntos, checklists, dependencias, etiquetas múltiples.
- Límites de WIP, backlog separado o quinta columna, reapertura de sprints cerrados, sprint abierto creado a mano sin fecha fin.
- Borrado físico de cuentas (sólo desactivación; se conservan datos y logs).
- Emulación del admin con escritura (siempre solo lectura).
