-- Run through app.core.migrate: it holds write_lock, disables FK enforcement
-- outside BEGIN IMMEDIATE, registers paydesk_normalize_name, and verifies all
-- foreign keys before committing. Never rename the original users table first:
-- child REFERENCES must continue pointing to users, not a temporary name.
CREATE TABLE users_m1 (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL CHECK(length(name) BETWEEN 2 AND 20),
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('manager','employee')),
    status TEXT NOT NULL CHECK(status IN ('pending','approved','rejected','disabled')),
    created_at INTEGER NOT NULL,
    rate_bp INTEGER NULL CHECK(rate_bp IS NULL OR
        (typeof(rate_bp)='integer' AND rate_bp BETWEEN 0 AND 10000)),
    version INTEGER NOT NULL DEFAULT 1 CHECK(typeof(version)='integer' AND version >= 1),
    CHECK(username = name),
    CHECK(role='employee' OR rate_bp IS NULL)
);

INSERT INTO users_m1 (id,username,name,password_hash,role,status,created_at,rate_bp,version)
SELECT u.id, paydesk_normalize_name(u.name), paydesk_normalize_name(u.name),
       u.password_hash, CASE u.role WHEN 'boss' THEN 'manager' ELSE u.role END,
       u.status,u.created_at,
       CASE WHEN u.role='employee' THEN r.rate_bp ELSE NULL END,1
FROM users u LEFT JOIN payroll_rates r ON r.employee_id=u.id;

DROP TABLE users;
ALTER TABLE users_m1 RENAME TO users;
CREATE INDEX users_role_status ON users(role,status);
CREATE INDEX sessions_user_id ON sessions(user_id);
CREATE INDEX login_attempts_identity_time ON login_attempts(username,ip,created_at);

-- Authentication identity and role changed: old sessions cannot cross this boundary.
DELETE FROM sessions;
DROP TABLE record_admins;
-- This table contains only the removed login identity; historical account links
-- remain in history_employee_accounts, and original audit rows remain untouched.
DROP TABLE account_profiles;
ALTER TABLE shops ADD COLUMN version INTEGER NOT NULL DEFAULT 1
    CHECK(typeof(version)='integer' AND version >= 1);

-- New singleton because legacy payroll_defaults only stores per-slot ad fees.
-- NULL means not yet configured; version 0 is the initial configuration token.
-- Keep the legacy tables intact for staged module migration and historical review.
CREATE TABLE payroll_settings (
    id INTEGER PRIMARY KEY CHECK(id=1),
    rate_bp INTEGER NULL CHECK(rate_bp IS NULL OR
        (typeof(rate_bp)='integer' AND rate_bp BETWEEN 0 AND 10000)),
    ad_morning_cents INTEGER NULL CHECK(ad_morning_cents IS NULL OR
        (typeof(ad_morning_cents)='integer' AND ad_morning_cents >= 0)),
    ad_afternoon_cents INTEGER NULL CHECK(ad_afternoon_cents IS NULL OR
        (typeof(ad_afternoon_cents)='integer' AND ad_afternoon_cents >= 0)),
    ad_evening_cents INTEGER NULL CHECK(ad_evening_cents IS NULL OR
        (typeof(ad_evening_cents)='integer' AND ad_evening_cents >= 0)),
    ad_overnight_cents INTEGER NULL CHECK(ad_overnight_cents IS NULL OR
        (typeof(ad_overnight_cents)='integer' AND ad_overnight_cents >= 0)),
    version INTEGER NOT NULL DEFAULT 0 CHECK(typeof(version)='integer' AND version >= 0),
    updated_by TEXT NULL REFERENCES users(id),
    updated_at INTEGER NOT NULL
);
INSERT INTO payroll_settings (
    id,rate_bp,ad_morning_cents,ad_afternoon_cents,ad_evening_cents,
    ad_overnight_cents,version,updated_by,updated_at
) VALUES (
    1,NULL,
    (SELECT ad_cents FROM payroll_defaults WHERE slot='morning'),
    (SELECT ad_cents FROM payroll_defaults WHERE slot='afternoon'),
    (SELECT ad_cents FROM payroll_defaults WHERE slot='evening'),
    (SELECT ad_cents FROM payroll_defaults WHERE slot='overnight'),
    0,NULL,unixepoch()
);

CREATE TABLE shop_settings (
    shop_id TEXT PRIMARY KEY REFERENCES shops(id),
    rate_bp INTEGER NULL CHECK(rate_bp IS NULL OR
        (typeof(rate_bp)='integer' AND rate_bp BETWEEN 0 AND 10000)),
    ad_morning_cents INTEGER NULL CHECK(ad_morning_cents IS NULL OR
        (typeof(ad_morning_cents)='integer' AND ad_morning_cents >= 0)),
    ad_afternoon_cents INTEGER NULL CHECK(ad_afternoon_cents IS NULL OR
        (typeof(ad_afternoon_cents)='integer' AND ad_afternoon_cents >= 0)),
    ad_evening_cents INTEGER NULL CHECK(ad_evening_cents IS NULL OR
        (typeof(ad_evening_cents)='integer' AND ad_evening_cents >= 0)),
    ad_overnight_cents INTEGER NULL CHECK(ad_overnight_cents IS NULL OR
        (typeof(ad_overnight_cents)='integer' AND ad_overnight_cents >= 0)),
    version INTEGER NOT NULL DEFAULT 0 CHECK(typeof(version)='integer' AND version >= 0),
    updated_by TEXT NULL REFERENCES users(id),
    updated_at INTEGER NOT NULL
);

CREATE TABLE audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_id TEXT NULL REFERENCES users(id),
    action TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    reason TEXT NULL,
    before_json TEXT NULL,
    after_json TEXT NULL,
    ip TEXT NULL,
    created_at INTEGER NOT NULL
);
CREATE INDEX audit_logs_actor_cursor ON audit_logs(actor_id,id DESC);
CREATE INDEX audit_logs_action_cursor ON audit_logs(action,id DESC);
CREATE INDEX audit_logs_target_cursor ON audit_logs(target_type,id DESC);
CREATE INDEX audit_logs_created_at ON audit_logs(created_at,id);

CREATE TABLE idempotency_keys (
    request_id TEXT NOT NULL,
    user_id TEXT NOT NULL REFERENCES users(id),
    endpoint TEXT NOT NULL,
    request_hash TEXT NOT NULL,
    response_status INTEGER NOT NULL CHECK(response_status BETWEEN 100 AND 599),
    response_json TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY(user_id,request_id)
);
CREATE INDEX idempotency_keys_created_at ON idempotency_keys(created_at);
