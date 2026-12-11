-- M5 is additive. Original JSON bytes and previous record versions remain immutable.
CREATE TABLE m5_imports (
    id TEXT PRIMARY KEY,
    source_kind TEXT NOT NULL DEFAULT 'json' CHECK(source_kind IN ('json','manual')),
    raw_sha256 TEXT NULL,
    normalized_sha256 TEXT NOT NULL,
    name TEXT NOT NULL,
    original_path TEXT NULL,
    source_version INTEGER NULL CHECK(source_version BETWEEN 1 AND 6),
    normalized_json TEXT NOT NULL,
    preview_json TEXT NOT NULL,
    mappings_json TEXT NOT NULL DEFAULT '{}',
    reconciliation_json TEXT NULL,
    status TEXT NOT NULL CHECK(status IN ('prepared','committed','duplicate')),
    duplicate_of TEXT NULL REFERENCES m5_imports(id),
    version INTEGER NOT NULL DEFAULT 1 CHECK(version >= 1),
    actor_id TEXT NOT NULL REFERENCES users(id),
    created_at INTEGER NOT NULL,
    committed_at INTEGER NULL,
    CHECK((source_kind='json' AND raw_sha256 IS NOT NULL AND original_path IS NOT NULL AND source_version IS NOT NULL)
       OR (source_kind='manual' AND raw_sha256 IS NULL AND original_path IS NULL AND source_version IS NULL))
);
CREATE INDEX m5_imports_raw ON m5_imports(raw_sha256);
CREATE UNIQUE INDEX m5_imports_committed_normalized ON m5_imports(normalized_sha256) WHERE status='committed';

CREATE TABLE m5_legacy_records (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL CHECK(kind IN ('shifts','daily','adjustments','expenses','monthFees')),
    legacy_id TEXT NOT NULL,
    identity_key TEXT NOT NULL UNIQUE,
    business_key TEXT NOT NULL,
    content_hash TEXT NOT NULL,
    first_import_id TEXT NOT NULL REFERENCES m5_imports(id),
    last_import_id TEXT NOT NULL REFERENCES m5_imports(id),
    date TEXT NULL,
    employee_id TEXT NULL REFERENCES users(id),
    shop_id TEXT NULL REFERENCES shops(id),
    slot TEXT NULL,
    source_json TEXT NOT NULL,
    calculated_cents INTEGER NULL,
    calculation_json TEXT NOT NULL DEFAULT '{}',
    completion_state TEXT NOT NULL DEFAULT 'unknown' CHECK(completion_state IN ('unknown','incomplete','recorded')),
    target_id TEXT NULL,
    version INTEGER NOT NULL DEFAULT 1 CHECK(version >= 1),
    voided INTEGER NOT NULL DEFAULT 0 CHECK(voided IN (0,1)),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);
CREATE INDEX m5_legacy_records_business ON m5_legacy_records(kind,business_key);
CREATE INDEX m5_legacy_records_employee_date ON m5_legacy_records(employee_id,date,kind,voided);
CREATE INDEX m5_legacy_records_shop_date ON m5_legacy_records(shop_id,date,kind,voided);

CREATE TABLE m5_legacy_versions (
    record_id TEXT NOT NULL REFERENCES m5_legacy_records(id),
    version INTEGER NOT NULL CHECK(version >= 1),
    import_id TEXT NOT NULL REFERENCES m5_imports(id),
    source_json TEXT NOT NULL,
    calculated_cents INTEGER NULL,
    calculation_json TEXT NOT NULL,
    content_hash TEXT NOT NULL,
    actor_id TEXT NOT NULL REFERENCES users(id),
    reason TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY(record_id,version)
);
CREATE TABLE m5_legacy_links (
    kind TEXT NOT NULL CHECK(kind IN ('shops','employees','formulas')),
    legacy_id TEXT NOT NULL,
    target_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY(kind,legacy_id)
);

ALTER TABLE finance_daily ADD COLUMN refund_manual INTEGER NOT NULL DEFAULT 0 CHECK(refund_manual IN (0,1));
ALTER TABLE finance_daily ADD COLUMN transfer_manual INTEGER NOT NULL DEFAULT 0 CHECK(transfer_manual IN (0,1));
ALTER TABLE finance_daily ADD COLUMN is_historical INTEGER NOT NULL DEFAULT 0 CHECK(is_historical IN (0,1));
ALTER TABLE finance_daily ADD COLUMN legacy_locked INTEGER NOT NULL DEFAULT 0 CHECK(legacy_locked IN (0,1));
ALTER TABLE finance_daily ADD COLUMN source_record_id TEXT NULL REFERENCES m5_legacy_records(id);
CREATE UNIQUE INDEX finance_daily_source_record ON finance_daily(source_record_id) WHERE source_record_id IS NOT NULL;
ALTER TABLE finance_month_fees ADD COLUMN is_historical INTEGER NOT NULL DEFAULT 0 CHECK(is_historical IN (0,1));
ALTER TABLE finance_month_fees ADD COLUMN legacy_locked INTEGER NOT NULL DEFAULT 0 CHECK(legacy_locked IN (0,1));
ALTER TABLE finance_month_fees ADD COLUMN source_record_id TEXT NULL REFERENCES m5_legacy_records(id);
CREATE UNIQUE INDEX finance_month_fees_source_record ON finance_month_fees(source_record_id) WHERE source_record_id IS NOT NULL;
ALTER TABLE adjustments ADD COLUMN source_record_id TEXT NULL REFERENCES m5_legacy_records(id);
CREATE UNIQUE INDEX adjustments_source_record ON adjustments(source_record_id) WHERE source_record_id IS NOT NULL;

CREATE TABLE expenses (
    id TEXT PRIMARY KEY,
    shop_id TEXT NOT NULL REFERENCES shops(id),
    date TEXT NOT NULL,
    nature TEXT NOT NULL CHECK(nature IN ('income','expense')),
    type TEXT NOT NULL,
    amount_cents INTEGER NOT NULL CHECK(typeof(amount_cents)='integer' AND amount_cents > 0 AND amount_cents <= 9007199254740991),
    note TEXT NOT NULL DEFAULT '',
    version INTEGER NOT NULL DEFAULT 1 CHECK(version >= 1),
    voided INTEGER NOT NULL DEFAULT 0 CHECK(voided IN (0,1)),
    is_historical INTEGER NOT NULL DEFAULT 0 CHECK(is_historical IN (0,1)),
    legacy_locked INTEGER NOT NULL DEFAULT 0 CHECK(legacy_locked IN (0,1)),
    source_record_id TEXT NULL UNIQUE REFERENCES m5_legacy_records(id),
    actor_id TEXT NOT NULL REFERENCES users(id),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);
CREATE INDEX expenses_shop_date ON expenses(shop_id,date,voided);
CREATE TABLE expense_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    expense_id TEXT NOT NULL REFERENCES expenses(id),
    action TEXT NOT NULL,
    actor_id TEXT NOT NULL REFERENCES users(id),
    reason TEXT NOT NULL,
    before_json TEXT NULL,
    after_json TEXT NOT NULL,
    created_at INTEGER NOT NULL
);

CREATE TABLE backup_jobs (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL CHECK(kind IN ('snapshot','full')),
    trigger TEXT NOT NULL CHECK(trigger IN ('manual','scheduled')),
    status TEXT NOT NULL CHECK(status IN ('queued','running','succeeded','failed')),
    actor_id TEXT NULL REFERENCES users(id),
    created_at INTEGER NOT NULL,
    completed_at INTEGER NULL,
    snapshot_at INTEGER NULL,
    error TEXT NULL,
    manifest_json TEXT NULL,
    archive_path TEXT NULL,
    snapshot_path TEXT NULL,
    size_bytes INTEGER NOT NULL DEFAULT 0,
    offsite_status TEXT NOT NULL DEFAULT 'not_configured' CHECK(offsite_status IN ('not_configured','not_synced','running','succeeded','failed')),
    offsite_error TEXT NULL
);
CREATE INDEX backup_jobs_created ON backup_jobs(created_at DESC);
CREATE TABLE restore_previews (
    id TEXT PRIMARY KEY,
    staged_dir TEXT NOT NULL,
    manifest_json TEXT NOT NULL,
    report_json TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('validated','invalid','applied')),
    version INTEGER NOT NULL DEFAULT 1 CHECK(version >= 1),
    created_by TEXT NOT NULL REFERENCES users(id),
    created_at INTEGER NOT NULL,
    applied_at INTEGER NULL
);
