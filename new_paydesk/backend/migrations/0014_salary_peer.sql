-- New transfers select a person directly. Preserve the original shifts, versions
-- and any approved postings when upgrading older shift-based transfers.
ALTER TABLE business_entry_changes ADD COLUMN salary_peer_id TEXT REFERENCES users(id);

UPDATE business_entry_changes
SET salary_peer_id = (
    SELECT s.employee_id
    FROM business_entries b JOIN schedules s ON s.id = b.target_shift_id
    WHERE b.id = business_entry_changes.entry_id AND b.type = 'salaryTransfer'
)
WHERE salary_direction IS NOT NULL;
