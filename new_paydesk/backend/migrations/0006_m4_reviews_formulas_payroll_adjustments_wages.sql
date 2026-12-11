-- M4 data is physically isolated from the legacy payroll tables. Formula
-- expressions and per-shop calculation rows are frozen by the R2 service;
-- a new shift revision only clears is_latest on its previous snapshot rows.
-- Existing review/payroll/settlement tables receive indexes, never new columns.

CREATE TABLE IF NOT EXISTS formulas (
    id TEXT PRIMARY KEY,
    version INTEGER NOT NULL UNIQUE CHECK(typeof(version)='integer' AND version >= 1),
    name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 80),
    expr TEXT NOT NULL CHECK(length(expr) BETWEEN 1 AND 1000),
    note TEXT NOT NULL DEFAULT '' CHECK(length(note) <= 2000),
    status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','archived')),
    is_default INTEGER NOT NULL DEFAULT 0 CHECK(is_default IN (0,1)),
    parent_formula_id TEXT NULL REFERENCES formulas(id),
    created_by TEXT NULL REFERENCES users(id),
    created_at INTEGER NOT NULL,
    archived_at INTEGER NULL,
    CHECK(NOT (is_default = 1 AND status = 'archived'))
);

CREATE UNIQUE INDEX IF NOT EXISTS formulas_single_default ON formulas(is_default) WHERE is_default = 1;

INSERT OR IGNORE INTO formulas (
    id, version, name, expr, note, status, is_default,
    parent_formula_id, created_by, created_at, archived_at
) VALUES (
    'formula_v1', 1, '标准提成公式 v1',
    'ROUND((上下班 - 退款 + 转账 + 佣金 - 存款 - 成本 - 售后) * 提成比例 - 投流费, 2)',
    '系统内置默认公式（按班次与门店逐店核算、逐店扣减投流费）',
    'active', 1, NULL, NULL, unixepoch(), NULL
);

CREATE TABLE IF NOT EXISTS formula_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    formula_id TEXT NOT NULL REFERENCES formulas(id),
    action TEXT NOT NULL CHECK(action IN ('create','clone','set_default','archive')),
    actor_id TEXT NOT NULL REFERENCES users(id),
    reason TEXT NOT NULL,
    before_json TEXT NULL,
    after_json TEXT NOT NULL,
    created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS formula_events_formula_id ON formula_events(formula_id, id DESC);

CREATE TABLE IF NOT EXISTS payroll_shop_inputs (
    shift_id TEXT NOT NULL REFERENCES schedules(id),
    shop_id TEXT NOT NULL REFERENCES shops(id),
    rate_bp INTEGER NOT NULL CHECK(typeof(rate_bp)='integer' AND rate_bp BETWEEN 0 AND 10000),
    ad_cents INTEGER NOT NULL CHECK(typeof(ad_cents)='integer' AND ad_cents >= 0),
    formula_id TEXT NOT NULL REFERENCES formulas(id),
    version INTEGER NOT NULL DEFAULT 1 CHECK(typeof(version)='integer' AND version >= 1),
    actor_id TEXT NOT NULL REFERENCES users(id),
    updated_at INTEGER NOT NULL,
    PRIMARY KEY(shift_id, shop_id)
);

CREATE TABLE IF NOT EXISTS payroll_shop_snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shift_id TEXT NOT NULL REFERENCES schedules(id),
    shop_id TEXT NOT NULL REFERENCES shops(id),
    employee_id TEXT NOT NULL REFERENCES users(id),
    date TEXT NOT NULL,
    slot TEXT NOT NULL CHECK(slot IN ('morning','afternoon','evening','overnight')),
    revision INTEGER NOT NULL CHECK(typeof(revision)='integer' AND revision >= 1),
    is_latest INTEGER NOT NULL DEFAULT 1 CHECK(is_latest IN (0,1)),
    source_hash TEXT NOT NULL,
    shop_source_hash TEXT NOT NULL,
    input_version INTEGER NOT NULL CHECK(typeof(input_version)='integer' AND input_version >= 0),
    rate_bp INTEGER NOT NULL CHECK(typeof(rate_bp)='integer' AND rate_bp BETWEEN 0 AND 10000),
    ad_cents INTEGER NOT NULL CHECK(typeof(ad_cents)='integer' AND ad_cents >= 0),
    formula_id TEXT NOT NULL REFERENCES formulas(id),
    formula_version INTEGER NOT NULL CHECK(typeof(formula_version)='integer' AND formula_version >= 1),
    formula_expr_snapshot TEXT NOT NULL,
    commute_cents INTEGER NOT NULL,
    refund_cents INTEGER NOT NULL CHECK(refund_cents >= 0),
    transfer_cents INTEGER NOT NULL CHECK(transfer_cents >= 0),
    commission_cents INTEGER NOT NULL CHECK(commission_cents >= 0),
    deposit_cents INTEGER NOT NULL CHECK(deposit_cents >= 0),
    cost_cents INTEGER NOT NULL CHECK(cost_cents >= 0),
    after_sales_cents INTEGER NOT NULL CHECK(after_sales_cents >= 0),
    unrounded_yuan TEXT NOT NULL,
    amount_cents INTEGER NOT NULL,
    snapshot_json TEXT NOT NULL,
    actor_id TEXT NOT NULL REFERENCES users(id),
    reason TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    UNIQUE(shift_id, shop_id, revision)
);

CREATE INDEX IF NOT EXISTS payroll_shop_snapshots_shift_latest ON payroll_shop_snapshots(shift_id, is_latest, revision DESC);
CREATE INDEX IF NOT EXISTS payroll_shop_snapshots_emp_date_latest ON payroll_shop_snapshots(employee_id, date, is_latest);
CREATE INDEX IF NOT EXISTS payroll_shop_snapshots_shop_date_latest ON payroll_shop_snapshots(shop_id, date, is_latest);

CREATE TABLE IF NOT EXISTS adjustments (
    id TEXT PRIMARY KEY,
    shop_id TEXT NOT NULL REFERENCES shops(id),
    employee_id TEXT NOT NULL REFERENCES users(id),
    emp_name_snapshot TEXT NOT NULL,
    date TEXT NOT NULL,
    month TEXT NOT NULL CHECK(month = substr(date, 1, 7)),
    type TEXT NOT NULL CHECK(type IN ('客诉/问题扣款','全勤/绩效奖金','夜班/加班补贴','临时奖惩')),
    nature TEXT NOT NULL CHECK(nature IN ('bonus','deduction')),
    amount_cents INTEGER NOT NULL CHECK(typeof(amount_cents)='integer' AND amount_cents > 0),
    note TEXT NOT NULL DEFAULT '' CHECK(length(note) <= 2000),
    is_historical INTEGER NOT NULL DEFAULT 0 CHECK(is_historical IN (0,1)),
    legacy_locked INTEGER NOT NULL DEFAULT 0 CHECK(legacy_locked IN (0,1)),
    version INTEGER NOT NULL DEFAULT 1 CHECK(typeof(version)='integer' AND version >= 1),
    voided INTEGER NOT NULL DEFAULT 0 CHECK(voided IN (0,1)),
    voided_at INTEGER NULL,
    actor_id TEXT NOT NULL REFERENCES users(id),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS adjustment_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    adjustment_id TEXT NOT NULL REFERENCES adjustments(id),
    action TEXT NOT NULL CHECK(action IN ('create','update','void')),
    actor_id TEXT NOT NULL REFERENCES users(id),
    reason TEXT NOT NULL,
    before_json TEXT NULL,
    after_json TEXT NOT NULL,
    created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS adjustments_emp_month ON adjustments(employee_id, month, voided, date DESC, id);
CREATE INDEX IF NOT EXISTS adjustments_shop_month ON adjustments(shop_id, month, voided, date DESC, id);
CREATE INDEX IF NOT EXISTS adjustments_month_date ON adjustments(month, date DESC, id);
CREATE INDEX IF NOT EXISTS adjustment_events_adj_id ON adjustment_events(adjustment_id, id DESC);

CREATE INDEX IF NOT EXISTS review_events_entity_id ON review_events(entity_type, entity_id, id DESC);
CREATE INDEX IF NOT EXISTS payroll_events_kind_target ON payroll_events(kind, target_id, id DESC);
CREATE INDEX IF NOT EXISTS wage_statements_emp_month_rev ON wage_statements(employee_id, month, revision DESC);
CREATE INDEX IF NOT EXISTS wage_statements_month_emp ON wage_statements(month, employee_id, revision DESC);
CREATE INDEX IF NOT EXISTS wage_payments_statement_id ON wage_payments(statement_id, id DESC);
CREATE INDEX IF NOT EXISTS settlement_events_statement_id ON settlement_events(statement_id, id DESC);
CREATE INDEX IF NOT EXISTS wages_emp_month ON wages(employee_id, month);
