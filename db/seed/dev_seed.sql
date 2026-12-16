-- dev_seed.sql - datos de desarrollo para Colmena Kanban
-- Aplicar despues del esquema: psql -v ON_ERROR_STOP=1 -f db/seed/dev_seed.sql
-- Idempotente: UUID literales fijos + ON CONFLICT DO NOTHING (sin objetivo, tolera
-- cualquier indice/constraint unico). Re-ejecutable sin duplicar ni fallar.
-- SOLO desarrollo. No usar en produccion.
--
-- password_hash: constante placeholder claramente marcada, NO es un hash Argon2id valido.
-- El login DEBE fallar para estos usuarios hasta que P-04 o un admin escriba un hash
-- Argon2id real. No se inventa un hash con formato Argon2id valido a proposito.
--
-- UUIDs fijos:
--   usuarios:    ...0001 admin@demo.local | ...0002 lead@demo.local | ...0003 member@demo.local
--   equipo:      ...0010 Equipo Demo
--   membresias:  ...0011 (lead->lead) | ...0012 (member->member)
--   sprint:      ...0020 activo number=1
--   categorias:  ...0030 Desarrollo (global) | ...0031 Ventas (equipo)
-- audit_log: no se inserta nada (append-only; y si se insertara, sin secretos ni hashes).

BEGIN;

-- Usuarios. admin sin membresia (regla de servicio, no de BD).
INSERT INTO users (id, email, password_hash, is_admin, is_active) VALUES
    ('00000000-0000-4000-8000-000000000001', 'admin@demo.local',  '!PLACEHOLDER_ARGON2ID_HASH!SET_VIA_P04_OR_ADMIN', true,  true),
    ('00000000-0000-4000-8000-000000000002', 'lead@demo.local',   '!PLACEHOLDER_ARGON2ID_HASH!SET_VIA_P04_OR_ADMIN', false, true),
    ('00000000-0000-4000-8000-000000000003', 'member@demo.local', '!PLACEHOLDER_ARGON2ID_HASH!SET_VIA_P04_OR_ADMIN', false, true)
ON CONFLICT DO NOTHING;

-- Equipo demo.
INSERT INTO teams (id, name, timezone) VALUES
    ('00000000-0000-4000-8000-000000000010', 'Equipo Demo', 'America/Mexico_City')
ON CONFLICT DO NOTHING;

-- Membresias: lead@demo.local es lead principal; member@demo.local es member (lead_kind NULL).
INSERT INTO memberships (id, team_id, user_id, role, lead_kind) VALUES
    ('00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000010', '00000000-0000-4000-8000-000000000002', 'lead', 'principal'),
    ('00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-000000000010', '00000000-0000-4000-8000-000000000003', 'member', NULL)
ON CONFLICT DO NOTHING;

-- Sprint activo number=1, origin='lead' (created_by=lead, end_on obligatorio).
-- end_on = 2027-01-15 (fecha fija, futura respecto de 2026-12-16).
-- ends_at = ((end_on + 1)::timestamp AT TIME ZONE 'America/Mexico_City')
--         = 2027-01-16 00:00 hora local (CST, UTC-6 en enero) = 2027-01-16 06:00:00+00 UTC
--         (equivalencia UTC: 2027-01-16 06:00Z).
INSERT INTO sprints (id, team_id, number, state, origin, start_on, end_on, ends_at, started_at, closed_at, closed_by, created_by) VALUES
    (
        '00000000-0000-4000-8000-000000000020',
        '00000000-0000-4000-8000-000000000010',
        1,
        'active',
        'lead',
        DATE '2026-12-01',
        DATE '2027-01-15',
        ((DATE '2027-01-15' + 1)::timestamp AT TIME ZONE 'America/Mexico_City'),
        now(),
        NULL,
        NULL,
        '00000000-0000-4000-8000-000000000002'
    )
ON CONFLICT DO NOTHING;

-- Categorias: una global (team_id NULL, creada por admin) y una del equipo (creada por lead).
INSERT INTO categories (id, team_id, name, is_active, created_by) VALUES
    ('00000000-0000-4000-8000-000000000030', NULL, 'Desarrollo', true, '00000000-0000-4000-8000-000000000001'),
    ('00000000-0000-4000-8000-000000000031', '00000000-0000-4000-8000-000000000010', 'Ventas', true, '00000000-0000-4000-8000-000000000002')
ON CONFLICT DO NOTHING;

-- Activacion de la categoria global Desarrollo para Equipo Demo (la activa el lead).
INSERT INTO team_category_activations (team_id, category_id, activated_by) VALUES
    ('00000000-0000-4000-8000-000000000010', '00000000-0000-4000-8000-000000000030', '00000000-0000-4000-8000-000000000002')
ON CONFLICT DO NOTHING;

COMMIT;
