# db/ — esquema y seed de desarrollo

Estado: P-02. Motor objetivo: **PostgreSQL 18.7**. Sin extensiones.
Archivos:

- `db/migrations/0001_schema.sql` — 12 tablas, constraints, índices, trigger de `audit_log`.
- `db/seed/dev_seed.sql` — datos de desarrollo idempotentes (UUID fijos, `ON CONFLICT DO NOTHING`).

## Cómo aplicar

```bash
# 1) Esquema sobre una base vacía
psql -v ON_ERROR_STOP=1 -f db/migrations/0001_schema.sql

# 2) Seed de desarrollo (re-ejecutable)
psql -v ON_ERROR_STOP=1 -f db/seed/dev_seed.sql
```

Alternativa con el init de Docker del compose de P-03: monta `0001_schema.sql` → `10-schema.sql`
y `dev_seed.sql` → `20-seed.sql` (PostgreSQL ejecuta los `.sql` de `docker-entrypoint-initdb.d`
en orden alfabético sobre una base vacía).

## Tablas (12)

| Tabla | Propósito | Puntos clave |
| :--- | :--- | :--- |
| `users` | Cuentas de acceso | email único case-insensitive (`ux_users_email_lower`); `is_admin`, `is_active` |
| `sessions` | Sesiones emitidas | `token_hash` único; `expires_at`, `revoked_at` |
| `teams` | Equipos | nombre único case-insensitive (`ux_teams_name_lower`); `timezone` IANA |
| `memberships` | Usuario↔equipo con rol | rol `member`/`lead`; único `(team_id, user_id)` |
| `invitations` | Invitaciones por email | `token_hash` único; `expires_at`, `accepted_at/by`, `revoked_at` |
| `sprints` | Sprints numerados por equipo | `state` `scheduled/active/closed`; `origin` `lead/system`; 1 activo y 1 programado por equipo (únicos parciales); checks de coherencia de fechas/cierre |
| `categories` | Categorías globales o de equipo | `team_id NULL` = global; nombre único por ámbito (únicos parciales sobre `lower(name)`) |
| `team_category_activations` | Categorías disponibles por equipo | PK `(team_id, category_id)` |
| `cards` | Tarjetas por sprint/columna/posición | `title varchar(120)`; `column_key` `todo/in_progress/blocked/completed`; `blocked_reason` + `previous_column` juntos o ninguno |
| `category_requests` | Solicitudes de categoría por equipo | `status` `pending/approved/rejected`; check de resolución coherente con estado |
| `audit_log` | Bitácora append-only | `id bigint identity`; `before/after jsonb`; trigger bloquea UPDATE/DELETE/TRUNCATE (`55000`) |
| `emulation_sessions` | Admin emula a otro usuario | `admin_user_id <> target_user_id`; 1 emulación abierta por admin (único parcial) |

Fechas y horas: `timestamptz` para instantes (`created_at`, `updated_at` con `DEFAULT now()`), `date`
para los días del sprint (`start_on`, `end_on`), `uuid` para todos los IDs salvo `audit_log.id`
(`bigint GENERATED ALWAYS AS IDENTITY`). Enums como `text` + `CHECK` con constraint nombrado.

## Fórmula de `ends_at`

`ends_at` es el instante de auto-cierre del sprint: medianoche local del día siguiente a `end_on`,
en la zona horaria del equipo.

```sql
ends_at = ((end_on + 1)::timestamp AT TIME ZONE teams.timezone)
```

Ejemplo del seed (`end_on = 2027-01-15`, `timezone = 'America/Mexico_City'`):

- 2027-01-16 00:00 hora local de Ciudad de México (CST, UTC−6 en enero, sin horario de verano) → **2027-01-16 06:00:00+00 UTC** (`2027-01-16T06:00:00Z`).

Solo `origin = 'lead'` exige `end_on`/`ends_at`; `origin = 'system'` los deja `NULL` (`ends_at IS NULL` ⇔ `end_on IS NULL`).

## Índices → consulta que responden

| Índice / constraint | Tabla | Consulta nombrada / patrón |
| :--- | :--- | :--- |
| `ux_users_email_lower` | `users` | Login / búsqueda de usuario: `WHERE lower(email) = lower($1)` |
| `uq_sessions_token_hash` | `sessions` | Validar sesión por hash de token |
| `ix_sessions_user` | `sessions` | Listar/revocar sesiones de un usuario |
| `ux_teams_name_lower` | `teams` | Buscar equipo por nombre / evitar duplicados |
| `uq_memberships_team_user` | `memberships` | Alta de membresía idempotente y unicidad usuario-equipo |
| `ix_memberships_user` | `memberships` | Equipos/rol de un usuario (chequeo de pertenencia) |
| `uq_invitations_token_hash` | `invitations` | Aceptar invitación por token |
| `ix_invitations_team_email` | `invitations` | Invitaciones de un equipo para un email (`WHERE team_id=$1 AND lower(email)=lower($2)`) |
| `uq_sprints_team_number` | `sprints` | Numeración de sprints por equipo |
| `ux_sprints_one_active` | `sprints` | Invariante: un solo sprint `active` por equipo |
| `ux_sprints_one_scheduled` | `sprints` | Invariante: un solo sprint `scheduled` por equipo |
| `ix_sprints_autoclose` | `sprints` | Job de auto-cierre: `WHERE state='active' AND ends_at <= now()` (índice parcial `state='active' AND ends_at IS NOT NULL`) |
| `ux_categories_global_name` | `categories` | Nombre único global: `WHERE team_id IS NULL AND lower(name)=lower($1)` |
| `ux_categories_team_name` | `categories` | Nombre único por equipo: `WHERE team_id=$1 AND lower(name)=lower($2)` |
| `ix_tca_category` | `team_category_activations` | Equipos que usan una categoría (desactivar global) |
| `ix_cards_sprint_col_pos` | `cards` | Tablero: `WHERE sprint_id=$1 ORDER BY column_key, position` |
| `ix_cards_assignee` | `cards` | "Mis tarjetas": `WHERE assignee_id=$1` |
| `ix_cards_category` | `cards` | Tarjetas por categoría / impacto al desactivar categoría |
| `ix_catreq_team_status` | `category_requests` | Bandeja del lead: `WHERE team_id=$1 AND status='pending'` |
| `ix_catreq_requester` | `category_requests` | Solicitudes de un usuario en un equipo |
| `ix_audit_occurred` | `audit_log` | Feed de auditoría: `ORDER BY occurred_at DESC, id DESC LIMIT n` |
| `ix_audit_entity` | `audit_log` | Historial de una entidad: `WHERE entity=$1 AND entity_id=$2` |
| `ix_audit_team` | `audit_log` | Auditoría por equipo: `WHERE team_id=$1 ORDER BY occurred_at DESC` |
| `ux_emulations_open_per_admin` | `emulation_sessions` | Invariante: una emulación abierta por admin (`WHERE ended_at IS NULL`) |
| `ix_emulations_target` | `emulation_sessions` | Emulaciones recibidas por un usuario (auditoría/seguridad) |

## Credenciales de desarrollo

| Email | Contraseña | Rol / membresía |
| :--- | :--- | :--- |
| `admin@demo.local` | **No utilizable** | `is_admin = true`, sin membresía |
| `lead@demo.local` | **No utilizable** | `lead` en Equipo Demo |
| `member@demo.local` | **No utilizable** | `member` en Equipo Demo |

Por qué la contraseña no es utilizable: no hay herramienta local para generar un hash Argon2id, así que
`password_hash` es la constante placeholder `!PLACEHOLDER_ARGON2ID_HASH!SET_VIA_P04_OR_ADMIN`
(no se inventó un hash con formato Argon2id válido). Cualquier verificación Argon2id debe fallar hasta
que P-04 o un admin escriba un hash real para estos usuarios. No hay contraseña en texto plano.

## Qué NO incluye la BD (reglas de servicio)

La base solo impone invariantes estructurales. Estas reglas viven en la capa de servicio:

- **≥1 lead por equipo** (la BD permite 0 leads; tampoco impide quitar al último).
- **Admin sin membresía**: la BD no prohíbe que un admin tenga membresías; el servicio lo evita.
- **Unicidad de `cards.position`** dentro de `(sprint_id, column_key)`: el índice es no único; el reordenamiento es transaccional en el servicio.
- **Transiciones de estado de sprint** (scheduled→active→closed), quién puede programar/iniciar/cerrar y el cierre automático en `ends_at` (la BD solo aporta el índice `ix_sprints_autoclose` y los checks de forma).
- **Cálculo de `ends_at` y `number`**: los hace el servicio; la BD solo valida coherencia `end_on`/`ends_at`/`origin`.
- **Aceptación de invitaciones**: expiración, revocación, email coincidente con el usuario, no re-aceptar; la BD solo guarda `token_hash` y marcas de tiempo.
- **Emisión/rotación de tokens y sesiones**: la BD nunca ve el token en claro, solo `token_hash`.
- **Autorización por rol** (`lead`, `member`, `admin`) y alcance por equipo.
- **Solicitudes de categoría**: validar nombre, duplicados y que la categoría aprobada sea del equipo/global correcta.
- **Contenido de `audit_log`**: lo escribe el servicio y no debe incluir contraseñas, tokens ni hashes; la BD solo bloquea UPDATE/DELETE/TRUNCATE.
- **Política de contraseñas** y hashing Argon2id.
- **`updated_at`**: la BD lo inicializa; el servicio lo actualiza en cada cambio.

## Reversibilidad y rollback

- `0001_schema.sql` es **reversible**: al final del archivo hay un bloque `ROLLBACK` comentado (transacción con `DROP TABLE ... CASCADE` de las 12 tablas y `DROP FUNCTION audit_log_immutable()`). En producción es destructivo (pierde datos): hacer `pg_dump` antes y la recuperación es restaurar ese respaldo.
- `dev_seed.sql` es **reversible** sin pérdida de otro dato: `DELETE` de los UUID fijos del seed (los hijos primero: `team_category_activations`, `categories`, `sprints`, `memberships`, `teams`, `users`); o simplemente no aplicarlo, es solo dev.

## Verificación

**Estado honesto:** la verificación contra PostgreSQL **no se ejecutó** en este entorno; el agente no tiene
`psql` ni Docker disponibles para correrla. La consulta y el resultado de abajo son los **esperados**,
no observados. Correrla tras aplicar esquema + seed y confirmar la columna `resultado`.

```sql
-- Validación 1: 12 tablas, datos del seed y formula ends_at (esperado: ok = true)
SELECT
  (SELECT count(*) FROM information_schema.tables
     WHERE table_schema = 'public'
       AND table_name IN ('users','sessions','teams','memberships','invitations','sprints',
                          'categories','team_category_activations','cards','category_requests',
                          'audit_log','emulation_sessions')) AS tablas,
  (SELECT count(*) FROM users WHERE email IN ('admin@demo.local','lead@demo.local','member@demo.local')) AS usuarios_seed,
  (SELECT count(*) FROM memberships WHERE id IN ('00000000-0000-4000-8000-000000000011',
                                                  '00000000-0000-4000-8000-000000000012')) AS membresias_seed,
  (SELECT count(*) FROM sprints WHERE id = '00000000-0000-4000-8000-000000000020'
     AND ends_at = ((DATE '2027-01-15' + 1)::timestamp AT TIME ZONE 'America/Mexico_City')) AS sprint_ends_at_formula,
  to_char((SELECT ends_at AT TIME ZONE 'UTC' FROM sprints
             WHERE id = '00000000-0000-4000-8000-000000000020'), 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS ends_at_utc,
  (SELECT count(*) FROM audit_log) AS audit_rows,
  ( (SELECT count(*) = 12 FROM information_schema.tables
       WHERE table_schema = 'public'
         AND table_name IN ('users','sessions','teams','memberships','invitations','sprints',
                            'categories','team_category_activations','cards','category_requests',
                            'audit_log','emulation_sessions'))
    AND (SELECT count(*) = 3 FROM users WHERE email IN ('admin@demo.local','lead@demo.local','member@demo.local'))
    AND (SELECT count(*) = 2 FROM memberships WHERE id IN ('00000000-0000-4000-8000-000000000011',
                                                           '00000000-0000-4000-8000-000000000012'))
    AND EXISTS (SELECT 1 FROM sprints WHERE id = '00000000-0000-4000-8000-000000000020'
                  AND state = 'active' AND origin = 'lead'
                  AND ends_at = ((DATE '2027-01-15' + 1)::timestamp AT TIME ZONE 'America/Mexico_City'))
    AND (SELECT count(*) FROM audit_log) = 0
    AND EXISTS (SELECT 1 FROM team_category_activations
                  WHERE team_id = '00000000-0000-4000-8000-000000000010'
                    AND category_id = '00000000-0000-4000-8000-000000000030')
  ) AS ok;
```

Resultado esperado (no ejecutado):

| tablas | usuarios_seed | membresias_seed | sprint_ends_at_formula | ends_at_utc | audit_rows | ok |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 12 | 3 | 2 | 1 | `2027-01-16T06:00:00Z` | 0 | `true` |

```sql
-- Validación 2: idempotencia del seed (re-ejecutar dev_seed.sql y volver a contar: 3/2/1/2/1 sin cambios).
-- Validación 3: audit_log append-only (SQLSTATE esperado: 55000; el ROLLBACK deshace la fila de prueba).
BEGIN;
INSERT INTO audit_log (actor_kind, actor_user_id, entity, entity_id, action)
VALUES ('system', NULL, 'team', '00000000-0000-4000-8000-000000000010', 'create');
UPDATE audit_log SET action = 'update' WHERE entity = 'team';  -- debe fallar: 55000 audit_log es append-only
ROLLBACK;

-- Validación 4 (opcional, también debe fallar por ck_sprints_end_pair / ux_sprints_one_active):
-- INSERT de un sprint 'active' para el mismo equipo => error de unicidad.
```
