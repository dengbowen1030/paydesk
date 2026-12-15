-- Preserve each original attendance row, its entry time and its ordering.
-- Absence of a proven checkout is represented by NULL, including legacy rows.
ALTER TABLE work_entries ADD COLUMN exited_at INTEGER
    CHECK (exited_at IS NULL OR exited_at >= entered_at);
