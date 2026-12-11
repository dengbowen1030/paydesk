-- M2 read paths: preserve all tables, data, foreign keys, and existing UNIQUE
-- constraints. In particular, one_employee_slot still guards active schedules,
-- and work_entries retains UNIQUE(shift_id, shop_id) for true check-in lookup.
-- Capacity/quota changes remain protected by write_lock + BEGIN IMMEDIATE;
-- these indexes bound the live-seat and request scans inside that transaction.

CREATE INDEX schedules_date_slot_status ON schedules(date, slot, status);
CREATE INDEX schedules_employee_date ON schedules(employee_id, date);

CREATE INDEX schedule_history_schedule_id ON schedule_history(schedule_id, id DESC);
CREATE INDEX schedule_history_created_at ON schedule_history(created_at DESC, id DESC);

CREATE INDEX work_entries_shop_id ON work_entries(shop_id, id DESC);

CREATE INDEX grab_plans_dates ON grab_plans(start_date DESC, end_date DESC);
CREATE INDEX grab_units_plan_round_employee ON grab_units(plan_id, round_number, employee_id);
CREATE INDEX grab_units_schedule_id ON grab_units(schedule_id);
CREATE INDEX grab_seats_unit_retired ON grab_seats(unit_id, retired);
CREATE INDEX grab_seats_schedule_shop_retired ON grab_seats(schedule_id, shop_id, retired);
CREATE INDEX grab_events_plan_id ON grab_events(plan_id, id DESC);

CREATE INDEX shift_requests_status_source ON shift_requests(status, source_id);
CREATE INDEX shift_requests_status_target ON shift_requests(status, target_id);
CREATE INDEX shift_requests_applicant_created_at ON shift_requests(applicant_id, created_at DESC);
CREATE INDEX shift_requests_recipient_created_at ON shift_requests(recipient_id, created_at DESC);
CREATE INDEX shift_requests_created_at ON shift_requests(created_at DESC, id DESC);
CREATE INDEX shift_request_events_request_id ON shift_request_events(request_id, id ASC);
