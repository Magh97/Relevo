-- 0002_lead_designation.sql - Colmena Kanban - designacion de lead (principal / sucesor)
-- Motor: PostgreSQL 18.7
-- Aplicar DESPUES de 0001_schema.sql:
--   psql -v ON_ERROR_STOP=1 -f db/migrations/0002_lead_designation.sql
-- Reversible con perdida de informacion: ver bloque ROLLBACK al final.
-- Comentarios en ASCII a proposito (evita problemas de client_encoding en Windows).

BEGIN;

-- lead_kind: 'principal' (lead titular unico del equipo) | 'sucesor' (lead en preparacion).
-- Solo aplica a role = 'lead'; para role = 'member' debe ser NULL.
ALTER TABLE memberships ADD COLUMN lead_kind text NULL;

-- Backfill determinista por equipo sobre datos existentes:
--   1.er lead por (created_at, id) -> 'principal'
--   2.º  lead por (created_at, id) -> 'sucesor'
--   3.er lead y siguientes         -> se degradan a 'member' con lead_kind NULL
-- Motivo del degrade: el modelo admite a lo sumo un principal y un sucesor por equipo;
-- degradar evita violar los indices unicos parciales al aplicar la migracion con datos.
-- La fila de rn > 2 queda (role='member', lead_kind NULL) y cumple el pair check:
-- (role = 'lead') = (lead_kind IS NOT NULL) -> false = false.
WITH ranked AS (
    SELECT id, row_number() OVER (PARTITION BY team_id ORDER BY created_at, id) AS rn
    FROM memberships
    WHERE role = 'lead'
)
UPDATE memberships m
SET lead_kind = CASE WHEN r.rn = 1 THEN 'principal' WHEN r.rn = 2 THEN 'sucesor' ELSE NULL END,
    role = CASE WHEN r.rn > 2 THEN 'member' ELSE m.role END
FROM ranked r
WHERE m.id = r.id;

ALTER TABLE memberships
    ADD CONSTRAINT ck_memberships_lead_kind CHECK (lead_kind IN ('principal','sucesor')),
    ADD CONSTRAINT ck_memberships_lead_kind_pair CHECK ((role = 'lead') = (lead_kind IS NOT NULL));

-- A lo sumo un principal y a lo sumo un sucesor por equipo.
-- Que exista >= 1 principal por equipo es regla de servicio: no se impone en BD.
CREATE UNIQUE INDEX ux_memberships_one_principal_per_team ON memberships (team_id) WHERE role = 'lead' AND lead_kind = 'principal';
CREATE UNIQUE INDEX ux_memberships_one_successor_per_team ON memberships (team_id) WHERE role = 'lead' AND lead_kind = 'sucesor';

COMMIT;

-- ============================================================================
-- ROLLBACK (reversible con PERDIDA DE INFORMACION). Ejecutar en una transaccion.
-- Pierde las designaciones lead_kind y NO restaura las promociones/degrades hechos por
-- el backfill: los leads extra degradados a member siguen como member. Si se necesita
-- el estado exacto previo a la 0002, restaurar el respaldo tomado antes de aplicarla.
-- BEGIN;
-- DROP INDEX IF EXISTS ux_memberships_one_principal_per_team, ux_memberships_one_successor_per_team;
-- ALTER TABLE memberships
--     DROP CONSTRAINT IF EXISTS ck_memberships_lead_kind_pair,
--     DROP CONSTRAINT IF EXISTS ck_memberships_lead_kind,
--     DROP COLUMN IF EXISTS lead_kind;
-- COMMIT;
-- ============================================================================
