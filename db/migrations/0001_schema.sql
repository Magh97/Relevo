-- 0001_schema.sql - Colmena Kanban - esquema base
-- Motor: PostgreSQL 18.7
-- Aplicar sobre base vacia: psql -v ON_ERROR_STOP=1 -f db/migrations/0001_schema.sql
-- Sin extensiones (gen_random_uuid() es core desde PG13). Enums = text + CHECK.
-- IDs: uuid (PK) salvo audit_log (bigint identity). Tiempo: timestamptz; fechas de sprint: date.
-- Reversible: ver bloque ROLLBACK al final (en produccion destruye datos: respaldar antes).
-- Nota: comentarios en ASCII a proposito (evita problemas de client_encoding en Windows).

BEGIN;

-- 1. users: cuentas de acceso. Unicidad de email case-insensitive por indice funcional.
CREATE TABLE users (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    email text NOT NULL,
    password_hash text NOT NULL,
    is_admin boolean NOT NULL DEFAULT false,
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT pk_users PRIMARY KEY (id)
);
CREATE UNIQUE INDEX ux_users_email_lower ON users (lower(email));

-- 2. sessions: sesiones emitidas; solo se guarda el hash del token, nunca el token.
CREATE TABLE sessions (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    token_hash text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    revoked_at timestamptz NULL,
    CONSTRAINT pk_sessions PRIMARY KEY (id),
    CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users (id),
    CONSTRAINT uq_sessions_token_hash UNIQUE (token_hash)
);
CREATE INDEX ix_sessions_user ON sessions (user_id);

-- 3. teams: equipos con zona horaria IANA para calcular ends_at.
CREATE TABLE teams (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    name text NOT NULL,
    timezone text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT pk_teams PRIMARY KEY (id)
);
CREATE UNIQUE INDEX ux_teams_name_lower ON teams (lower(name));

-- 4. memberships: usuario en equipo con rol member|lead. Un usuario puede estar en varios equipos.
CREATE TABLE memberships (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    team_id uuid NOT NULL,
    user_id uuid NOT NULL,
    role text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT pk_memberships PRIMARY KEY (id),
    CONSTRAINT fk_memberships_team FOREIGN KEY (team_id) REFERENCES teams (id),
    CONSTRAINT fk_memberships_user FOREIGN KEY (user_id) REFERENCES users (id),
    CONSTRAINT ck_memberships_role CHECK (role IN ('member','lead')),
    CONSTRAINT uq_memberships_team_user UNIQUE (team_id, user_id)
);
CREATE INDEX ix_memberships_user ON memberships (user_id);

-- 5. invitations: invitaciones por email a un equipo; token hasheado, aceptacion y revocacion.
CREATE TABLE invitations (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    team_id uuid NOT NULL,
    email text NOT NULL,
    token_hash text NOT NULL,
    invited_by uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    accepted_at timestamptz NULL,
    accepted_by uuid NULL,
    revoked_at timestamptz NULL,
    CONSTRAINT pk_invitations PRIMARY KEY (id),
    CONSTRAINT fk_invitations_team FOREIGN KEY (team_id) REFERENCES teams (id),
    CONSTRAINT fk_invitations_invited_by FOREIGN KEY (invited_by) REFERENCES users (id),
    CONSTRAINT fk_invitations_accepted_by FOREIGN KEY (accepted_by) REFERENCES users (id),
    CONSTRAINT uq_invitations_token_hash UNIQUE (token_hash)
);
CREATE INDEX ix_invitations_team_email ON invitations (team_id, lower(email));

-- 6. sprints: numerados por equipo. A lo sumo uno activo y uno programado por equipo.
--    origin='system' = sprint sin fin (end_on/ends_at NULL, created_by NULL).
--    ends_at = ((end_on + 1)::timestamp AT TIME ZONE teams.timezone), instante de auto-cierre.
CREATE TABLE sprints (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    team_id uuid NOT NULL,
    number integer NOT NULL,
    state text NOT NULL,
    origin text NOT NULL,
    start_on date NOT NULL,
    end_on date NULL,
    ends_at timestamptz NULL,
    started_at timestamptz NULL,
    closed_at timestamptz NULL,
    closed_by uuid NULL,
    created_by uuid NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT pk_sprints PRIMARY KEY (id),
    CONSTRAINT fk_sprints_team FOREIGN KEY (team_id) REFERENCES teams (id),
    CONSTRAINT fk_sprints_closed_by FOREIGN KEY (closed_by) REFERENCES users (id),
    CONSTRAINT fk_sprints_created_by FOREIGN KEY (created_by) REFERENCES users (id),
    CONSTRAINT ck_sprints_number CHECK (number >= 1),
    CONSTRAINT ck_sprints_state CHECK (state IN ('scheduled','active','closed')),
    CONSTRAINT ck_sprints_origin CHECK (origin IN ('lead','system')),
    CONSTRAINT ck_sprints_dates CHECK (end_on IS NULL OR end_on >= start_on),
    CONSTRAINT ck_sprints_end_pair CHECK ((end_on IS NULL) = (ends_at IS NULL)),
    CONSTRAINT ck_sprints_end_required_for_lead CHECK (origin = 'system' OR end_on IS NOT NULL),
    CONSTRAINT ck_sprints_system_creator CHECK ((origin = 'system') = (created_by IS NULL)),
    CONSTRAINT ck_sprints_closed_at CHECK (state <> 'closed' OR closed_at IS NOT NULL),
    CONSTRAINT ck_sprints_scheduled_started CHECK (state <> 'scheduled' OR started_at IS NULL),
    CONSTRAINT uq_sprints_team_number UNIQUE (team_id, number)
);
CREATE UNIQUE INDEX ux_sprints_one_active ON sprints (team_id) WHERE state = 'active';
CREATE UNIQUE INDEX ux_sprints_one_scheduled ON sprints (team_id) WHERE state = 'scheduled';
CREATE INDEX ix_sprints_autoclose ON sprints (ends_at) WHERE state = 'active' AND ends_at IS NOT NULL;

-- 7. categories: categorias globales (team_id NULL) o de un equipo. Nombre unico por ambito (case-insensitive).
CREATE TABLE categories (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    team_id uuid NULL,
    name text NOT NULL,
    is_active boolean NOT NULL DEFAULT true,
    created_by uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT pk_categories PRIMARY KEY (id),
    CONSTRAINT fk_categories_team FOREIGN KEY (team_id) REFERENCES teams (id),
    CONSTRAINT fk_categories_created_by FOREIGN KEY (created_by) REFERENCES users (id),
    CONSTRAINT ck_categories_name CHECK (length(btrim(name)) > 0)
);
CREATE UNIQUE INDEX ux_categories_global_name ON categories (lower(name)) WHERE team_id IS NULL;
CREATE UNIQUE INDEX ux_categories_team_name ON categories (team_id, lower(name)) WHERE team_id IS NOT NULL;

-- 8. team_category_activations: categorias disponibles para un equipo (incluye globales activadas).
CREATE TABLE team_category_activations (
    team_id uuid NOT NULL,
    category_id uuid NOT NULL,
    activated_by uuid NOT NULL,
    activated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT pk_team_category_activations PRIMARY KEY (team_id, category_id),
    CONSTRAINT fk_tca_team FOREIGN KEY (team_id) REFERENCES teams (id),
    CONSTRAINT fk_tca_category FOREIGN KEY (category_id) REFERENCES categories (id),
    CONSTRAINT fk_tca_activated_by FOREIGN KEY (activated_by) REFERENCES users (id)
);
CREATE INDEX ix_tca_category ON team_category_activations (category_id);

-- 9. cards: tarjetas del tablero por sprint/columna/posicion. Bloqueo = reason + previous_column juntos o ninguno.
CREATE TABLE cards (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    sprint_id uuid NOT NULL,
    title varchar(120) NOT NULL,
    description text NULL,
    assignee_id uuid NULL,
    column_key text NOT NULL DEFAULT 'todo',
    position integer NOT NULL,
    category_id uuid NULL,
    blocked_reason text NULL,
    previous_column text NULL,
    created_by uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT pk_cards PRIMARY KEY (id),
    CONSTRAINT fk_cards_sprint FOREIGN KEY (sprint_id) REFERENCES sprints (id),
    CONSTRAINT fk_cards_assignee FOREIGN KEY (assignee_id) REFERENCES users (id),
    CONSTRAINT fk_cards_category FOREIGN KEY (category_id) REFERENCES categories (id),
    CONSTRAINT fk_cards_created_by FOREIGN KEY (created_by) REFERENCES users (id),
    CONSTRAINT ck_cards_column_key CHECK (column_key IN ('todo','in_progress','blocked','completed')),
    CONSTRAINT ck_cards_previous_column CHECK (previous_column IN ('todo','in_progress')),
    CONSTRAINT ck_cards_position CHECK (position >= 0),
    CONSTRAINT ck_cards_title CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
    CONSTRAINT ck_cards_blocked_pair CHECK ((column_key = 'blocked') = (blocked_reason IS NOT NULL AND previous_column IS NOT NULL)),
    CONSTRAINT ck_cards_blocked_reason CHECK (blocked_reason IS NULL OR length(btrim(blocked_reason)) > 0)
);
CREATE INDEX ix_cards_sprint_col_pos ON cards (sprint_id, column_key, position);
CREATE INDEX ix_cards_assignee ON cards (assignee_id);
CREATE INDEX ix_cards_category ON cards (category_id);

-- 10. category_requests: solicitudes de categoria por equipo; estado y resolucion consistentes entre si.
CREATE TABLE category_requests (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    team_id uuid NOT NULL,
    requested_by uuid NOT NULL,
    name text NOT NULL,
    reason text NULL,
    status text NOT NULL DEFAULT 'pending',
    resolved_by uuid NULL,
    resolved_at timestamptz NULL,
    category_id uuid NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT pk_category_requests PRIMARY KEY (id),
    CONSTRAINT fk_catreq_team FOREIGN KEY (team_id) REFERENCES teams (id),
    CONSTRAINT fk_catreq_requested_by FOREIGN KEY (requested_by) REFERENCES users (id),
    CONSTRAINT fk_catreq_resolved_by FOREIGN KEY (resolved_by) REFERENCES users (id),
    CONSTRAINT fk_catreq_category FOREIGN KEY (category_id) REFERENCES categories (id),
    CONSTRAINT ck_catreq_status CHECK (status IN ('pending','approved','rejected')),
    CONSTRAINT ck_catreq_resolution CHECK (
        (status = 'approved' AND resolved_by IS NOT NULL AND resolved_at IS NOT NULL AND category_id IS NOT NULL)
        OR (status = 'rejected' AND resolved_by IS NOT NULL AND resolved_at IS NOT NULL AND category_id IS NULL)
        OR (status = 'pending' AND resolved_by IS NULL AND resolved_at IS NULL AND category_id IS NULL)
    )
);
CREATE INDEX ix_catreq_team_status ON category_requests (team_id, status);
CREATE INDEX ix_catreq_requester ON category_requests (team_id, requested_by);

-- 11. audit_log: bitacora append-only. UPDATE/DELETE/TRUNCATE bloqueados por trigger.
--     before/after son jsonb; el servicio no debe escribir secretos (password, tokens, hashes).
CREATE TABLE audit_log (
    id bigint GENERATED ALWAYS AS IDENTITY,
    occurred_at timestamptz NOT NULL DEFAULT now(),
    actor_kind text NOT NULL,
    actor_user_id uuid NULL,
    team_id uuid NULL,
    entity text NOT NULL,
    entity_id text NOT NULL,
    action text NOT NULL,
    before jsonb NULL,
    after jsonb NULL,
    CONSTRAINT pk_audit_log PRIMARY KEY (id),
    CONSTRAINT fk_audit_actor_user FOREIGN KEY (actor_user_id) REFERENCES users (id),
    CONSTRAINT fk_audit_team FOREIGN KEY (team_id) REFERENCES teams (id),
    CONSTRAINT ck_audit_actor_kind CHECK (actor_kind IN ('user','system')),
    CONSTRAINT ck_audit_actor_pair CHECK (
        (actor_kind = 'user' AND actor_user_id IS NOT NULL)
        OR (actor_kind = 'system' AND actor_user_id IS NULL)
    ),
    CONSTRAINT ck_audit_entity CHECK (entity IN (
        'user','team','membership','invitation','sprint','card',
        'category','team_category_activation','category_request','emulation_session'
    )),
    CONSTRAINT ck_audit_action CHECK (action IN ('create','update','delete'))
);
CREATE INDEX ix_audit_occurred ON audit_log (occurred_at DESC, id DESC);
CREATE INDEX ix_audit_entity ON audit_log (entity, entity_id);
CREATE INDEX ix_audit_team ON audit_log (team_id);

CREATE FUNCTION audit_log_immutable() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'audit_log es append-only' USING ERRCODE = '55000';
END;
$$;

CREATE TRIGGER trg_audit_log_no_update_delete
    BEFORE UPDATE OR DELETE ON audit_log
    FOR EACH ROW EXECUTE FUNCTION audit_log_immutable();

CREATE TRIGGER trg_audit_log_no_truncate
    BEFORE TRUNCATE ON audit_log
    FOR EACH STATEMENT EXECUTE FUNCTION audit_log_immutable();

-- 12. emulation_sessions: un admin emula a otro usuario; a lo sumo una emulacion abierta por admin.
CREATE TABLE emulation_sessions (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    admin_user_id uuid NOT NULL,
    target_user_id uuid NOT NULL,
    started_at timestamptz NOT NULL DEFAULT now(),
    ended_at timestamptz NULL,
    CONSTRAINT pk_emulation_sessions PRIMARY KEY (id),
    CONSTRAINT fk_emulations_admin FOREIGN KEY (admin_user_id) REFERENCES users (id),
    CONSTRAINT fk_emulations_target FOREIGN KEY (target_user_id) REFERENCES users (id),
    CONSTRAINT ck_emulations_not_self CHECK (admin_user_id <> target_user_id)
);
CREATE UNIQUE INDEX ux_emulations_open_per_admin ON emulation_sessions (admin_user_id) WHERE ended_at IS NULL;
CREATE INDEX ix_emulations_target ON emulation_sessions (target_user_id);

COMMIT;

-- ============================================================================
-- ROLLBACK (reversible). Ejecutar en una transaccion. En produccion DESTRUYE DATOS:
-- hacer pg_dump/respaldo y tener plan de restauracion antes de correrlo.
-- BEGIN;
-- DROP TABLE IF EXISTS emulation_sessions, audit_log, category_requests, cards,
--     team_category_activations, categories, sprints, invitations, memberships,
--     teams, sessions, users CASCADE;
-- DROP FUNCTION IF EXISTS audit_log_immutable();
-- COMMIT;
-- ============================================================================
