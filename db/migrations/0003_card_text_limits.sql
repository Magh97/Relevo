-- 0003_card_text_limits.sql - Colmena Kanban - limites de texto en tarjetas (P-18 B1)
-- Motor: PostgreSQL 18.7
-- Aplicar DESPUES de 0002_lead_designation.sql:
--   psql -v ON_ERROR_STOP=1 -f db/migrations/0003_card_text_limits.sql
-- Comentarios en ASCII a proposito (evita problemas de client_encoding en Windows).

BEGIN;

ALTER TABLE cards
    ADD CONSTRAINT ck_cards_description_len
        CHECK (description IS NULL OR char_length(description) <= 4000),
    ADD CONSTRAINT ck_cards_blocked_reason_len
        CHECK (blocked_reason IS NULL OR char_length(blocked_reason) <= 500);

COMMIT;
