# P-17 — Suite independiente de pruebas (tests/)

Suites negras contra el stack arriba en `http://localhost:8080` (proxy Caddy → API .NET → PostgreSQL).
No modifican producción ni tocan datos demo (`Equipo Demo`, `lead@demo.local`, `member@demo.local`, admin semilla):
cada corrida crea datos propios con sufijo único (`p17…` / `authz-…` / `sprints-…` / `e2e-…`) vía API.
Como la API no tiene DELETE de equipos/sprints/tarjetas, las corridas dejan equipos y usuarios desechables en la BD de desarrollo.

## Requisitos

- **Node.js ≥ 22** (probado con v22.23.3). Sin dependencias npm: usa `fetch` y `WebSocket` nativos.
- Stack de desarrollo levantado con el override (agrega admin semilla, `Equipo Demo` y `AUTOCLOSE_INTERVAL_SECONDS`; no usar en una instalación comunitaria):
  `docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build`.
- Stack levantado y sano: `curl http://localhost:8080/api/health` → `{"status":"ok"}`.
- Para el E2E: **Google Chrome** instalado (por defecto `C:\Program Files\Google\Chrome\Application\chrome.exe`;
  se puede sobreescribir con `CHROME_PATH`). Se lanza headless y se cierra al terminar.
- Variables opcionales: `BASE_URL` (default `http://localhost:8080`), `ADMIN_EMAIL` (`admin@example.com`),
  `ADMIN_PASSWORD` (`admin-dev-password`), `AUTOCLOSE_INTERVAL_SECONDS` (solo informativo, default 30).

## Cómo correr cada suite (desde la raíz del repo)

PowerShell:

```powershell
node tests/authz/run-authz.mjs
node tests/sprints/run-sprints.mjs
node tests/e2e/run-e2e.mjs
```

Git Bash (idéntico; útiles redirecciones a `tests/reports/`):

```bash
node tests/authz/run-authz.mjs    | tee tests/reports/authz.txt
node tests/sprints/run-sprints.mjs | tee tests/reports/sprints.txt
node tests/e2e/run-e2e.mjs        | tee tests/reports/e2e.txt
```

Cada script imprime PASS/FAIL por verificación, un resumen y termina con **exit code ≠ 0** si algo falla
(las salidas de la última corrida quedan en `tests/reports/*.txt`).

## 1. Matriz de autorización — `tests/authz/run-authz.mjs`

- Oráculo: `docs/ACLARACIONES.md` §2 (15 acciones × 3 roles = 45 celdas, **21 permitidas / 24 denegadas**)
  y `docs/ARQUITECTURA.md` §5. Cada celda hace intentos HTTP reales y valida estado + `code` de negocio.
- Setup propio: equipos A, B y C desechables (zona `America/Mexico_City`, sprint activo en A y B), usuarios nuevos
  `leadA`, `memberA`, `extraMemberA`, `leadB`, `memberB`, `leadC`, `memberC`, `dLead`, `dSucc` y un **usuario mixto**
  (`member` en A, `lead` sucesor en B), más admin semilla. Invitaciones aceptadas con cuentas nuevas.
- Salida: una línea por celda `A# · <rol> · permitida|denegada · PASS|FAIL` + bloque `EXTRA` y resumen.
- Cubre además:
  - **Chequeo por equipo** dentro de las celdas: member en acción de lead → `403 FORBIDDEN`; lead de otro equipo sobre
    el equipo A → `404 NOT_FOUND`; member sobre tarjeta ajena → `404`.
  - **Acción 14 (emulación)**: admin emula member (board con rol member y sólo sus tarjetas, board de equipo ajeno
    `404`), toda escritura (POST/PATCH/move/segunda emulación/PATCH user) → `403 EMULATION_READ_ONLY`, cierre con
    `DELETE /admin/emulations/{id}` → `204` y `/me` sin emulación; luego emula lead (board completo + `GET sprints`);
    objetivo admin → `422 TARGET_NOT_ELIGIBLE`.
  - **Acción 15**: member `201`, lead `403 FORBIDDEN`, admin `404 NOT_FOUND`.
  - **Extras**: rol por equipo del usuario mixto (member en A / lead en B), `GET /teams/{t}/members` (member `403`,
    lead `200`), cross-team agregado, admin `GET /cards/{id}` sin emular → `404`.
- Duración aproximada: ~5–10 s (depende del costo Argon2id de logins).

## 2. Reglas de sprint — `tests/sprints/run-sprints.mjs`

- Reloj real contra el job de autocierre (`AUTOCLOSE_INTERVAL_SECONDS=30`), poll cada 1,5 s con tope de 75 s por tick.
- Escenarios (27 checks):
  1. Equipo nuevo + lead. Sprint 1 activo (`startOn=hoy-10`, `endOn=hoy+10`) con `endsAt` = 00:00 del día siguiente
     local con offset `-06:00`; sprint 2 programado (`hoy+11 … hoy+20`).
  2. Tarjetas en el activo: una `completed` y una `blocked` con motivo y `previousColumn='todo'`.
  3. `PATCH` sprint 1 con `endOn=ayer` → espera tick: sprint 1 `closed` (`closedBy=null`, `closedAt` no nulo),
     sprint 2 `active` con `startOn = hoy local` y `endOn` intacto; la `blocked` pasa al nuevo conservando columna,
     motivo y origen; la `completed` queda en el sprint cerrado; `movedCards = 1` verificado por board, detalle del
     cerrado y auditoría (`actorKind=system`, 1 fila de card `s1→s2`, 0 para la completed).
  4. `POST close` del sprint 2 sin programado → temporal 3 `origin=system`, `endOn/endsAt null`, `startOn=hoy local`,
     `closedBy=lead`, `movedCards=1`; la blocked se arrastra al temporal.
  5. `PATCH` temporal 3 con `endOn=ayer` (ajusta `startOn=endOn`) → siguiente tick lo cierra y crea temporal 4
     (`origin=system`, sin fechas, `startOn=hoy local`) con la blocked aún bloqueada; `movedCards = 1` por auditoría.
  6. Extra: sprint cerrado rechaza `PATCH` y segundo `close` con `409 SPRINT_CLOSED`.
- **Borde exacto 23:59:59.999 local con reloj simulado**: lo cubren los 132 tests .NET de `api.Tests`
  (`TimeProvider` inyectable); esta suite usa reloj real y verifica el instante `endsAt` y el tick del job.
- Duración: ~30–75 s típico (2 ticks; medido 40,7 s con ticks de 9,1 s y 30,2 s). Máximo teórico ~150 s.

## 3. E2E UI — `tests/e2e/run-e2e.mjs`

- Chrome real headless controlado por **CDP** con el `WebSocket` nativo de Node 22+ (sin Playwright/puppeteer).
- Setup por API: equipo + lead + member + sprint activo + una tarjeta creada por el member.
- Flujo en navegador (10 checks): login lead → tablero (rol lead ve todas) → «Nueva tarjeta» → mover a In Progress
  → «Bloquear tarjeta» con motivo obligatorio → tarjeta en Blocked con motivo visible → detalle ofrece
  «Desbloquear → In Progress» → desbloquear vuelve a In Progress y sale de Blocked → logout desde menú →
  login member → etiqueta «Sólo sus tarjetas», ve su tarjeta y **no** ve la del lead.
- Duración aproximada: ~6 s.
- Limitaciones: cubre el camino feliz principal en viewport 1280×800; no cubre admin/emulación, sprints,
  categorías, invitaciones, responsive ni accesibilidad (eso lo cubre QA en P-19). El logout se hace por el menú
  de usuario; si el puerto de depuración remota de Chrome estuviera bloqueado por política local, configurar
  `CHROME_PATH` a otro Chrome/Chromium.

## Archivos

```
tests/
  README.md
  lib/api.mjs             cliente fetch con cookie de sesión + helpers de fecha/asserción
  authz/run-authz.mjs     matriz 45 celdas + extras
  sprints/run-sprints.mjs reglas de sprint con job real
  e2e/run-e2e.mjs         E2E UI Chrome headless (CDP)
  reports/authz.txt       salida última corrida
  reports/sprints.txt     salida última corrida
  reports/e2e.txt         salida última corrida
```
