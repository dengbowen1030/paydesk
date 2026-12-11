-- One business event per row. The ordered message cursor survives restarts;
-- only immutable proof file identifiers, never webhook credentials, are stored.
CREATE TABLE wecom_outbox (
    id TEXT PRIMARY KEY,
    event_key TEXT NOT NULL UNIQUE,
    kind TEXT NOT NULL CHECK (kind IN ('refund','daily_summary')),
    payload_json TEXT NOT NULL CHECK (json_valid(payload_json)),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','partial','failed')),
    attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 6),
    next_attempt_at INTEGER NOT NULL,
    message_index INTEGER NOT NULL DEFAULT 0 CHECK (message_index >= 0),
    last_error TEXT,
    created_at INTEGER NOT NULL,
    sent_at INTEGER
);
CREATE INDEX wecom_outbox_due ON wecom_outbox(status,next_attempt_at,created_at,id);
