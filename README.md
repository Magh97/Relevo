# Relevo — Tablero de equipo · README de operación (v1.1)

<p><img src="docs/brand/isotipo.svg" width="44" height="44" alt="Isotipo de Relevo: dos cuadrados desplazados"> <strong>El trabajo cambia de manos; el registro queda.</strong></p>

**Relevo** es un tablero de tareas por estado con **4 columnas fijas** (To-do / In Progress / Blocked / Completed), multi-equipo y con roles **member / lead / admin**. Cada equipo tiene su propio tablero, sprint activo, zona horaria y categorías; un usuario puede pertenecer a varios equipos con rol distinto en cada uno. Esta es la **v1** (sin tiempo real, sin correo saliente y sin métricas). La release **`v1.1.1`** agrega la **instalación inicial guiada por web** (`/setup`): en el primer arranque se crean la cuenta de administrador y la dirección de la instancia sin editar archivos ni ejecutar SQL. **Marca:** «Relevo» (descriptor «Tablero de equipo»); los identificadores técnicos internos (`tablero` como base/servicio, cookie `tablero_session`, proyecto `Tablero.Api`) conservan su nombre para no romper datos ni configuración.

**Comunidad:** presentación y descarga en la landing **<https://magh97.github.io/Relevo/>** · código fuente en **<https://github.com/Magh97/Relevo>** · licencia **MIT** ([`LICENSE`](LICENSE)). El sitio estático de `web/public/sitio/` se sirve en `/sitio/` en cada instalación y se publica **sólo** como página estática en GitHub Pages con [`.github/workflows/pages.yml`](.github/workflows/pages.yml); la app, la API y la base de datos no se publican: cada equipo instala su propia instancia.

---

## Instalación para la comunidad

Relevo se distribuye como **código fuente** de la etiqueta `v1.1.1` ([archivo `.zip`](https://github.com/Magh97/Relevo/archive/refs/tags/v1.1.1.zip)): no hay binario ni imagen publicada en un registry; la imagen se construye en su propio servidor. Los tres destinos usan el **mismo `docker-compose.yml`** (servicios `db`, `api`, `web` y `proxy`; único puerto publicado `8080` en `proxy`), que es el **compose comunitario**: no incluye credenciales de administrador ni datos demo.

**Requisitos:** Docker Desktop / Docker Compose en el host. No hace falta .NET ni Node locales para levantar la aplicación (sólo si se corren las pruebas o el build de `web/`, ver §1). No hay que editar `ADMIN_EMAIL`/`ADMIN_PASSWORD` ni ejecutar SQL: la base se inicializa con las migraciones `0001`–`0004` y la primera visita guía la configuración.

### Destinos

| Destino | Cómo se ejecuta | Notas |
| :--- | :--- | :--- |
| **On-premise / LAN** | `docker compose up -d --build` desde la raíz del proyecto | Un solo puerto publicado (`8080`); funciona sin servicios externos; los datos quedan en el volumen `pgdata`. |
| **VPS** | La misma pila detrás de un proxy TLS del host | Configurá `COOKIE_SECURE=true` (el compose base usa `false` para HTTP local y permite override por entorno). `PUBLIC_BASE_URL` es opcional porque la dirección pública se guarda en el wizard (sigue como fallback y `ALLOWED_ORIGIN` si aplica). La exposición a Internet (TLS, cortafuegos y respaldos del host) es responsabilidad del operador y queda fuera del compose. |
| **Docker local (prueba)** | Igual que on-premise en una máquina personal | Para probar la aplicación antes de instalarla en el servidor del equipo. |

### Puesta en marcha guiada (instalación comunitaria)

1. **Levantá el stack:** descargá el `.zip` o cloná el repositorio y ejecutá `docker compose up -d --build` en la raíz (compose base, sin editar archivos ni SQL). Esperá a que los 4 servicios queden arriba (`docker compose ps`, `db` healthy).
2. **Abrí la URL:** entrá a `http://localhost:8080` en local/LAN o a la URL del servidor (con el proxy TLS del host en VPS). En el primer inicio la aplicación redirige a **`/setup`**.
3. **Obtené la Clave de instalación:** ejecutá `docker compose logs api` y buscá la línea **«Clave de instalación»** (`Relevo sin configurar. Clave de instalación: …`). Es un token aleatorio que se muestra una sola vez al arrancar; si reiniciás el servicio `api` antes de completar el setup se genera una nueva y la anterior deja de valer. Para despliegues automatizados se puede fijar por entorno con `SETUP_TOKEN` (si está definida, se usa esa y no se imprime).
4. **Completá el asistente:** la configuración inicial guiada pide la cuenta de administrador (email y contraseña de al menos 12 caracteres; el admin no pertenece a equipos) y la **dirección de la instancia**, precargada con el origen actual y editable. La base de datos ya está conectada por el compose: no se piden credenciales de PostgreSQL. Al confirmar, la instalación queda cerrada y se muestra «Instalación completada» con el enlace **«Ir a iniciar sesión»** (`/setup` pasa a indicar que la instalación ya está completa).
5. **Iniciar sesión y operar:** entrá en `/login` con la cuenta de administrador recién creada; desde la consola admin creá el equipo, designá al Lead principal y, si corresponde, al Lead en preparación (sucesor). Luego el lead comparte las invitaciones (§4).

Notas de operación:

- **Dirección de la instancia:** debe ser la URL con la que se accede al sistema (p. ej. `http://192.168.1.20:8080` en LAN o `https://relevo.equipo.example` en VPS, sin `/` final). Se guarda en `instance_settings.base_url` y se usa para armar los enlaces de invitación (`inviteUrl`) y para validar el `Origin` de las mutaciones; si no está presente, rigen `ALLOWED_ORIGIN` y `PUBLIC_BASE_URL` como fallback.
- **TLS y cookie en VPS:** **Obligatorio `COOKIE_SECURE=true` cuando se sirve por HTTPS/TLS** (el default `false` del compose base es sólo para HTTP local/LAN). `COOKIE_SECURE` no lo gestiona el wizard; en el compose base vale `false` por defecto y se activa con `COOKIE_SECURE=true` en el entorno (por ejemplo `COOKIE_SECURE=true docker compose up -d --build`) cuando se sirve detrás de TLS. `PUBLIC_BASE_URL` ya no es obligatorio para completar el wizard, pero sigue disponible como fallback para instalaciones legadas o si no se guardó `base_url`.
- **Sin datos demo:** el compose base no monta `dev_seed.sql` ni define `ADMIN_EMAIL`/`ADMIN_PASSWORD`; una instalación nueva arranca vacía y no crea usuarios con contraseñas conocidas. Los datos demo y el admin semilla viven sólo en `docker-compose.dev.yml` para desarrollo/pruebas (ver §2 y §3), que **no** debe usarse en una instalación comunitaria real.
- **Respaldá el volumen `pgdata`:** contiene PostgreSQL y el estado de la instalación (`instance_settings`). En una instalación con datos no ejecutes `docker compose down -v` (borra el volumen). Ver §2 y §8.
- **Secretos del compose:** `POSTGRES_PASSWORD` (`tablero_dev_password`) y los valores de ejemplo del compose son **sólo de desarrollo**; en un servidor real conviene cambiarlos por credenciales propias antes de exponer la instancia (el wizard no administra credenciales de la base).
- **Clave perdida o instalación ya completada:** el estado (`setup_completed_at`, `base_url`) queda en `instance_settings` dentro de `pgdata`. Con la instalación pendiente, si se pierde la clave, reiniciá la API y leé la nueva en `docker compose logs api` (o fijá `SETUP_TOKEN`). Completada la instalación, `/setup` y `POST /api/setup/complete` quedan cerrados (no se reabren por API, aunque se reinicie el servicio o se pierda la clave). La recuperación de acceso admin es por la consola de administración (`Cuentas` → «Resetear contraseña», `POST /api/admin/users/{id}/password-reset`) con otra cuenta admin, o mediante intervención del operador en la base de datos/volumen si no hay acceso admin; no hay recuperación por correo.

Las variables principales y los detalles de TLS/`Origin` están en §5 y §10.

---

## 1. Requisitos

- **Docker Desktop / Docker Compose** para levantar la aplicación completa (no hace falta .NET ni Node locales: `db`, `api`, `web` y `proxy` corren en contenedores).
- **Git Bash** en Windows para ejecutar los smokes (`C:\Program Files\Git\bin\bash.exe`).
- **Node.js 22+** (probado con `v22.23.3`) sólo si se corren las suites de `tests/`; **Node/npm** en el host (o en un contenedor Node) sólo si se corren las pruebas/build de `web/`.
- Para `tests/e2e/run-e2e.mjs`: **Google Chrome** instalado (por defecto `C:\Program Files\Google\Chrome\Application\chrome.exe`, sobreescribible con `CHROME_PATH`).
- `curl` para los ejemplos de este README (ya viene con Windows y Git Bash).

---

## 2. Arranque rápido (desarrollo y pruebas)

> Esta sección describe el **entorno de desarrollo y pruebas** con `docker-compose.dev.yml`. Para una instalación comunitaria real usá sólo el compose base y seguí la puesta en marcha guiada de arriba; el override de desarrollo **no** debe usarse en producción.

El override `docker-compose.dev.yml` agrega al compose base el admin semilla (`ADMIN_EMAIL`/`ADMIN_PASSWORD` demo), el montaje de `db/seed/dev_seed.sql` (`Equipo Demo`) y `AUTOCLOSE_INTERVAL_SECONDS: "30"`. Las suites, smokes y E2E esperan esos datos y ese admin.

Desde la raíz del repo:

```bash
# Levantar y construir todo (db, api, web, proxy) con el override de desarrollo
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build

# Ver estado: deben quedar los 4 servicios arriba (db healthy)
docker compose -f docker-compose.yml -f docker-compose.dev.yml ps

# Comprobar salud
curl -s http://localhost:8080/api/health
# -> {"status":"ok"}
```

Abrir **http://localhost:8080** en el navegador e iniciar sesión con el admin semilla de desarrollo (§3).

- Servicios: `db` (PostgreSQL 18.7), `api` (.NET 10), `web` (nginx con la SPA React) y `proxy` (Caddy).
- **Sólo `proxy` publica el puerto `8080:80`**; `db`, `api` y `web` quedan en la red interna de Docker (ADR-01).
- El proxy sirve la SPA y reenvía `/api/*` a la API: todo vive en un **único origen** (`http://localhost:8080`).
- En el stack de desarrollo el admin semilla marca la instalación como completada, por lo que no se muestra `/setup` ni se imprime Clave de instalación.

Parar y resetear:

```bash
# Parar sin borrar datos
docker compose -f docker-compose.yml -f docker-compose.dev.yml down

# Reset total: borra contenedores, redes y el volumen de datos de desarrollo (pgdata)
docker compose -f docker-compose.yml -f docker-compose.dev.yml down -v
```

> `docker compose -f docker-compose.yml -f docker-compose.dev.yml down -v` **borra todos los datos de desarrollo**. En el siguiente `... up -d --build` con el mismo override se recrean desde cero el admin semilla (por variables de entorno) y el seed de `Equipo Demo` (usuarios demo con contraseña placeholder, ver §3).

### Stack de prueba aislado en el puerto 9091 (`docker-compose.test.yml`)

`docker-compose.test.yml` es una copia explícita del **compose base comunitario** para una instancia de prueba/QA **aislada** (proyecto `relevo-test`, redes y volumen propios, único puerto publicado `9091:80` en `proxy`): no incluye `ADMIN_EMAIL`/`ADMIN_PASSWORD` ni `dev_seed.sql`, y **no toca** el stack principal de `:8080` (`tablero`) ni el override de desarrollo.

```bash
# Levantar la instancia de prueba aislada y construir imágenes
docker compose -f docker-compose.test.yml up -d --build

# Ver estado: 4 servicios arriba (db healthy), sólo proxy publica 9091
docker compose -f docker-compose.test.yml ps

# Clave de instalación (se imprime una sola vez al arrancar la API pendiente)
docker compose -f docker-compose.test.yml logs api

# Abrir http://localhost:9091 -> redirige a /setup (primer acceso, sin datos demo)

# Parar conservando datos de la instancia de prueba
docker compose -f docker-compose.test.yml down

# Reset total de la instancia de prueba: borra contenedores, redes y el volumen relevo-test_pgdata
docker compose -f docker-compose.test.yml down -v
```

- Sólo para prueba/QA local: **no usar en producción** ni como reemplazo de `docker-compose.yml` (instalación comunitaria en `8080`).
- Puede convivir con el stack principal: `tablero` sigue en `http://localhost:8080` y el de prueba en `http://localhost:9091`, cada uno con su proyecto, redes y volumen.

---

## 3. Primer acceso y usuarios demo (sólo desarrollo)

En una instalación comunitaria el primer acceso es la **configuración inicial guiada** (`/setup`); no hay admin semilla ni usuarios demo (ver «Instalación para la comunidad»). Lo siguiente aplica al **stack de desarrollo/pruebas** levantado con `docker-compose.dev.yml` y al modo legado/automatizado que define `ADMIN_EMAIL`/`ADMIN_PASSWORD` en el entorno.

Cuando `ADMIN_EMAIL` y `ADMIN_PASSWORD` están definidos, la API crea un **admin semilla** sólo si el email no existe (idempotente; no lo modifica si ya existe), marca `instance_settings.setup_completed_at` como completado y no imprime Clave de instalación. Si ambas variables faltan (compose comunitario), la API no falla: queda pendiente de `/setup`.

| Entorno | Email | Contraseña |
| :--- | :--- | :--- |
| Desarrollo (`docker-compose.dev.yml`) | `admin@example.com` | `admin-dev-password` |

- La contraseña debe tener **al menos 12 caracteres**.
- **No reutilices estas credenciales en una instalación comunitaria real** (ver §5 y §10).
- Ingresá en http://localhost:8080/login y desde la consola admin creá equipos, asigná leads y gestioná cuentas y categorías globales.

### Usuarios del seed de desarrollo (`Equipo Demo`)

El seed `db/seed/dev_seed.sql`, montado sólo por `docker-compose.dev.yml` (no por el compose base), crea el equipo **Equipo Demo** (zona `America/Mexico_City`) con tres usuarios:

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
2. La API devuelve `inviteUrl = {base_url de la instancia}/invite/{token}`. La dirección se fija en `/setup` (instalación comunitaria) o, como fallback, con `PUBLIC_BASE_URL` (por defecto `http://localhost:8080`).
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

Las variables del compose comunitario (`docker-compose.yml`), del override de desarrollo (`docker-compose.dev.yml`) y las que lee la API (`api/Program.cs` y servicios):

| Variable | Default en compose / API | Para qué sirve |
| :--- | :--- | :--- |
| `POSTGRES_DB` | `tablero` | Nombre de la base en PostgreSQL (servicio `db`). |
| `POSTGRES_USER` | `tablero` | Usuario de PostgreSQL. |
| `POSTGRES_PASSWORD` | `tablero_dev_password` | Contraseña de PostgreSQL **(sólo desarrollo; cambiarla en un servidor real)**. |
| `ADMIN_EMAIL` | `admin@example.com` en `docker-compose.dev.yml`; **ausente en el compose base** | Opcional (modo legado/dev). Email del admin semilla que se crea al arrancar la API si no existe. Si se define junto con `ADMIN_PASSWORD`, marca la instalación como completada y no imprime Clave de instalación. No usar en una instalación comunitaria. |
| `ADMIN_PASSWORD` | `admin-dev-password` en `docker-compose.dev.yml`; **ausente en el compose base** | Opcional (modo legado/dev). Contraseña del admin semilla; mínimo 12 caracteres. |
| `ConnectionStrings__Default` | `Host=db;Port=5432;Database=tablero;Username=tablero;Password=tablero_dev_password`; **obligatoria** | Cadena de conexión de la API a PostgreSQL. |
| `COOKIE_SECURE` | `${COOKIE_SECURE:-false}` en el compose base; **default API: `true`** | Atributo `Secure` de la cookie de sesión. En local/LAN por HTTP vale `false`; en VPS tras TLS se activa con `COOKIE_SECURE=true` en el entorno sin editar el compose. |
| `AUTOCLOSE_INTERVAL_SECONDS` | `30` en `docker-compose.dev.yml` y default de la API `30` | Intervalo (segundos) entre ticks del job de autocierre de sprints; mínimo 1 (si es inválido o <1, usa 30/1). |
| `PUBLIC_BASE_URL` | `http://localhost:8080` (default API) | Origen público de fallback para armar `inviteUrl` = `{PUBLIC_BASE_URL}/invite/{token}` y validar `Origin` si no hay `base_url` guardado por `/setup` ni `ALLOWED_ORIGIN`. En instalaciones nuevas la dirección efectiva es `instance_settings.base_url`. |
| `ALLOWED_ORIGIN` | (vacía) | Opcional. Origen permitido para validar la cabecera `Origin` en mutaciones; **tiene prioridad** sobre `PUBLIC_BASE_URL` si está definida (y `base_url` del wizard tiene prioridad sobre ambos cuando existe). |
| `SETUP_TOKEN` | (no definida) | Opcional. Fija la Clave de instalación para despliegues automatizados; si está definida, se usa esa y no se imprime en los logs. Sin definir, la API genera un token aleatorio en cada arranque mientras la instalación esté pendiente. |
| `SETUP_RATE_LIMIT_PER_MINUTE` | `5` | Límite por minuto por IP de `POST /api/setup/complete`; `0` desactiva el límite. |
| `AUTH_RATE_LIMIT_PER_MINUTE` | `30` | Límite por minuto del rate limit de login (por IP + email normalizado) y de aceptación de invitación (por IP). `0` desactiva el límite. |

> **Secretos del compose = sólo desarrollo.** El compose comunitario no crea admin semilla ni datos demo; el modo `ADMIN_EMAIL`/`ADMIN_PASSWORD` y el seed viven en `docker-compose.dev.yml`, que no debe usarse en producción. En un servidor real cambiá las credenciales de PostgreSQL (`tablero_dev_password` es sólo de ejemplo), activá `COOKIE_SECURE=true` detrás de TLS, indicá la dirección pública en `/setup` (y usá `PUBLIC_BASE_URL`/`ALLOWED_ORIGIN` como fallback si aplica).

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
- `db/migrations/0004_instance_settings.sql` — tabla singleton `instance_settings` (estado de la instalación guiada: `setup_completed_at` y `base_url`), agrega `instance_settings` a la lista blanca de auditoría e infiere completada la instalación si ya existe un admin.
- `db/seed/dev_seed.sql` — seed de desarrollo idempotente (Equipo Demo, usuarios demo, sprint 1 activo, categorías), montado **sólo** por `docker-compose.dev.yml`.

En un **volumen nuevo**, `docker compose up` (compose base comunitario) ejecuta automáticamente `0001`, `0002`, `0003` y `0004` vía `docker-entrypoint-initdb.d` (sólo sobre base vacía); la base queda pendiente de `/setup` y **no** monta `dev_seed.sql`. Con el override de desarrollo (`-f docker-compose.yml -f docker-compose.dev.yml`) además se monta `dev_seed.sql` y el admin semilla marca la instalación como completada. Detalle en [`db/README.md`](db/README.md).

En un **volumen existente**, una migración nueva no se aplica sola: hay que ejecutarla a mano. Ejemplo con la `0004`:

```bash
docker compose exec -T db psql -U tablero -d tablero -v ON_ERROR_STOP=1 < db/migrations/0004_instance_settings.sql
```

O resetear todo desde cero (pierde datos): en desarrollo, `docker compose -f docker-compose.yml -f docker-compose.dev.yml down -v` y luego `... up -d --build`; en una instalación comunitaria, `docker compose down -v` seguido de `docker compose up -d --build` deja un volumen nuevo pendiente de `/setup`.

---

## 9. Pruebas y smokes

> Todo lo de esta sección requiere el **stack de desarrollo arriba y sano** en `http://localhost:8080` (`curl -s http://localhost:8080/api/health` → `{"status":"ok"}`), levantado con el override de desarrollo: `docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build` (agrega admin semilla, `Equipo Demo` y `AUTOCLOSE_INTERVAL_SECONDS: "30"`; no usar en una instalación comunitaria). Salvo los tests .NET y web que no dependen del stack. Las suites y smokes crean datos desechables con sufijo único; no modifican el Equipo Demo ni el admin semilla. `scripts/smoke.sh` verifica además `GET /api/setup/status` → `{"initialized":true}` en este stack dev.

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

- **Sesión:** cookie `tablero_session` con `HttpOnly`, `SameSite=Lax`, `Path=/` y `Secure` cuando `COOKIE_SECURE=true` (default de la API; `false` en el compose base local/LAN sobre HTTP, o por override `${COOKIE_SECURE:-false}`; **obligatorio `COOKIE_SECURE=true` en VPS tras TLS**). Duración 12 h; el token sólo viaja en la cookie y en la BD se guarda su SHA-256. Logout, desactivación y reseteo de contraseña revocan sesiones. Contraseñas con **Argon2id** (PHC); mínimo 12 caracteres.
- **Instalación guiada (`/setup`):** el estado vive en `instance_settings` (`setup_completed_at`, `base_url`) dentro de `pgdata`. Mientras está pendiente, `/api/*` salvo `/api/health`, `/api/setup/status` y `/api/setup/complete` responde **409 `SETUP_REQUIRED`**, y la SPA redirige a `/setup`. `GET /api/setup/status` es público (`{initialized}`); `POST /api/setup/complete` exige la Clave de instalación (token aleatorio de ≥128 bits mostrado una vez en `docker compose logs api`, o `SETUP_TOKEN`), email, contraseña ≥12 y `baseUrl` `http`/`https`; crea el admin en transacción con bloqueo y audita sin secretos. Token inválido → **403 `SETUP_TOKEN_INVALID`**; segunda ejecución → **409 `SETUP_ALREADY_COMPLETED`**. Tras completar, `/setup` muestra «La instalación ya está completa» + enlace a `/login` y no se reabre por API. `base_url` reemplaza a `PUBLIC_BASE_URL` como origen efectivo (fallback).
- **CSRF / `Origin`:** en métodos mutantes de `/api/*` (POST/PATCH/PUT/DELETE) se valida la cabecera `Origin`: si está presente y no coincide con el origen configurado (`base_url` guardado por el wizard; si falta, `ALLOWED_ORIGIN` o `PUBLIC_BASE_URL`; default `http://localhost:8080`) responde **403 `FORBIDDEN_ORIGIN`**. Si `Origin` está **ausente** se permite (clientes no navegador como `curl`; los navegadores lo envían). No hay CORS: todo es mismo origen vía proxy.
- **Rate limit:** login limitado por **IP + email normalizado** y aceptación de invitación por **IP**; default **30 por minuto**, configurable con `AUTH_RATE_LIMIT_PER_MINUTE` (`0` desactiva). `POST /api/setup/complete` tiene política propia por **IP**, default **5 por minuto**, configurable con `SETUP_RATE_LIMIT_PER_MINUTE` (`0` desactiva). Al excederlo responde **429 `RATE_LIMITED`** con `Retry-After: 60`. La IP real se toma de `X-Forwarded-For` de Caddy (redes Docker internas/loopback).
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
├── api/                 # API .NET 10 (endpoints, reglas, auth, auditoría, /setup, job de autocierre)
├── api.Tests/           # tests unitarios .NET (xUnit) de la API
├── web/                 # SPA React 19 + Vite (Dockerfile nginx; ruta pública /setup)
│   └── public/sitio/    # landing estática comunitaria (index.html, styles.css, assets/), servida en /sitio/ y en Pages
├── db/
│   ├── migrations/      # 0001_schema.sql, 0002_lead_designation.sql, 0003_card_text_limits.sql, 0004_instance_settings.sql
│   ├── seed/            # dev_seed.sql (Equipo Demo y usuarios demo; sólo override dev)
│   └── README.md        # esquema, índices, seed y notas de migración
├── proxy/               # Caddyfile (proxy inverso, cabeceras de seguridad)
├── scripts/             # 12 smokes en bash: smoke*.sh (Git Bash, en serie)
├── tests/               # suites independientes Node: authz/, sprints/, e2e/ (+ lib/, reports/)
├── docs/
│   ├── ARQUITECTURA.md  # dossier técnico, ADR/AD, topología, convención horaria
│   ├── ACLARACIONES.md  # decisiones D-01..D-39, matriz de autorización
│   ├── PLAN.md          # plan de entrega P-01…P-33 y avance
│   ├── openapi.yaml     # contrato OpenAPI 3.1
│   ├── design/          # maquetas v1, v1.1 y design-system
│   ├── qa/              # aceptaciones P-15, P-16 y P-19
│   └── security/        # informe de revisión P-18
├── index.md             # idea original, decisiones y checklist de aceptación §6
├── LICENSE              # licencia MIT (Copyright (c) 2026 Magh97)
├── docker-compose.yml   # compose base comunitario: 4 servicios db/api/web/proxy (sólo proxy publica 8080:80), sin admin semilla ni seed demo
├── docker-compose.dev.yml # override sólo dev/pruebas: admin semilla, dev_seed.sql y AUTOCLOSE_INTERVAL_SECONDS
├── docker-compose.test.yml # copia explícita del compose base para una instancia de prueba/QA aislada en el puerto 9091 (proyecto relevo-test)
├── global.json          # SDK .NET fijado (10.0.405)
└── README.md            # este documento
```

---

## 12. Documentación de referencia y estado

- [`index.md`](index.md) — idea 1.0, decisiones y **checklist de aceptación §6** (25 puntos).
- [`docs/ARQUITECTURA.md`](docs/ARQUITECTURA.md) — topología (ADR-01), modelo, contrato, ADR/AD (incluye AD-19, AD-20, AD-29) y §6 convención horaria.
- [`docs/ACLARACIONES.md`](docs/ACLARACIONES.md) — decisiones cerradas D-01…D-32, cambios post-cierre (§8/§13) y notas de contrato (incluye D-39 de instalación guiada).
- [`docs/adr/ADR-14-instalacion-guiada-web.md`](docs/adr/ADR-14-instalacion-guiada-web.md) — instalación inicial guiada (`/setup`), `instance_settings`, token de instalación y separación compose comunitario vs desarrollo.
- [`docs/openapi.yaml`](docs/openapi.yaml) — contrato OpenAPI 3.1 de la API.
- [`docs/PLAN.md`](docs/PLAN.md) — plan P-01…P-33, trazabilidad checklist → subtareas y avance.
- [`docs/qa/P-15-aceptacion.md`](docs/qa/P-15-aceptacion.md), [`docs/qa/P-16-aceptacion.md`](docs/qa/P-16-aceptacion.md) — aceptación de la UI del lead y de la consola admin.
- [`docs/qa/P-19-aceptacion.md`](docs/qa/P-19-aceptacion.md) — aceptación v1 sobre entorno limpio: **PASS 25/25** (v1 apta para release).
- [`docs/security/P-18-revision.md`](docs/security/P-18-revision.md) — revisión de seguridad y fixes aplicados.
- [`db/README.md`](db/README.md) y [`tests/README.md`](tests/README.md) — detalle de BD/seed y de las suites.

Estado al cierre de v1: **P-01 a P-19 entregados y verificados; P-19 PASS 25/25; P-20 (este README) en curso/entregado.** Release **v1.1.1**: **P-31** (migración `0004`, endpoints `/api/setup/*`, token y guardia `SETUP_REQUIRED`), **P-32** (pantalla `/setup` y ruteo por estado) y **P-33** (compose base comunitario + `docker-compose.dev.yml`, README y sitio) integrados.

---

## 13. Problemas comunes

| Síntoma | Causa / solución |
| :--- | :--- |
| Primera carga con estilos o comportamiento viejo | El navegador tiene un bundle anterior en caché: hacer **recarga forzada** (`Ctrl+F5`). |
| `lead@demo.local` / `member@demo.local` no inician sesión | Tienen `password_hash` placeholder. Un admin debe **resetearles la contraseña** (§3). |
| `429 RATE_LIMITED` en login o aceptación de invitación | Se superó el límite (30/min por defecto). Esperar 1 minuto o ajustar `AUTH_RATE_LIMIT_PER_MINUTE` (0 lo desactiva) y reiniciar la API. |
| `403 FORBIDDEN_ORIGIN` en mutaciones | La cabecera `Origin` no coincide con el origen configurado. Revisar la dirección de la instancia guardada en `/setup` (`instance_settings.base_url`) o, como fallback, `ALLOWED_ORIGIN`/`PUBLIC_BASE_URL`, y que el navegador use esa URL. |
| No aparece la Clave de instalación en `docker compose logs api` | En el stack dev con `ADMIN_EMAIL`/`ADMIN_PASSWORD` (o una instalación ya completada) no se imprime: la instalación no está pendiente. En una instalación comunitaria usá el compose base, comprobá `curl http://localhost:8080/api/setup/status` → `{"initialized":false}` y reiniciá `api` si hace falta (se genera una clave nueva). |
| `/setup` dice «La instalación ya está completa» o `POST /api/setup/complete` devuelve `409 SETUP_ALREADY_COMPLETED` | El estado en `instance_settings` ya está marcado como completado; no se reabre por API. Iniciá sesión en `/login`; si se perdió el acceso admin, recuperalo por la consola admin (`password-reset`) o por intervención del operador en la BD. |
| Aparecen `admin@example.com` o el `Equipo Demo` al levantar Relevo | Se está usando el override `docker-compose.dev.yml`. Para una instalación comunitaria real usá sólo `docker compose up -d --build` con el compose base (§2 y §3). |
| Los scripts `scripts/*.sh` fallan en Windows | Correrlos con **Git Bash** (`C:\Program Files\Git\bin\bash.exe`), no en PowerShell/cmd. |
| `smoke-sprints` o `smoke-autoclose` fallan en Git Bash | Artefacto conocido de `TZ` en Git Bash/MSYS (devuelve fecha UTC). Usar `node tests/sprints/run-sprints.mjs` como cobertura equivalente; ver §9. |
| Cambios en `db/migrations/` no aparecen en un stack ya levantado | El init de Postgres sólo corre con volumen vacío. Aplicar la migración a mano con `psql` o resetear con `docker compose ... down -v` (§8). |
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
