-- Only references are stored in SQLite. Secrets belong to this installation.
CREATE TABLE wecom_bots (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE CHECK(length(trim(name)) BETWEEN 1 AND 80),
    enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
    secret_ref TEXT NOT NULL
);

CREATE TABLE wecom_config (
    id INTEGER PRIMARY KEY CHECK(id=1),
    version INTEGER NOT NULL DEFAULT 0,
    summary_time TEXT,
    routes_json TEXT CHECK(routes_json IS NULL OR json_valid(routes_json))
);
INSERT INTO wecom_config(id) VALUES(1);

-- Preserve old delivery progress, payloads, insertion order and deduplication keys.
ALTER TABLE wecom_outbox RENAME TO wecom_previous;
CREATE TABLE wecom_outbox (
    id TEXT PRIMARY KEY,
    event_key TEXT NOT NULL UNIQUE,
    kind TEXT NOT NULL CHECK (kind IN ('refund','refund_update','daily_summary','salary_transfer','review_extras','alert','test')),
    payload_json TEXT NOT NULL CHECK (json_valid(payload_json)),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','partial','failed','cancelled')),
    attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 6),
    next_attempt_at INTEGER NOT NULL,
    message_index INTEGER NOT NULL DEFAULT 0 CHECK (message_index >= 0),
    last_error TEXT,
    created_at INTEGER NOT NULL,
    sent_at INTEGER,
    bot_id TEXT NOT NULL DEFAULT 'env',
    bot_name TEXT NOT NULL DEFAULT '环境机器人',
    secret_ref TEXT NOT NULL DEFAULT 'env',
    subject TEXT,
    retry_count INTEGER NOT NULL DEFAULT 0,
    in_flight INTEGER NOT NULL DEFAULT 0 CHECK(in_flight IN (0,1))
);
INSERT INTO wecom_outbox(id,event_key,kind,payload_json,status,attempts,next_attempt_at,
                         message_index,last_error,created_at,sent_at,subject)
SELECT id,event_key,kind,payload_json,status,attempts,next_attempt_at,
       message_index,last_error,created_at,sent_at,CASE WHEN kind='refund' THEN event_key END
FROM wecom_previous ORDER BY rowid;
DROP TABLE wecom_previous;
CREATE INDEX wecom_outbox_due ON wecom_outbox(status,next_attempt_at,created_at,id);
CREATE INDEX wecom_outbox_subject ON wecom_outbox(subject,status);
CREATE INDEX wecom_outbox_by_bot ON wecom_outbox(bot_id,created_at DESC);
CREATE INDEX wecom_outbox_created ON wecom_outbox(created_at DESC);
