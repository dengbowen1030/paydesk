-- Legacy baseline: schema extracted verbatim (indentation only) from portal initialize functions.
-- Includes the grab_seats.retired ALTER applied by the legacy initializer.
-- No business data or credentials are seeded.

-- Source: portal/server.py
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL COLLATE NOCASE,
  name TEXT NOT NULL, password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('boss','employee')),
  status TEXT NOT NULL CHECK(status IN ('pending','approved','rejected','disabled')),
  created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
  csrf TEXT NOT NULL, expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS shops (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive')),
  created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT, actor_id TEXT REFERENCES users(id),
  action TEXT NOT NULL, target_id TEXT NOT NULL, reason TEXT NOT NULL,
  before_json TEXT, after_json TEXT, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS login_attempts (
  username TEXT NOT NULL, ip TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS wages (
  id TEXT PRIMARY KEY, employee_id TEXT NOT NULL REFERENCES users(id),
  month TEXT NOT NULL, amount_cents INTEGER NOT NULL, details_json TEXT NOT NULL);

-- Source: portal/scheduling.py
CREATE TABLE IF NOT EXISTS schedules (
  id TEXT PRIMARY KEY, date TEXT NOT NULL, slot TEXT NOT NULL,
  employee_id TEXT NOT NULL REFERENCES users(id),
  shop_ids_json TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active',
  version INTEGER NOT NULL DEFAULT 1, work_started INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS one_employee_slot
  ON schedules(employee_id,date,slot) WHERE status='active';
CREATE TABLE IF NOT EXISTS schedule_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT, schedule_id TEXT NOT NULL REFERENCES schedules(id),
  actor_id TEXT NOT NULL REFERENCES users(id), action TEXT NOT NULL,
  reason TEXT NOT NULL, before_json TEXT, after_json TEXT NOT NULL, created_at INTEGER NOT NULL);

-- Source: portal/proofs.py
CREATE TABLE IF NOT EXISTS proof_files (
  id TEXT PRIMARY KEY, shift_id TEXT NOT NULL REFERENCES schedules(id),
  shop_id TEXT NOT NULL REFERENCES shops(id), phase TEXT NOT NULL,
  uploader_id TEXT NOT NULL REFERENCES users(id), content_hash TEXT NOT NULL,
  content_type TEXT NOT NULL, extension TEXT NOT NULL, size INTEGER NOT NULL,
  created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS proofs (
  id TEXT PRIMARY KEY, shift_id TEXT NOT NULL REFERENCES schedules(id),
  shop_id TEXT NOT NULL REFERENCES shops(id), phase TEXT NOT NULL,
  submitter_id TEXT NOT NULL REFERENCES users(id), main_file TEXT NOT NULL,
  extra_files TEXT NOT NULL, note TEXT NOT NULL, first_submitted_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL, version INTEGER NOT NULL,
  UNIQUE(shift_id,shop_id,phase));
CREATE TABLE IF NOT EXISTS proof_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT, proof_id TEXT NOT NULL REFERENCES proofs(id),
  actor_id TEXT NOT NULL REFERENCES users(id), reason TEXT NOT NULL,
  before_json TEXT, after_json TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS proof_requests (
  request_id TEXT PRIMARY KEY, actor_id TEXT NOT NULL REFERENCES users(id),
  payload_hash TEXT NOT NULL, response_json TEXT NOT NULL);

-- Source: portal/business.py
CREATE TABLE IF NOT EXISTS business_entries (
  id TEXT PRIMARY KEY, source_shift_id TEXT NOT NULL REFERENCES schedules(id),
  target_shift_id TEXT NOT NULL REFERENCES schedules(id), shop_id TEXT NOT NULL REFERENCES shops(id),
  submitter_id TEXT NOT NULL REFERENCES users(id), type TEXT NOT NULL, amount_cents INTEGER NOT NULL,
  occurred_at TEXT NOT NULL, files_json TEXT NOT NULL, note TEXT NOT NULL,
  first_submitted_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, version INTEGER NOT NULL,
  checked_status TEXT NOT NULL DEFAULT 'pending');
CREATE TABLE IF NOT EXISTS business_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT, entry_id TEXT NOT NULL REFERENCES business_entries(id),
  actor_id TEXT NOT NULL REFERENCES users(id), reason TEXT NOT NULL,
  before_json TEXT, after_json TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS business_requests (
  request_id TEXT PRIMARY KEY, actor_id TEXT NOT NULL REFERENCES users(id),
  payload_hash TEXT NOT NULL, response_json TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS business_attribution (
  entry_id TEXT PRIMARY KEY REFERENCES business_entries(id),mode TEXT NOT NULL,
  max_work_id INTEGER NOT NULL);

-- Source: portal/review.py
CREATE TABLE IF NOT EXISTS review_shops (
  shift_id TEXT NOT NULL REFERENCES schedules(id), shop_id TEXT NOT NULL REFERENCES shops(id),
  start_cents INTEGER, end_cents INTEGER, proof_versions_json TEXT NOT NULL,
  status TEXT NOT NULL, version INTEGER NOT NULL, updated_at INTEGER NOT NULL,
  actor_id TEXT NOT NULL REFERENCES users(id), PRIMARY KEY(shift_id,shop_id));
CREATE TABLE IF NOT EXISTS review_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, entity_type TEXT NOT NULL, entity_id TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES users(id), reason TEXT NOT NULL,
  before_json TEXT, after_json TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS review_requests (
  request_id TEXT PRIMARY KEY, actor_id TEXT NOT NULL REFERENCES users(id),
  payload_hash TEXT NOT NULL, response_json TEXT NOT NULL);

-- Source: portal/handoff.py
CREATE TABLE IF NOT EXISTS record_admins (
  user_id TEXT PRIMARY KEY REFERENCES users(id));
CREATE TABLE IF NOT EXISTS work_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shift_id TEXT NOT NULL REFERENCES schedules(id),
  shop_id TEXT NOT NULL REFERENCES shops(id),
  employee_id TEXT NOT NULL REFERENCES users(id),
  entered_at INTEGER NOT NULL,
  UNIQUE(shift_id,shop_id));

-- Source: portal/payroll.py
CREATE TABLE IF NOT EXISTS payroll_rates (
  employee_id TEXT PRIMARY KEY REFERENCES users(id), rate_bp INTEGER NOT NULL,
  version INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS payroll_defaults (
  slot TEXT PRIMARY KEY, ad_cents INTEGER NOT NULL, version INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS payroll_inputs (
  shift_id TEXT PRIMARY KEY REFERENCES schedules(id), rate_bp INTEGER NOT NULL, ad_cents INTEGER NOT NULL,
  version INTEGER NOT NULL, actor_id TEXT NOT NULL REFERENCES users(id), updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS payroll_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT, shift_id TEXT NOT NULL REFERENCES schedules(id),
  employee_id TEXT NOT NULL REFERENCES users(id), date TEXT NOT NULL, slot TEXT NOT NULL,
  revision INTEGER NOT NULL, source_hash TEXT NOT NULL, input_version INTEGER NOT NULL,
  amount_cents INTEGER NOT NULL, snapshot_json TEXT NOT NULL, actor_id TEXT NOT NULL REFERENCES users(id),
  reason TEXT NOT NULL, created_at INTEGER NOT NULL, UNIQUE(shift_id,revision));
CREATE TABLE IF NOT EXISTS payroll_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, target_id TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES users(id), reason TEXT NOT NULL,
  before_json TEXT, after_json TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS payroll_requests (
  request_id TEXT PRIMARY KEY, actor_id TEXT NOT NULL REFERENCES users(id), payload_hash TEXT NOT NULL,
  response_json TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS payroll_booking (
  shift_id TEXT PRIMARY KEY REFERENCES schedules(id),shop_id TEXT NOT NULL REFERENCES shops(id));

-- Source: portal/settlement.py
CREATE TABLE IF NOT EXISTS wage_statements (
  id INTEGER PRIMARY KEY AUTOINCREMENT, employee_id TEXT NOT NULL REFERENCES users(id),
  month TEXT NOT NULL, revision INTEGER NOT NULL, kind TEXT NOT NULL,
  base_statement_id INTEGER REFERENCES wage_statements(id), amount_cents INTEGER NOT NULL,
  target_total_cents INTEGER NOT NULL, source_hash TEXT NOT NULL, snapshot_json TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES users(id), reason TEXT NOT NULL, created_at INTEGER NOT NULL,
  published_at INTEGER, cancelled_at INTEGER, version INTEGER NOT NULL,
  UNIQUE(employee_id,month,revision));
CREATE UNIQUE INDEX IF NOT EXISTS one_pending_statement ON wage_statements(employee_id,month)
  WHERE published_at IS NULL AND cancelled_at IS NULL;
CREATE TABLE IF NOT EXISTS wage_payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT, statement_id INTEGER NOT NULL REFERENCES wage_statements(id),
  amount_cents INTEGER NOT NULL, paid_on TEXT NOT NULL, method TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES users(id), note TEXT NOT NULL, created_at INTEGER NOT NULL, voided_at INTEGER);
CREATE TABLE IF NOT EXISTS settlement_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, statement_id INTEGER NOT NULL REFERENCES wage_statements(id),
  action TEXT NOT NULL, actor_id TEXT NOT NULL REFERENCES users(id), reason TEXT NOT NULL,
  before_json TEXT, after_json TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS settlement_requests (
  request_id TEXT PRIMARY KEY, actor_id TEXT NOT NULL REFERENCES users(id),
  payload_hash TEXT NOT NULL, response_json TEXT NOT NULL);

-- Source: portal/grabbing.py
CREATE TABLE IF NOT EXISTS grab_plans (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, start_date TEXT NOT NULL, end_date TEXT NOT NULL,
  rounds_json TEXT NOT NULL, cells_json TEXT NOT NULL, version INTEGER NOT NULL,
  closed INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS grab_units (
  id INTEGER PRIMARY KEY AUTOINCREMENT, plan_id TEXT NOT NULL REFERENCES grab_plans(id),
  employee_id TEXT NOT NULL REFERENCES users(id), date TEXT NOT NULL, slot TEXT NOT NULL,
  round_number INTEGER NOT NULL, schedule_id TEXT NOT NULL REFERENCES schedules(id),
  shop_ids_json TEXT NOT NULL, created_at INTEGER NOT NULL,
  UNIQUE(plan_id,employee_id,date,slot));
CREATE TABLE IF NOT EXISTS grab_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, plan_id TEXT NOT NULL REFERENCES grab_plans(id),
  actor_id TEXT NOT NULL REFERENCES users(id), action TEXT NOT NULL, reason TEXT NOT NULL,
  before_json TEXT, after_json TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS grab_requests (
  request_id TEXT PRIMARY KEY, actor_id TEXT NOT NULL, payload_json TEXT NOT NULL, response_json TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS grab_seats (
  id INTEGER PRIMARY KEY AUTOINCREMENT, unit_id INTEGER NOT NULL REFERENCES grab_units(id),
  shop_id TEXT NOT NULL REFERENCES shops(id), schedule_id TEXT NOT NULL REFERENCES schedules(id),
  employee_id TEXT NOT NULL REFERENCES users(id), charge_quota INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS grab_migrations (name TEXT PRIMARY KEY);

-- Source: portal/grabbing.py
ALTER TABLE grab_seats ADD COLUMN retired INTEGER NOT NULL DEFAULT 0;

-- Source: portal/exchanges.py
CREATE TABLE IF NOT EXISTS shift_requests (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL, applicant_id TEXT NOT NULL REFERENCES users(id),
  recipient_id TEXT REFERENCES users(id), source_id TEXT NOT NULL REFERENCES schedules(id),
  target_id TEXT REFERENCES schedules(id), source_version INTEGER NOT NULL, target_version INTEGER,
  source_shops_json TEXT NOT NULL, target_shops_json TEXT NOT NULL, snapshot_json TEXT NOT NULL,
  status TEXT NOT NULL, reason TEXT NOT NULL, response_reason TEXT, version INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL, resolved_at INTEGER);
CREATE TABLE IF NOT EXISTS shift_request_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, request_id TEXT NOT NULL REFERENCES shift_requests(id),
  actor_id TEXT NOT NULL REFERENCES users(id), action TEXT NOT NULL, reason TEXT NOT NULL,
  details_json TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS shift_request_retries (
  request_key TEXT PRIMARY KEY, actor_id TEXT NOT NULL, payload_json TEXT NOT NULL, result_json TEXT NOT NULL);

-- Source: portal/chat.py
CREATE TABLE IF NOT EXISTS chat_files (
  id TEXT PRIMARY KEY, shop_id TEXT NOT NULL REFERENCES shops(id), uploader_id TEXT NOT NULL REFERENCES users(id),
  content_hash TEXT NOT NULL, content_type TEXT NOT NULL, extension TEXT NOT NULL, size INTEGER NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id TEXT NOT NULL REFERENCES shops(id),
  sender_id TEXT NOT NULL REFERENCES users(id), text TEXT NOT NULL, files_json TEXT NOT NULL,
  date TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS chat_shop_date ON chat_messages(shop_id,date,id);
CREATE TABLE IF NOT EXISTS chat_requests (
  request_id TEXT PRIMARY KEY, sender_id TEXT NOT NULL, digest TEXT NOT NULL, response_json TEXT NOT NULL);

-- Source: portal/finance.py
CREATE TABLE IF NOT EXISTS finance_daily (
  id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id TEXT NOT NULL REFERENCES shops(id), date TEXT NOT NULL,
  amounts_json TEXT NOT NULL, note TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
  voided INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL,
  UNIQUE(shop_id,date));
CREATE TABLE IF NOT EXISTS finance_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, daily_id INTEGER NOT NULL REFERENCES finance_daily(id),
  actor_id TEXT NOT NULL REFERENCES users(id), action TEXT NOT NULL, reason TEXT NOT NULL,
  before_json TEXT, after_json TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS finance_requests (
  request_id TEXT PRIMARY KEY, actor_id TEXT NOT NULL, digest TEXT NOT NULL, result_json TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS finance_month_fees (
  id INTEGER PRIMARY KEY AUTOINCREMENT,shop_id TEXT NOT NULL REFERENCES shops(id),month TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,version INTEGER NOT NULL,updated_at INTEGER NOT NULL,
  migration_json TEXT,UNIQUE(shop_id,month));
CREATE TABLE IF NOT EXISTS finance_fee_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,fee_id INTEGER NOT NULL REFERENCES finance_month_fees(id),
  actor_id TEXT NOT NULL REFERENCES users(id),reason TEXT NOT NULL,before_cents INTEGER,
  after_cents INTEGER NOT NULL,created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS finance_migrations (name TEXT PRIMARY KEY);

-- Source: portal/legacy.py
CREATE TABLE IF NOT EXISTS legacy_archives (
      digest TEXT PRIMARY KEY, name TEXT NOT NULL, data_json TEXT NOT NULL,
      report_json TEXT NOT NULL, actor_id TEXT NOT NULL REFERENCES users(id), created_at INTEGER NOT NULL);

-- Source: portal/history.py
CREATE TABLE IF NOT EXISTS history_imports (
  digest TEXT PRIMARY KEY REFERENCES legacy_archives(digest), actor_id TEXT NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL, counts_json TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS history_records (
  import_digest TEXT NOT NULL REFERENCES history_imports(digest),kind TEXT NOT NULL,ordinal INTEGER NOT NULL,
  legacy_id TEXT,date TEXT,employee_id TEXT,shop_id TEXT,source_json TEXT NOT NULL,
  calculated_cents INTEGER,calculation_json TEXT,
  PRIMARY KEY(import_digest,kind,ordinal));
CREATE INDEX IF NOT EXISTS history_by_date ON history_records(import_digest,date,kind);

-- Source: portal/account.py
CREATE TABLE IF NOT EXISTS account_profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id),email TEXT NOT NULL UNIQUE COLLATE NOCASE);
CREATE TABLE IF NOT EXISTS history_employee_accounts (
  import_digest TEXT NOT NULL REFERENCES history_imports(digest),legacy_employee_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id),created_at INTEGER NOT NULL,
  PRIMARY KEY(import_digest,legacy_employee_id));

-- Source: portal/history_roster.py
CREATE TABLE IF NOT EXISTS history_shop_links (
  import_digest TEXT NOT NULL REFERENCES history_imports(digest),legacy_shop_id TEXT NOT NULL,
  shop_id TEXT NOT NULL REFERENCES shops(id),PRIMARY KEY(import_digest,legacy_shop_id));
CREATE TABLE IF NOT EXISTS history_roster (
  id TEXT PRIMARY KEY,import_digest TEXT NOT NULL REFERENCES history_imports(digest),
  legacy_employee_id TEXT NOT NULL,user_id TEXT NOT NULL REFERENCES users(id),employee_name TEXT NOT NULL,
  date TEXT NOT NULL,slot TEXT NOT NULL,shop_ids_json TEXT NOT NULL,ordinals_json TEXT NOT NULL,
  wages_json TEXT NOT NULL,created_at INTEGER NOT NULL,
  UNIQUE(import_digest,legacy_employee_id,date,slot));
CREATE INDEX IF NOT EXISTS history_roster_dates ON history_roster(date,user_id);

-- Source: portal/manual_shifts.py
CREATE TABLE IF NOT EXISTS manual_shift_entries (
  id TEXT PRIMARY KEY,import_digest TEXT NOT NULL REFERENCES history_imports(digest),source_ordinal INTEGER,
  document_json TEXT NOT NULL,amount_cents INTEGER NOT NULL,calculation_json TEXT NOT NULL,
  version INTEGER NOT NULL,updated_at INTEGER NOT NULL,UNIQUE(import_digest,source_ordinal));
CREATE TABLE IF NOT EXISTS manual_shift_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,entry_id TEXT NOT NULL REFERENCES manual_shift_entries(id),
  actor_id TEXT NOT NULL REFERENCES users(id),reason TEXT NOT NULL,before_json TEXT,after_json TEXT NOT NULL,created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS manual_shift_requests (
  request_id TEXT PRIMARY KEY,actor_id TEXT NOT NULL,digest TEXT NOT NULL,result_json TEXT NOT NULL);
