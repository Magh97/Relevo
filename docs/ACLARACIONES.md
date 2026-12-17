# Registro de decisiones — Tablero de tareas por estado

> Estado: **cerrado** (2026-12-16). Idea 1.0 con las 32 decisiones confirmadas por el operador. Nota de plan confirmada por el master en §7. **Cambio post-cierre en §8: D-33 (Lead principal + sucesor en preparación; reemplaza «varios leads» de D-11) y D-34 (combobox autocompletables en formularios)**, surgidos de la revisión de la maqueta.
> Ordenado por **poder de bloqueo** (tier), no por tema.

## Cómo leer el tier

- **Tier 0** — bloquea el modelo: sin respuesta no se puede cerrar el alcance ni el esquema.
- **Tier 1** — semántica del tablero: bloquea campos y transiciones.
- **Tier 2** — operación y cierre.

## 1. Decisiones confirmadas

### Ronda 1 (D-01 a D-10)

| ID | Decisión |
|---|---|
| D-01 | N equipos, 1 tablero por equipo; un usuario puede pertenecer a N equipos |
| D-02 | Tres roles distintos: `member`, `lead` (por equipo) y `admin` (global) |
| D-03 | Email + contraseña, cookie httpOnly; el lead invita y el invitado crea su cuenta bajo ese equipo |
| D-04 | Member: crea, edita y mueve solo las suyas y solo ve las suyas. Lead: ve y mueve todas las del equipo, asigna tarjetas nuevas, reasigna. Admin: no ve el tablero; gestiona log, categorías, usuarios y permisos de acción |
| D-05 | Blocked es columna; en el detalle de la tarjeta el bloqueo se muestra como tag; motivo obligatorio y columna de origen |
| D-06 | Título (≤120), descripción, responsable opcional, posición, timestamps, motivo de bloqueo; nada más (el punto «categorías» lo reemplaza D-16) |
| D-07 | Sin websockets; polling cada 30 s; última escritura gana |
| D-08 | Al cambiar de sprint, lo completado se oculta y queda como histórico y fuente de métricas |
| D-09 | Docker para entorno de pruebas, PostgreSQL, .NET + React |
| D-10 | Listo = lo descrito aquí; v1.x son mejoras posteriores |

### Ronda 2 (D-11 a D-18)

| ID | Decisión |
|---|---|
| D-11 | Rol por membresía (`lead` en A y `member` en B es válido); varios leads por equipo; `admin` es global y no tiene acceso al kanban — **matizado por D-33**: 1 Lead principal obligatorio + máx. 1 sucesor en preparación por equipo |
| D-12 | El `admin` crea el equipo y le asigna un usuario como lead; ese lead invita |
| D-13 | Invitación = membresía: si el email no tiene usuario, el enlace lo crea; si ya tiene, inicia sesión y se une. Token de un solo uso (expiración propuesta: 7 días) |
| D-14 | Sprints por equipo, siempre uno activo, con fecha de inicio y fin que configura el lead (matizado por D-25: el fin puede no estar definido) |
| D-15 | Al cerrar: Completed queda en el sprint cerrado como histórico de solo lectura para el lead; lo no completado pasa al sprint nuevo en la misma columna; v1 no calcula métricas, solo guarda las transiciones |
| D-16 | Las categorías son el tipo de la tarjeta (diseño, fix, desarrollo, compra, venta, …) |
| D-17 | El log registra toda mutación de datos; solo lo lee el admin; incluye el título de la tarjeta |
| D-18 | El member no ve tarjetas ni contadores de sus compañeros |

### Ronda 3 (D-19 a D-24)

| ID | Decisión |
|---|---|
| D-19 | El sprint se cierra automáticamente al llegar su fecha fin |
| D-20 | Además del automático, el lead puede cerrar el sprint manualmente antes de la fecha fin y programar el siguiente sprint |
| D-21 | El lead da de baja de su equipo (no del sistema); desactivar una cuenta es del admin |
| D-22 | La cuenta admin no es miembro de equipos, pero puede emular a un member o lead para revisar bugs en vivo |
| D-23 | Los valores sensibles no entran al log (contraseñas y sus hashes, tokens, ids de sesión); sí el hecho del cambio |
| D-24 | Categorías: catálogo global más extensión por equipo; los equipos no necesitan las categorías de otros, pero comparten las globales |

### Ronda 4 (D-25 a D-30)

| ID | Decisión |
|---|---|
| D-25 | Si se autocierra el sprint y no hay siguiente programado, el sistema crea un sprint automático sin fecha de fin hasta que el lead la defina («sprint temporal») |
| D-26 | Ciclo `programado → activo → cerrado`; máximo 1 activo y 1 programado; el cierre manual del lead activa el programado en ese momento; autocierre a las 23:59 del último día (fecha fin inclusive) en la **zona horaria del equipo** (`timezone` fijada por el admin al crear el equipo, editable por el lead y registrada en el log); cierre irreversible en v1 |
| D-27 | **Emulación solo lectura**: el admin ve el tablero como el member o lead emulado, sin poder escribir; las escrituras se verifican con el log; se registra inicio y fin de la emulación |
| D-28 | El lead crea las categorías de su equipo y los miembros pueden solicitarlas, esperando la confirmación del lead |
| D-29 | El lead activa qué categorías globales usa su equipo; las no activadas no aparecen en ese equipo; suma las propias |
| D-30 | Desactivación de la cuenta: se conservan los logs de lo hecho y los datos; nunca borrado físico |

### Ronda 5 (D-31 y D-32)

| ID | Decisión |
|---|---|
| D-31 | La regla de fecha fin opcional aplica **solo al sprint temporal** que crea el sistema. Todo sprint que crea o programa el lead nace con fecha de inicio y fin. Al temporal se le fija o cambia la fecha fin cuando el lead la defina (queda en el log; si al fijarla ya pasó, el job cierra en la siguiente evaluación); mientras no la tenga, no hay autocierre y solo el lead puede cerrarlo a mano |
| D-32 | El miembro solicita categoría (nombre y motivo opcional); el lead aprueba (nace categoría del equipo, activa) o rechaza; estados pendiente / aprobada / rechazada; el miembro ve sus propias solicitudes; no bloquea crear tarjetas; no vence; solo miembros del equipo piden y solo un lead del equipo resuelve; un nombre repetido se rechaza en el acto |

## 2. Matriz de autorización v1 (15 acciones × 3 roles = 45 celdas)

| # | Acción | Member | Lead (su equipo) | Admin (global) |
|---|---|---|---|---|
| 1 | Ver tablero | solo sus tarjetas | todas las del equipo | no (solo emulando, #14) |
| 2 | Crear tarjeta | sí (asignada a sí) | sí (elige responsable) | no |
| 3 | Editar contenido | solo propias | todas | no |
| 4 | Mover entre columnas | solo propias | todas | no |
| 5 | Reasignar responsable | no | sí | no |
| 6 | Bloquear / desbloquear | solo propias | todas | no |
| 7 | Gestionar sprints (crear con fechas, cerrar antes, programar siguiente, editar fechas) | no | sí | no |
| 8 | Invitar miembro | no | sí | no |
| 9 | Dar de baja a un miembro de su equipo | no | sí | no |
| 10 | Crear equipo / nombrar o revocar lead | no | no | sí |
| 11 | Gestionar cuentas (crear, desactivar, resetear contraseña) | no | no | sí |
| 12 | Gestionar categorías | no | sí, las de su equipo (crear, editar, activar globales, resolver solicitudes) | sí, las globales |
| 13 | Leer log de auditoría | no | no | sí |
| 14 | Emular a un member o lead (solo lectura) | no | no | sí |
| 15 | Solicitar una categoría para su equipo | sí | — (las crea directo) | no |

Aritmética: 45 celdas = **21 permitidas** (member 6, lead 10, admin 5) + **24 denegadas**. 12 celdas dependen del equipo concreto: el chequeo es `(usuario, equipo, rol)`, no un `if` por rol global.

## 3. Consecuencias en cadena (para planner y architect)

- **Entidades que el modelo debe sostener** (sin diseño): User, Team (con zona horaria), Membership, Invitation, Sprint (estados; `end_date` opcional solo en el temporal; origen sistema/lead), Card, Category (global o de equipo + activación por equipo), CategoryRequest, AuditLog, EmulationSession.
- **Job de autocierre**: evalúa sprints activos con `end_date` no nula y vencida; tiene que correr aunque nadie abra la aplicación.
- **Sprint temporal + programado**: si el activo es temporal (sin fecha fin), el programado espera; se activa cuando el lead cierre el temporal a mano.
- **Fecha fin opcional = solo el temporal**: el modelo necesita distinguir sprints creados por el sistema de los creados por el lead (origen).
- **Cierre irreversible en v1**; el sprint cerrado queda inmutable y es el histórico del lead.
- **Emulación solo lectura**: no genera escrituras ni doble actor en el log; su inicio y fin sí se registran.
- **Solicitudes de categoría**: entidad con estados y bandeja para el lead.
- **Despliegue**: API .NET + SPA React + PostgreSQL + proxy delante para que la cookie httpOnly viva en el mismo origen (3 servicios + 1 proxy en compose).
- **Log append-only** con toda mutación y lista explícita de campos excluidos (contraseñas, hashes, tokens, ids de sesión).

## 4. Alternativas rechazadas (consolidado)

**Equipos y roles (D-01, D-02, D-11, D-12, D-21)**
- Rechazado: 1 equipo; tablero privado por usuario; rol global en `users`; `is_admin` booleano encima de «es lead»; que el admin herede permisos de lead o retire miembros; que un lead nombre leads.
- Consecuencia: membresía con rol; chequeo `(usuario, equipo, rol)`; el retiro del equipo es solo del lead; el admin crea equipos y nombra/revoca leads.

**Cuentas y acceso (D-03, D-13, D-22, D-27, D-30)**
- Rechazado: auto-registro abierto; OAuth o magic link en v1; invitación como creación de cuenta nueva; emulación silenciosa, con escritura o sobre otro admin; borrado físico.
- Consecuencia: token de un solo uso (7 días propuesto); emulación solo lectura con registro de inicio/fin; las cuentas se desactivan, no se borran.

**Tarjetas y tablero (D-04, D-05, D-06, D-07, D-18)**
- Rechazado: todos editan todo; solo el lead mueve; Blocked como marca del card (cambia las 4 columnas); Blocked sin origen; prioridad, fechas límite o etiquetas múltiples; websockets; member viendo el tablero completo.
- Consecuencia: `blocked_reason` + `previous_column`; polling 30 s; member filtrado a lo propio.

**Sprints (D-08, D-14, D-15, D-19, D-20, D-25, D-26, D-31)**
- Rechazado: archivar manual; sprints sin fechas; «Vencido» con cierre manual; autocierre a medianoche UTC; fecha fin con hora; reabrir sprints cerrados; backlog separado o quinta columna; bandeja de pendientes fuera del tablero; que cualquier sprint pueda nacer sin fecha fin.
- Consecuencia: autocierre por job; `end_date` opcional solo para el temporal; cierre irreversible en v1.

**Categorías (D-16, D-24, D-28, D-29, D-32)**
- Rechazado: etiquetas múltiples; catálogo duplicado por equipo; categoría obligatoria; solo el admin crea; todas las globales visibles en todos los equipos; solicitud sin estados o con vencimiento.
- Consecuencia: categoría opcional única por tarjeta; global (admin) + por equipo (lead) + activación por equipo; CategoryRequest con estados.

**Auditoría (D-17, D-23)**
- Rechazado: log solo de tarjetas; log con valores sensibles; log solo con IDs.
- Consecuencia: append-only; lista de campos excluidos; es la única ventana del admin al contenido (más la emulación de solo lectura).

**Stack (D-09)**
- Rechazado: un solo artefacto (lo rechazó el operador); API y SPA sin proxy común (la cookie httpOnly cruzaría orígenes).
- Consecuencia: 3 servicios + 1 proxy en compose; versiones exactas a verificar por el architect.

## 5. Contradicciones registradas (todas resueltas)

| # | Decisión anterior | Decisión nueva | Estado |
|---|---|---|---|
| 1 | D-01 ronda 1 «1 equipo» | D-01 «N equipos, usuario en N equipos» | Resuelta |
| 2 | D-02 ronda 1 «enum admin ⊃ lead ⊃ member» | D-02 «admin global distinto de lead de equipo» | Resuelta |
| 3 | D-03 ronda 1 «el admin crea cuentas» | D-03 «el lead invita, el invitado crea su cuenta» | Resuelta |
| 4 | D-08 ronda 1 «archivar» | D-08 «rotación de sprints» | Resuelta por D-14/D-15 |
| 5 | D-06 «nada más que los 6 campos» | D-16 «categorías = tipo de tarjeta» | Resuelta por D-16/D-24/D-28/D-29/D-32 |
| 6 | D-09 ronda 1 «un solo despliegue» | D-09 «Docker + PostgreSQL + .NET + React» | Resuelta: 2 artefactos + proxy |
| 7 | D-14 ronda 2 «sprints sin fechas» | D-14 «fechas de inicio y fin» | Resuelta por D-25/D-26/D-31 |
| 8 | Recomendación ronda 3 «Vencido con cierre manual» | D-19 «autocierre a fecha fin» | Resuelta por D-25/D-26 |
| 9 | Recomendación ronda 3 «el admin también retira miembros» | D-21 «solo el lead da de baja de su equipo; el admin desactiva cuentas» | Resuelta |
| 10 | D-11/D-18 «el admin nunca ve el tablero» | D-22/D-27 «admin puede emular en solo lectura» | Resuelta: excepción acotada |
| 11 | Recomendación ronda 4 «D-27 con escritura» | D-27 «emulación solo lectura» | Resuelta |
| 12 | Recomendación ronda 4 «D-25 con la misma duración» | D-25 «sprint automático sin fecha de fin» | Resuelta por D-31 |
| 13 | Recomendación ronda 4 «D-28 solo el lead crea» | D-28 «el lead crea + los miembros solicitan» | Resuelta por D-32 |
| 14 | Recomendación ronda 5 «D-31 regla general de `end_date` opcional» | D-31 «solo el sprint temporal» | Resuelta por el operador |
| 15 | D-14/D-26 «todo sprint con fecha fin validada al programar» | D-25/D-31 «`end_date` opcional solo en el temporal» | Resuelta |

## 6. Evidencia pendiente de verificar (no bloquea la idea)

- Versiones concretas de .NET, React y PostgreSQL: las verifica el architect contra documentación oficial (D-09).
- Recuperación de contraseña: depende de si hay correo saliente; sin él, la hace el admin (ligado a D-17).
- Dónde corre el job de autocierre: decisión del architect; el producto (D-26) no depende de eso.

## 7. Nota de plan (2026-12-16) — supuestos A-1 a A-4 confirmados por el master

| # | Supuesto del plan (`docs/PLAN.md` §3) | Respuesta del master |
|---|---|---|
| A-1 | Invitación sin correo saliente: enlace de un solo uso que el lead copia y comparte | Confirmado |
| A-2 | Admin semilla por variables de entorno | Confirmado |
| A-3 | Job de autocierre dentro de la API | Confirmado |
| A-4 | Zona horaria del equipo en IANA | Confirmado **con convención**: aplicación y BD en **UTC**; en la frontera **front↔API** las fechas viajan en **hora nativa con desplazamiento** (PST, CST, EST…); la UI muestra hora nativa. Las 23:59 de la zona del equipo definen el instante de cierre, que el API convierte y evalúa en UTC |

A-4 no cambia D-26: fija su implementación. La frontera única de conversión es el contrato de la API (P-01); P-11 y P-17 lo prueban.

## 8. Cambio post-cierre (2026-12-16) — revisión de maqueta (D-33, D-34)

Al revisar `docs/design/v1`, el operador corrigió dos reglas y confirmó las recomendaciones:

| ID | Decisión | Reemplaza / afecta |
|---|---|---|
| D-33 | **Sucesión de lead en el equipo**: cada equipo tiene **exactamente un Lead principal** (obligatorio) y, opcionalmente, **un lead en preparación (sucesor)** — máximo 2 leads (1 principal + 1 sucesor). El sucesor tiene **los mismos permisos de lead**; la distinción es de designación. Sólo el admin designa, promueve y retira: `POST /admin/teams/{t}/leads {userId, kind:'principal'\|'sucesor'}`; **promover sucesor** → el principal sale del equipo y el sucesor pasa a principal en la misma operación; **retirar al principal** exige sucesor (se promueve en la misma operación), sin sucesor → 409 `PRIMARY_LEAD_REQUIRED`; **desactivar la cuenta** del principal sigue la misma regla; desactivar a un sucesor libera su membresía. Etiquetas UI: «Lead principal» / «Lead en preparación». | Reemplaza «varios leads por equipo» de D-11. Toca BD (`memberships.lead_kind` + migración 0002 + semilla), contrato (`Membership.leadKind`, `LeadAssign.kind`, nuevo `…/promote`), API (P-05), auditoría, smokes y maqueta |
| D-34 | **Todos los controles de selección de formularios** (select/dropdown) pasan a **combobox autocompletado**: se escribe y filtra, teclado + ARIA, estado «sin resultados»; incluye el selector de equipo del header. En la app real: catálogos paginados (p. ej. log de auditoría, usuarios) filtran/consultan contra el servidor; el resto, en cliente. | `docs/design/**`, `design-system.md`, maqueta y P-13..P-16 |

- **Alternativas rechazadas (D-33):** mantener varios leads planos sin jerarquía (rechazada por el operador: es 1 principal y el segundo sólo existe por sucesión); reemplazo directo del principal sin sucesor (deja al equipo sin lead durante la transición); marca de sucesor en `users` (el rol es por equipo: alguien puede ser principal en A y sucesor en B).
- **Consecuencia:** como P-05 ya estaba implementado con el contrato viejo, el cambio se ejecuta como C-01 (dba: migración 0002 + semilla), C-02 (dev: API, auditoría y smokes) y C-03 (ui: maqueta v1.1 con principal/sucesor y comboboxes) en `docs/PLAN.md` §9, **antes** de seguir con P-17..P-20.
- **Adición de contrato para P-14 (2026-12-16):** `GET /teams/{teamId}/members` (sólo el lead del equipo; `TeamMember {userId,email,role,leadKind,isActive}`, orden `lower(email)`) — lectura de apoyo para los combobox de responsable (crear/reasignar) y la gestión de miembros; `member` 403, no-miembro/admin 404. No cambia la matriz de 15 acciones / 45 celdas (`docs/ARQUITECTURA.md` §5 y AD-27).
- **Adición de contrato para P-16 (2026-12-16):** `GET /admin/teams/{teamId}/members` (sólo admin; `TeamMember {userId,email,role,leadKind,isActive}`, orden `lower(email)`) — roster del equipo para la consola admin (mostrar Lead principal / sucesor y candidatos); no cambia la matriz (`docs/ARQUITECTURA.md` §5 y AD-28).

## 9. Marca (2026-12-17) — D-35

| ID | Decisión | Reemplaza / afecta |
|---|---|---|
| D-35 | **Nombre de la app: «Relevo»** (marca sencilla tipográfica; descriptor «Tablero de equipo»). Wordmark tipográfico «Relevo» (IBM Plex Sans) en header/login/invitación; título de pestaña «Relevo — Tablero de equipo»; favicon geométrico mínimo de dos cuadrados desplazados (tinta + petróleo; sin el naranja de acento); sin logotipo dibujado ni mascota. Motivo: el **relevo** del lead (D-33), el traspaso de trabajo entre columnas/sprints y el trabajo en equipo. Sólo capa de presentación: los identificadores técnicos quedan intactos (BD/servicio `tablero`, cookie `tablero_session`, `Tablero.Api`, compose `name: tablero`). | Reemplaza el nombre genérico «Tablero» de la ronda de diseño v1; afecta `web/index.html`, `web/src/**` (wordmark/login/invitación/favicon), `README.md` y docs. Las maquetas `docs/design/v1`, `v1.1` y `v1.2` quedan como historial con «Tablero»; si se quiere vista previa de marca, se hace una versión nueva cuando se pida |

- **Alternativas consideradas y rechazadas:** Hito (muy neutro, no evoca equipo), Cauce (metáfora poco obvia), Bitácora (largo, suena a diario de viaje), Faro (decorativo y muy común), «Tablero» genérico (sin distintivo). «Sonda» descartado por colisión con una empresa IT conocida.
- **Colisiones (búsqueda rápida, 2026-12-17):** existen varios productos/empresas de software llamados Relevo (p. ej. relevo.cc de gestión/automatización, relevo.uno de desarrollo, Relevo Field Survey, Relevo Sports, Relevo de envases reutilizables). El operador eligió el nombre para herramienta **interna**; si se publica como producto o marca registrada, revisar dominio/registro antes.
- **Decisiones de marca del operador (2026-12-17) — Q1 a Q8 de `docs/brand/CONCEPTOS.md`:** todas las recomendaciones aceptadas: **Q1** tagline A «El trabajo cambia de manos; el registro queda.» (sólo README/presentación y pie opcional de login/invitación; nunca en header ni tablero); **Q2** territorio principal «El turno que se hereda» con apoyos «La bitácora del equipo» y «La estación de trabajo»; **Q3** formalizar el isotipo actual de dos cuadrados sin redibujarlo (grilla 32, variantes, lockups, área de resguardo); **Q4** mantener la línea de marca textual actual en login/invitación en v1 (sin isotipo añadido); **Q5** descriptor «Tablero de equipo» y «Relevo» solo en el header; **Q6** «Relevo» como nombre interno; si se publica, búsqueda formal de registro (clases 9 y 42) y de dominio antes de invertir; **Q7** sin piezas impresas por ahora (solo documentado); **Q8** las tres: se crea la maqueta `docs/design/v1.3` con la marca Relevo (login + tablero) para revisión y se actualiza la portada del README (tagline + isotipo).

## 10. Sitio de presentación (2026-12-17) — D-36

| ID | Decisión | Reemplaza / afecta |
|---|---|---|
| D-36 | **Sitio de presentación interno de Relevo en `/sitio/`**, estático (HTML + CSS + isotipo), servido por el `web` nginx existente desde `web/public/sitio/` en el mismo origen y puerto, **sólo LAN**; `noindex,nofollow` (Q6=A), sin JS, sin formularios, sin backend ni recursos externos; contenido trazable a D-01…D-35 (sin cifras, testimonios ni capturas con datos reales inventados), tagline A permitido en la presentación (Q1), `#C2410C` no decorativo, microcopy formal/neutro sin emojis. Sin cambios en `docker-compose.yml`, `proxy/Caddyfile` ni `nginx.conf`; sin nueva superficie pública. Ver `docs/adr/ADR-11-sitio-presentacion.md`. | Nueva capacidad; **no cambia Q6** ni la marca. Afecta `web/public/sitio/**`, `docs/ARQUITECTURA.md` §0/§2, `docs/PLAN.md`, `docs/brand/CONCEPTOS.md` §5, `README.md`, `scripts/smoke.sh` y `tests/e2e/run-e2e.mjs` (aserción `/sitio/` → 200). |

- **Alternativas rechazadas:** sitio público con SSG y despliegue aparte (nueva superficie pública, contradice LAN-only/Q6=A, build fuera de 1,5 GB, DNS/TLS extra); landing como ruta pública de la SPA React (bundle/router y guards); contenedor `site` o `file_server` en Caddy con segundo puerto/subdominio (servicio/configuración nuevos sin necesidad); CMS/landing SaaS externo (Internet, cookies/terceros); generador Go/Hugo (toolchain y cuota Go sin beneficio). Detalle en ADR-11.

## 11. Sitio comunitario y descarga (2026-12-17) — D-37

| ID | Decisión | Reemplaza / afecta |
|---|---|---|
| D-37 | **Relevo se presenta como aplicación para la comunidad, autoinstalable** (on-premise/LAN, VPS o Docker local con el Docker Compose existente). El sitio `/sitio/` pasa de presentación interna a página de producto comunitaria: **CTA principal «Descargar Relevo»** → archivo de la release del repositorio público (URL real que provee el operador; prohibido inventar URLs) y **sección 05 «Descarga e instalación»** (requisitos Docker + Compose, comandos, variables semilla, TLS en VPS con `COOKIE_SECURE=true` y `PUBLIC_BASE_URL`, respaldo de `pgdata`, puesta en marcha del equipo/lead/invitación); se retiran `noindex,nofollow`, el pie «Uso interno · red local» y el CTA «Abrir Relevo» → `localhost`. **Reabre Q6:** antes de publicitar la marca o publicar el repositorio fuera de la LAN corresponde búsqueda formal de registro (clases 9 y 42) y de dominio (Q6–B) y **licencia** elegida por el operador (`LICENSE`); el ADR no elige el nombre de nuevo. Sigue estático (HTML/CSS/isotipo) en `web/public/sitio/` servido en `/sitio/` por el `web` nginx existente: sin JS, sin backend, sin formularios, sin recursos externos; sin servicio nuevo ni cambios en `docker-compose.yml`, `proxy/Caddyfile` o `nginx.conf`; sin binarios/instalador nativo ni promesas de SaaS/demo/hosting gestionado. La exposición pública de la página (si se hace) es despliegue del operador en su VPS/proxy TLS, fuera de este compose. Ver `docs/adr/ADR-12-sitio-comunitario-descarga.md`. | Reemplaza parcialmente ADR-11/D-36 (audiencia, CTA, indexación, pie, sección de acceso). Afecta `docs/design/sitio-v2/**`, `web/public/sitio/**`, `README.md` (guía de instalación pública), `LICENSE` (elección del operador), opcional `docs/INSTALACION.md`, `scripts/smoke.sh` y `tests/e2e/run-e2e.mjs` (aserciones `/sitio/`). |

- **Alternativas rechazadas:** zip del código servido desde `/sitio/descargas/` en la imagen `web` (contexto de build `./web`, binarios en el historial, desactualización); imagen Docker en registry como descarga principal (cuenta/pipeline/credenciales; igual exige compose/TLS); mantener CTA «Abrir Relevo»/demo alojada (no existe demo ni hosting gestionado; `localhost` no aplica al visitante); instalador nativo/binarios/`curl | bash` (sólo hay Docker Compose; riesgo); segundo sitio/SSG (ya rechazado en ADR-11); publicar con URL supuesta o botón «próximamente» (enlaces muertos, viola sin datos inventados). Detalle en ADR-12.
- **Pendientes bloqueantes para publicar el enlace:** URL real del repositorio/release (hoy sin remoto), `LICENSE` elegido, resultado de la búsqueda formal Q6 y guía de instalación en `README.md`.

## 12. Repositorio, licencia y publicación gratuita (2026-12-17) — D-38

| ID | Decisión | Reemplaza / afecta |
|---|---|---|
| D-38 | **Repositorio público `https://github.com/Magh97/Relevo.git`** (rama principal `main`, etiqueta `v1.0.0`) con **licencia MIT** (`LICENSE` en la raíz; titular por confirmar, propuesto `Magh97`, año 2026). La landing comunitaria (`web/public/sitio/`) se publica **gratis en GitHub Pages** en `https://magh97.github.io/Relevo/` mediante un workflow de Actions que sube **sólo** `web/public/sitio` (sin build, Node ni Go) y usa **rutas relativas** (funciona en la subruta y en `/sitio/` local). El botón «Descargar Relevo» apunta al archivo fuente de la etiqueta (`https://github.com/Magh97/Relevo/archive/refs/tags/v1.0.0.zip`), previa publicación de `main` + tag `v1.0.0`; se enlazan repo y `LICENSE` MIT. **La app, la API y la BD nunca se publican** en Pages ni en otro host: cada usuario instala con Docker Compose en on-premise/LAN, VPS o local. **Q6:** el operador acepta el riesgo de colisión de «Relevo» con publicación gratuita sin dominio ni inversión; no se adquiere dominio ni se invierte en registro sin búsqueda formal (clases 9 y 42) si el proyecto crece; MIT no concede derechos de marca. Ver `docs/adr/ADR-13-publicacion-landing-github-pages.md`. | Nueva capacidad de publicación/distribución; **sin cambios** en compose/Caddyfile/nginx, servicios (4), build de `web`, cuota Go ni OpenCode fijado. Afecta `web/public/sitio/**` (href reales, sin `noindex`/`localhost`), `.github/workflows/pages.yml`, `LICENSE`, `README.md` (instalación pública, MIT, secretos demo señalados), `docs/ARQUITECTURA.md` §0/§2, `docs/PLAN.md`, `docs/brand/CONCEPTOS.md` §5.2.1, `scripts/smoke.sh`, `tests/e2e/run-e2e.mjs`. Reemplaza el bloqueo «URL real pendiente» de D-37. |

- **Alternativas rechazadas:** Cloudflare Pages (cuenta/plataforma externa extra; plan B si GitHub Pages no alcanzara); Netlify/Vercel free (config extra, condiciones Hobby, innecesaria para HTML/CSS estático); GitLab/Codeberg Pages (exige espejar/migrar el repo); túnel a la LAN o abrir puertos/VPS (servicio y exposición extra, contradice LAN-only); publicar app/API/demo en host gratuito (fuera de alcance, necesita PostgreSQL/secretos, superficie de seguridad); zip commiteado en `/sitio/descargas/` (ya rechazado en ADR-12). Detalle en ADR-13.
- **Riesgos aceptados/mitigación:** repo público expone secretos de desarrollo del compose/README → son valores demo y se marcan como solo-desarrollo; antes del push se comprueba que no haya `.env`/claves reales. Pages sin CSP propia → aceptado: sitio sin JS, formularios, cookies ni datos. Subruta `/Relevo/` → todas las rutas relativas y verificación en Chrome/`curl`. Orden de release: push `main` → tag `v1.0.0` → verificar descarga 200 → desplegar/validar landing. Colisión de marca → registrada; sin dominio ni inversión.

## 13. Instalación inicial guiada por web (2026-12-17) — D-39

| ID | Decisión | Reemplaza / afecta |
|---|---|---|
| D-39 | **Setup de primera ejecución por web (una sola vez), al estilo Gitea, dentro de la API y la SPA existentes:** mientras `instance_settings.setup_completed_at IS NULL`, `/api/*` (salvo `/api/health`, `/api/setup/status`, `/api/setup/complete`) responde `409 SETUP_REQUIRED` y la SPA redirige a `/setup`; `GET /api/setup/status` es público (`{initialized}`); `POST /api/setup/complete` exige **token de instalación** aleatorio ≥128 bits impreso una vez en el log de arranque (`docker compose logs api`; opción `SETUP_TOKEN`), email, contraseña ≥12 (Argon2id) y `baseUrl`; valida, crea el admin activo sin membresía, guarda `setup_completed_at`/`base_url`, audita `user:create` + `instance_settings:update` sin secretos y cierra en transacción con `FOR UPDATE` (`409 SETUP_ALREADY_COMPLETED` para el segundo; `403 SETUP_TOKEN_INVALID`; `429 RATE_LIMITED`). No pide credenciales de BD (PostgreSQL es servicio del compose). Migración `0004` crea `instance_settings` singleton e infiere completado si ya hay admin; `base_url` reemplaza a `PUBLIC_BASE_URL` como efectivo (queda fallback). `AdminSeeder` por `ADMIN_EMAIL/PASSWORD` sigue para desarrollo/pruebas/legado (marca completado). **El compose base comunitario no lleva `ADMIN_EMAIL/PASSWORD` ni `dev_seed.sql`** (van a `docker-compose.dev.yml` para tests/smokes/E2E/dev). Tras completar, `/setup` muestra «La instalación ya está completa» y enlaza a `/login`; no se reabre por API. Sin servicio, contenedor, toolchain ni dependencia nuevos; sin Go; build actual (1,5 GB); OpenCode fijado intacto. Ver `docs/adr/ADR-14-instalacion-guiada-web.md`. | Nueva capacidad de onboarding; no reemplaza D-03/D-12 (invitaciones/roles igual), D-17/D-23 (auditoría sin secretos), D-04/D-22 (admin sin membresía), ADR-01/04/05/06/09. Afecta `docs/openapi.yaml`, `db/migrations/0004_instance_settings.sql`, `api/**`, `web/src/**` (`/setup`, `SetupPage`), `docker-compose.yml`/`docker-compose.dev.yml`, `tests/**`, `scripts/smoke*.sh`, `README.md`, `docs/ARQUITECTURA.md`, `docs/PLAN.md`, `docs/design/setup-v1/**`. La landing podrá mencionar «primer inicio guiado» en la sección 05 al publicar la release con el wizard. **Pendiente:** maqueta `setup-v1` (compuerta UI) → API/migración → UI → compose dev/README → QA/security → release `v1.1.0`. |

- **Alternativas rechazadas:** sólo variables de entorno + README (statu quo: fricción y credenciales demo); wizard completo pidiendo BD al estilo Gitea (PostgreSQL ya es servicio del compose; exigiría escribir config, reiniciar API, guardar credenciales de BD y probador sin auth); servicio/instalador separado o CLI `setup` (servicio nuevo/SSH y duplica validaciones); setup abierto sin token (toma de control por quien llegue primero; restringir por IP/LAN es frágil tras proxy/NAT); admin con credenciales por defecto; estado en archivo/SQLite; dejar `dev_seed.sql` en compose base; reabrir setup por web/API. Detalle en ADR-14.
- **Estado (2026-12-17): implementado, corregido y publicado (`v1.1.1`).** P-31 backend `79d6a8f` (migración `0004_instance_settings.sql`, endpoints, token de instalación, rate limit `SETUP_RATE_LIMIT_PER_MINUTE`, guardia `SETUP_REQUIRED`, `base_url` efectiva vs `PUBLIC_BASE_URL` fallback, auditoría; 249/249 tests .NET; OpenAPI lint 0 errores). P-32 maqueta `setup-v1` (aprobada) y UI `/setup`/`SetupPage`/`InstallationContext` `e1511fe` (94/94 Vitest; build OK). P-33 `docker-compose.yml` base comunitario (sin admin semilla ni `dev_seed.sql`) + `docker-compose.dev.yml` override, README comunidad/dev, sitio `v1.1.0`, smoke/E2E actualizados `3f8059f`. P-35 compose de prueba aislado `9091` (`relevo-test`) `3f31872`. **QA de instalación limpia aislada** y **pruebas Chrome reales** sobre 9091/8080: la primera corrida Chrome detectó el bug de `v1.1.0` — con la instancia pendiente accedida por un origen distinto de `http://localhost:8080` (LAN/VPS/9091), `POST /api/setup/complete` devolvía `403 FORBIDDEN_ORIGIN` porque `OriginValidationMiddleware` usaba el origen público default antes de existir `base_url` (la UI lo mostraba como clave inválida). **Corrección P-36** `908ded8`: mientras `SetupState` está pendiente y el endpoint es `POST /api/setup/complete`, `Origin` se valida contra `{Request.Scheme}://{Request.Host}` normalizado de la propia petición (mismo origen real; ausente permitido; ajeno `403 FORBIDDEN_ORIGIN`); con instancia inicializada o demás endpoints se mantiene `base_url`/env/default. Tests .NET **270/270** (249 + 21 nuevos; integración 8/8); curl en 9091: `Origin: http://localhost:9091` + token inválido → `403 SETUP_TOKEN_INVALID`, `Origin: http://evil.example` → `403 FORBIDDEN_ORIGIN`. **Re-prueba Chrome real post-fix sin override en 9091:** 42/44 PASS (los 2 FAIL = 401 esperado de sonda `GET /api/me` en `/login`; 0 excepciones JS, 0 `console.error`, 0 fallos de red); `/`→`/setup` con título `Configuración inicial · Relevo`, 1 `<h1>`, paso 01; clave incorrecta → 403 `SETUP_TOKEN_INVALID` con alerta/foco/retorno paso 02; válida → `201 {"ok":true}` sin `Set-Cookie`, éxito `role=status` → `/login` → login `admin@relevo.test` → consola admin `/admin` (`GET /api/me` `isAdmin:true`, `memberships:[]`); `/setup` ya completa muestra «La instalación ya está completa» + `/login` sin formulario; `/sitio/` 200; responsive 1280/900/768 `scrollWidth/innerWidth` iguales; sin 429; capturas en temp `relevo-9091-capturas-fix`; reset final `down -v`+`up -d`: 9091 arriba limpio/pendiente (`{initialized:false}`, clave 1 vez en logs, no impresa) y 8080 intacto (`{initialized:true}`); suite E2E en 8080 `11/11`. **P-37** `92cd75e`: sitio y aserciones a `v1.1.1` (`v1.1.1` ×6, 3 `href` a `archive/refs/tags/v1.1.1.zip`, sin `v1.1.0`; `npm test` 94/94, build OK, E2E 11/11, smoke exit 0; sólo `web` reconstruido en 8080/9091). **Publicación `v1.1.1`:** `main` `92cd75e` (fast-forward `3f31872..92cd75e`), tag anotado `v1.1.1` (objeto `f573a290` → `92cd75e`), release `https://github.com/Magh97/Relevo/releases/tag/v1.1.1`, `v1.1.1.zip` 302→**200** (`application/zip`, `Relevo-1.1.1.zip`), workflow Pages `50157854762` success, landing `https://magh97.github.io/Relevo/` 200 con `v1.1.1.zip` ×3, `v1.1.1`, `MIT`, mención de configuración inicial/clave en `docker compose logs api`, sin `v1.1.0`/`noindex`/`localhost`/`Uso interno`/`<script>`, assets 200, Chrome headless público 1280/900/768 sin scroll horizontal; `v1.1.0` (`3f8059f`) y `v1.0.0` (`111aa35`) intactos; sin ramas `task/*` remotas. **Sin bugs ni pendientes.**
