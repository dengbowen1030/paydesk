-- A quota unit may be reused after every charged seat is released. The round
-- in which each shop seat was claimed must survive that reuse and transfers.
ALTER TABLE grab_seats ADD COLUMN claim_round_number INTEGER
    CHECK (claim_round_number IS NULL OR
           (typeof(claim_round_number) = 'integer' AND claim_round_number BETWEEN 1 AND 3));

-- Older rows only have the unit's recorded round available for backfill.
UPDATE grab_seats SET claim_round_number = (
    SELECT round_number FROM grab_units WHERE grab_units.id = grab_seats.unit_id
);

-- Preserve compatibility with legacy insert statements that name the original
-- columns. New API claims explicitly provide the actual current claim round.
CREATE TRIGGER grab_seats_freeze_claim_round
AFTER INSERT ON grab_seats
WHEN NEW.claim_round_number IS NULL
BEGIN
    UPDATE grab_seats SET claim_round_number = (
        SELECT round_number FROM grab_units WHERE grab_units.id = NEW.unit_id
    ) WHERE id = NEW.id;
END;
