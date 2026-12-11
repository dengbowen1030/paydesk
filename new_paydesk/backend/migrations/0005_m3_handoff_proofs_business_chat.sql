-- M3 lookup indexes only: retain existing tables, foreign keys, file metadata,
-- and UNIQUE constraints used by diagnostics, backup, and legacy readers.
-- Window membership and own-artifact access remain separate authorization paths.

CREATE INDEX work_entries_shop_employee_id ON work_entries(shop_id, employee_id, id DESC);
CREATE INDEX work_entries_entered_at ON work_entries(entered_at DESC, id DESC);

CREATE INDEX proof_files_context_hash ON proof_files(shift_id, shop_id, phase, uploader_id, content_hash);
CREATE INDEX proof_files_content_hash ON proof_files(content_hash);

CREATE INDEX proofs_submitter_submitted ON proofs(submitter_id, first_submitted_at DESC, id);
CREATE INDEX proofs_shop_submitted ON proofs(shop_id, first_submitted_at DESC, id);
CREATE INDEX proof_versions_proof_id ON proof_versions(proof_id, id DESC);

CREATE INDEX business_entries_source_shift ON business_entries(source_shift_id, first_submitted_at DESC, id);
CREATE INDEX business_entries_target_shift ON business_entries(target_shift_id, first_submitted_at DESC, id);
CREATE INDEX business_entries_submitter ON business_entries(submitter_id, first_submitted_at DESC, id);
CREATE INDEX business_entries_shop_submitted ON business_entries(shop_id, first_submitted_at DESC, id);
CREATE INDEX business_versions_entry_id ON business_versions(entry_id, id DESC);

CREATE INDEX chat_files_shop_uploader_hash ON chat_files(shop_id, uploader_id, content_hash);
CREATE INDEX chat_messages_date_id ON chat_messages(date, id DESC);
