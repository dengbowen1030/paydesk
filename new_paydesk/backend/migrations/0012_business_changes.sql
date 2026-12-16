-- Keep historical business_entries and their version snapshots intact.
CREATE TABLE business_entry_changes (
    entry_id TEXT PRIMARY KEY NOT NULL REFERENCES business_entries(id),
    salary_direction TEXT CHECK (salary_direction IN ('senderPlus', 'senderMinus')),
    withdrawn_at INTEGER,
    withdrawal_reason TEXT,
    CHECK (salary_direction IS NOT NULL OR withdrawn_at IS NOT NULL),
    CHECK ((withdrawn_at IS NULL AND withdrawal_reason IS NULL)
        OR (withdrawn_at IS NOT NULL AND withdrawal_reason IS NOT NULL
            AND length(trim(withdrawal_reason)) BETWEEN 1 AND 500))
);

-- The previous shift is the counterparty, not the commission recipient.
CREATE VIEW active_business_entries AS
SELECT b.*, CASE WHEN b.type='salaryTransfer' THEN b.source_shift_id
                 ELSE b.target_shift_id END AS review_shift_id
FROM business_entries b LEFT JOIN business_entry_changes c ON c.entry_id=b.id
WHERE c.withdrawn_at IS NULL;

-- One approval creates one immutable pair. Reset closes the pair, never just a leg.
CREATE TABLE salary_transfer_postings (
    entry_id TEXT NOT NULL REFERENCES business_entry_changes(entry_id),
    approval_version INTEGER NOT NULL CHECK (approval_version > 1),
    shop_id TEXT NOT NULL REFERENCES shops(id),
    date TEXT NOT NULL,
    sender_id TEXT NOT NULL REFERENCES users(id),
    peer_id TEXT NOT NULL REFERENCES users(id) CHECK (peer_id <> sender_id),
    sender_name TEXT NOT NULL,
    peer_name TEXT NOT NULL,
    sender_cents INTEGER NOT NULL CHECK (typeof(sender_cents)='integer'
        AND sender_cents BETWEEN -99999999999 AND 99999999999 AND sender_cents <> 0),
    approved_by TEXT NOT NULL REFERENCES users(id),
    approved_at INTEGER NOT NULL,
    reversed_by TEXT REFERENCES users(id),
    reversed_at INTEGER,
    CHECK ((reversed_by IS NULL) = (reversed_at IS NULL)),
    PRIMARY KEY (entry_id, approval_version)
);
CREATE UNIQUE INDEX salary_transfer_active ON salary_transfer_postings(entry_id) WHERE reversed_at IS NULL;
CREATE INDEX salary_transfer_day ON salary_transfer_postings(date, shop_id) WHERE reversed_at IS NULL;

-- Project both sides into the existing wage rollups. They cannot be individually
-- edited via the manual adjustments API. Both sides share the source business day.
CREATE VIEW wage_adjustments AS
SELECT id, shop_id, employee_id, emp_name_snapshot, date, month, type, nature,
       amount_cents, note, is_historical, legacy_locked, version, voided, voided_at,
       actor_id, created_at, updated_at, source_record_id
FROM adjustments
UNION ALL
SELECT 'salary_' || entry_id || '_' || approval_version || '_' || leg,
       shop_id, CASE leg WHEN 1 THEN sender_id ELSE peer_id END,
       CASE leg WHEN 1 THEN sender_name ELSE peer_name END,
       date, substr(date, 1, 7), '换号调薪',
       CASE WHEN sender_cents * leg > 0 THEN 'bonus' ELSE 'deduction' END,
       abs(sender_cents), '对方 · ' || CASE leg WHEN 1 THEN peer_name ELSE sender_name END,
       0, 0, approval_version, 0, NULL, approved_by, approved_at, approved_at, NULL
FROM salary_transfer_postings CROSS JOIN (SELECT 1 AS leg UNION ALL SELECT -1)
WHERE reversed_at IS NULL;
