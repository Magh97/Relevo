-- 0004_instance_settings.sql - Relevo - estado de la instalacion guiada (ADR-14 / D-39)
-- Motor: PostgreSQL 18.7
-- Aplicar DESPUES de 0003_card_text_limits.sql:
--   psql -v ON_ERROR_STOP=1 -f db/migrations/0004_instance_settings.sql
-- Idempotente y transaccional.
-- Comentarios en ASCII a proposito (evita problemas de client_encoding en Windows).

BEGIN;

-- Tabla singleton: NULL = instalacion pendiente; NOT NULL = inicializada.
CREATE TABLE IF NOT EXISTS instance_settings (
    id smallint NOT NULL,
    setup_completed_at timestamptz NULL,
    base_url text NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT pk_instance_settings PRIMARY KEY (id),
    CONSTRAINT ck_instance_settings_singleton CHECK (id = 1),
    CONSTRAINT ck_instance_settings_base_url_len CHECK (base_url IS NULL OR char_length(base_url) BETWEEN 1 AND 200)
);

-- Auditoria: se agrega instance_settings a la lista de entidades permitidas.
ALTER TABLE audit_log DROP CONSTRAINT IF EXISTS ck_audit_entity;
ALTER TABLE audit_log ADD CONSTRAINT ck_audit_entity CHECK (entity IN (
    'user','team','membership','invitation','sprint','card',
    'category','team_category_activation','category_request','emulation_session',
    'instance_settings'
));

-- Backfill: una instalacion con admin previo queda completada; una base nueva queda pendiente.
INSERT INTO instance_settings (id, setup_completed_at)
VALUES (
    1,
    CASE WHEN EXISTS (SELECT 1 FROM users WHERE is_admin = true) THEN now() ELSE NULL END
)
ON CONFLICT (id) DO NOTHING;

COMMIT;

-- ============================================================================
-- ROLLBACK (reversible). Ejecutar en una transaccion.
-- BEGIN;
-- ALTER TABLE audit_log DROP CONSTRAINT IF EXISTS ck_audit_entity;
-- ALTER TABLE audit_log ADD CONSTRAINT ck_audit_entity CHECK (entity IN (
--     'user','team','membership','invitation','sprint','card',
--     'category','team_category_activation','category_request','emulation_session'
-- ));
-- DROP TABLE IF EXISTS instance_settings;
-- COMMIT;
-- ============================================================================
