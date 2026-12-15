-- Existing totals and historical ledgers stay intact. Details are opt-in.
CREATE TABLE review_shop_amounts (
    shift_id TEXT NOT NULL, shop_id TEXT NOT NULL,
    start_shipped_cents INTEGER, start_traded_cents INTEGER,
    end_shipped_cents INTEGER, end_traded_cents INTEGER,
    PRIMARY KEY (shift_id, shop_id),
    FOREIGN KEY (shift_id, shop_id) REFERENCES review_shops(shift_id, shop_id) ON DELETE CASCADE
);
CREATE TABLE business_rejections (
    entry_id TEXT PRIMARY KEY REFERENCES business_entries(id) ON DELETE CASCADE,
    reason TEXT NOT NULL, rejected_at INTEGER NOT NULL, actor_id TEXT NOT NULL REFERENCES users(id)
);
CREATE TABLE schedule_notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    employee_id TEXT NOT NULL REFERENCES users(id),
    history_id INTEGER NOT NULL REFERENCES schedule_history(id),
    date TEXT NOT NULL, slot TEXT NOT NULL, shop_id TEXT NOT NULL, shop_name TEXT NOT NULL,
    kind TEXT NOT NULL CHECK(kind IN ('assigned','removed')),
    created_at INTEGER NOT NULL, read_at INTEGER,
    UNIQUE(history_id, employee_id, date, slot, shop_id, kind)
);
CREATE INDEX schedule_inbox ON schedule_notifications(employee_id,read_at,id);
CREATE TABLE linked_ledgers (
    daily_id INTEGER PRIMARY KEY REFERENCES finance_daily(id) ON DELETE CASCADE
);
CREATE INDEX business_target_shop_state ON business_entries(target_shift_id,shop_id,checked_status);
