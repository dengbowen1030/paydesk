"""Executable migration contracts; all databases and synthetic SQL use tmp_path."""
from __future__ import annotations

import sqlite3
import re
import subprocess
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from app.core.migrate import migrate


@pytest.fixture
def db(tmp_path):
    connection = sqlite3.connect(tmp_path / "migration.sqlite3", isolation_level=None)
    connection.execute("PRAGMA foreign_keys=ON")
    yield connection
    connection.close()


def insert_user(db, user_id="u1", name="张三", role="boss", username=None):
    db.execute(
        "INSERT INTO users(id,username,name,password_hash,role,status,created_at) "
        "VALUES (?,?,?,?,?,'approved',1)",
        (user_id, username or f"old-{user_id}", name, "salt:hash", role),
    )


def test_empty_database_migrates_all_versions_and_rerun_is_noop(db):
    assert migrate(db) == list(range(1, 17))
    assert db.execute("SELECT version FROM schema_migrations ORDER BY version").fetchall() == [(i,) for i in range(1, 17)]
    assert migrate(db) == []
    assert db.execute("PRAGMA foreign_key_check").fetchall() == []
    assert db.execute("PRAGMA foreign_keys").fetchone() == (1,)


def test_checkout_migration_preserves_unfinished_attendance_without_inventing_exit_times(db):
    migrate(db, target_version=10)
    seed_m2_referenced_rows(db, 10)
    existing = db.execute("SELECT * FROM work_entries ORDER BY id").fetchall()
    assert existing and migrate(db) == [11, 12, 13, 14, 15, 16]
    assert db.execute("SELECT * FROM work_entries ORDER BY id").fetchall() == [(*row, None) for row in existing]
    db.execute("UPDATE work_entries SET exited_at=entered_at+60")
    assert migrate(db) == []
    assert db.execute("SELECT exited_at FROM work_entries").fetchone() == (63,)
    assert db.execute("PRAGMA foreign_key_check").fetchall() == []


def test_salary_peer_migration_backfills_pending_and_withdrawn_transfers_only(db):
    migrate(db, target_version=13)
    seed_m2_referenced_rows(db, 13)
    db.executemany(
        """INSERT INTO business_entries VALUES (
           ?,'shift-b','shift-a','shop-a','employee-b',?,1300,'2026-12-11T14:00:00+08:00',
           '[]','',10,20,2,'pending')""",
        [("pending", "salaryTransfer"), ("withdrawn", "salaryTransfer"), ("refund", "refund")],
    )
    db.executemany(
        """INSERT INTO business_entry_changes(entry_id,salary_direction,withdrawn_at,withdrawal_reason)
           VALUES(?,?,?,?)""",
        [("pending", "senderPlus", None, None), ("withdrawn", "senderMinus", 20, "重复录入"),
         ("refund", None, 20, "金额错误")],
    )
    before = db.execute("SELECT * FROM business_entries ORDER BY id").fetchall()
    assert migrate(db, target_version=14) == [14]
    assert db.execute("SELECT * FROM business_entries ORDER BY id").fetchall() == before
    assert db.execute("SELECT * FROM business_entry_changes ORDER BY entry_id").fetchall() == [
        ("pending", "senderPlus", None, None, "employee-a"),
        ("refund", None, 20, "金额错误", None),
        ("withdrawn", "senderMinus", 20, "重复录入", "employee-a"),
    ]
    assert db.execute("SELECT id FROM active_business_entries").fetchall() == [("pending",)]
    assert db.execute("SELECT * FROM wage_adjustments").fetchall() == []
    with pytest.raises(sqlite3.IntegrityError):
        db.execute("UPDATE business_entry_changes SET salary_peer_id='missing' WHERE entry_id='pending'")
    assert migrate(db, target_version=14) == []


def test_review_extra_items_migrate_without_recounting_existing_extras(db):
    migrate(db, target_version=14)
    seed_m2_referenced_rows(db, 14)
    db.execute("""INSERT INTO review_shops VALUES ('shift-a','shop-a',75,250,'{}','pending',1,180,'manager')""")
    db.execute("INSERT INTO review_shop_amounts VALUES ('shift-a','shop-a',100,0,100,100,-25,50)")
    assert migrate(db) == [15, 16]
    assert db.execute("SELECT * FROM review_shop_amounts").fetchone() == (
        "shift-a", "shop-a", 100, 0, 100, 100, -25, 50, "[]", "[]")
    assert db.execute("SELECT start_cents,end_cents FROM review_shops").fetchone() == (75, 250)
    for column in ("start_extra_items_json", "end_extra_items_json"):
        with pytest.raises(sqlite3.IntegrityError):
            db.execute(f"UPDATE review_shop_amounts SET {column}=NULL")
    assert migrate(db) == []


def test_m55_preserves_chat_ids_drafts_and_sequence_without_publishing(db):
    migrate(db,target_version=7)
    insert_user(db,role='employee',username='张三')
    db.execute("INSERT INTO shops(id,name,created_at) VALUES('S','店',1)")
    db.execute("INSERT INTO chat_files VALUES('old-file','S','u1','hash','image/png','png',12,5)")
    db.execute("INSERT INTO chat_messages VALUES(9,'S','u1','旧消息','[\"old-file\"]','2026-12-01',6)")
    db.execute("INSERT INTO chat_messages VALUES(25,'S','u1','已删除','[]','2026-12-01',7)")
    db.execute('DELETE FROM chat_messages WHERE id=25')
    assert migrate(db, target_version=8)==[8]
    assert db.execute("SELECT conversation_id,shop_id,id,created_at FROM chat_messages").fetchone()==('shop:S','S',9,6)
    assert db.execute("SELECT id,conversation_id,extension,size,created_at FROM chat_files").fetchone()==('old-file','shop:S','png',12,5)
    assert db.execute("SELECT seq FROM sqlite_sequence WHERE name='chat_messages'").fetchone()==(25,)
    assert db.execute('SELECT COUNT(*) FROM schedule_public_weeks').fetchone()==(0,)
    db.execute("INSERT INTO shops(id,name,created_at) VALUES('T','新店',1)")
    assert db.execute("SELECT id FROM chat_conversations WHERE shop_id='T'").fetchone()==('shop:T',)
    assert db.execute('PRAGMA foreign_key_check').fetchall()==[]


def test_baseline_contains_all_legacy_tables_indexes_and_added_column(db):
    assert migrate(db, target_version=1) == [1]
    expected = set("""users sessions shops audit login_attempts wages schedules schedule_history
        proof_files proofs proof_versions proof_requests business_entries business_versions business_requests
        business_attribution review_shops review_events review_requests record_admins work_entries
        payroll_rates payroll_defaults payroll_inputs payroll_snapshots payroll_events payroll_requests payroll_booking
        wage_statements wage_payments settlement_events settlement_requests grab_plans grab_units grab_events
        grab_requests grab_seats grab_migrations shift_requests shift_request_events shift_request_retries
        chat_files chat_messages chat_requests finance_daily finance_events finance_requests finance_month_fees
        finance_fee_events finance_migrations legacy_archives history_imports history_records account_profiles
        history_employee_accounts history_shop_links history_roster manual_shift_entries manual_shift_events
        manual_shift_requests""".split())
    actual = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    assert actual - {"schema_migrations", "sqlite_sequence"} == expected
    assert "retired" in {row[1] for row in db.execute("PRAGMA table_info(grab_seats)")}
    indexes = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='index'")}
    assert {"one_employee_slot", "one_pending_statement", "chat_shop_date", "history_by_date", "history_roster_dates"} <= indexes


def test_baseline_schema_matches_real_legacy_initializer(db, tmp_path):
    """Catch missing columns, constraints, FK actions, or partial-index predicates."""
    legacy_path = tmp_path / "legacy.sqlite3"
    # Separate interpreter keeps the harness's flat module names out of API imports.
    subprocess.run(
        [sys.executable, "-c", "import sys; from legacy_harness.server import initialize; initialize(sys.argv[1])", str(legacy_path)],
        cwd=Path(__file__).resolve().parents[2], check=True, capture_output=True,
    )
    migrate(db, target_version=1)
    legacy_db = sqlite3.connect(legacy_path)
    try:
        def objects(connection):
            return {
                (kind, name, table, re.sub(r"\s+", " ", sql or "").strip())
                for kind, name, table, sql in connection.execute("SELECT type,name,tbl_name,sql FROM sqlite_master")
                if table != "schema_migrations"
            }
        # sqlite_master includes CHECK, UNIQUE, index expressions and WHERE clauses.
        assert objects(db) == objects(legacy_db)
        for (table,) in legacy_db.execute("SELECT name FROM sqlite_master WHERE type='table'"):
            for pragma in ["table_info", "foreign_key_list", "index_list"]:
                assert db.execute(f'PRAGMA {pragma}("{table}")').fetchall() == legacy_db.execute(f'PRAGMA {pragma}("{table}")').fetchall()
        for (index,) in legacy_db.execute("SELECT name FROM sqlite_master WHERE type='index'"):
            assert db.execute(f'PRAGMA index_info("{index}")').fetchall() == legacy_db.execute(f'PRAGMA index_info("{index}")').fetchall()
    finally:
        legacy_db.close()


def test_system_audit_event_can_record_no_request_ip(db):
    migrate(db)
    db.execute("INSERT INTO audit_logs(action,target_type,target_id,ip,created_at) VALUES ('migration','system','1',NULL,1)")
    assert db.execute("SELECT actor_id,ip FROM audit_logs").fetchone() == (None, None)


def test_boss_and_names_migrate_without_breaking_referenced_history(db):
    migrate(db, target_version=1)
    insert_user(db, name="　Ａ张三　")
    insert_user(db, "u2", "李四", "employee")
    db.execute("INSERT INTO shops VALUES ('s1','第一店','','active',1)")
    db.execute("INSERT INTO wages VALUES ('w1','u2','2026-11',12345,'{}')")
    db.execute("INSERT INTO audit(actor_id,action,target_id,reason,created_at) VALUES ('u1','create','u2','初始化',1)")
    db.execute("INSERT INTO sessions VALUES ('token','u1','csrf',9999999999)")
    db.execute("INSERT INTO record_admins VALUES ('u2')")
    db.execute("INSERT INTO account_profiles VALUES ('u2','retired@example.invalid')")
    db.execute("INSERT INTO payroll_rates VALUES ('u2',7000,3,1)")
    db.execute("INSERT INTO payroll_defaults VALUES ('morning',2000,4,1)")
    assert migrate(db, target_version=2) == [2]
    assert db.execute("SELECT username,name,role,rate_bp,version FROM users WHERE id='u1'").fetchone() == ("A张三", "A张三", "manager", None, 1)
    assert db.execute("SELECT role,rate_bp FROM users WHERE id='u2'").fetchone() == ("employee", 7000)
    assert db.execute("SELECT employee_id,amount_cents FROM wages").fetchone() == ("u2", 12345)
    assert db.execute("SELECT actor_id FROM audit").fetchone() == ("u1",)
    assert db.execute("SELECT * FROM sessions").fetchall() == []
    assert db.execute("SELECT version FROM shops").fetchone() == (1,)
    assert db.execute("SELECT rate_bp,ad_morning_cents,ad_evening_cents,version FROM payroll_settings").fetchone() == (None, 2000, None, 0)
    assert db.execute("SELECT name FROM sqlite_master WHERE name IN ('record_admins','account_profiles')").fetchall() == []
    assert db.execute("PRAGMA foreign_key_check").fetchall() == []
    with pytest.raises(sqlite3.IntegrityError):
        db.execute("UPDATE users SET role='boss' WHERE id='u1'")
    with pytest.raises(sqlite3.IntegrityError):
        db.execute("UPDATE users SET username='different' WHERE id='u1'")


@pytest.mark.parametrize("name", ["单", "张 三", "张\t三", "张" * 21])
def test_invalid_legacy_name_aborts_second_migration_without_data_loss(db, name):
    migrate(db, target_version=1)
    insert_user(db, name=name)
    with pytest.raises((ValueError, sqlite3.DatabaseError)):
        migrate(db)
    assert db.execute("SELECT name,role FROM users").fetchone() == (name, "boss")
    assert db.execute("SELECT version FROM schema_migrations").fetchall() == [(1,)]
    assert db.execute("PRAGMA foreign_keys").fetchone() == (1,)


def test_normalized_name_collision_aborts_without_assigning_an_arbitrary_suffix(db):
    migrate(db, target_version=1)
    insert_user(db, "u1", "Ａ张")
    insert_user(db, "u2", "A张")
    with pytest.raises(sqlite3.IntegrityError):
        migrate(db)
    assert db.execute("SELECT COUNT(*) FROM users WHERE role='boss'").fetchone() == (2,)
    assert db.execute("SELECT version FROM schema_migrations").fetchall() == [(1,)]


def test_failed_sql_rolls_back_schema_data_and_version_then_can_retry(db, tmp_path):
    sql_dir = tmp_path / "sql"
    sql_dir.mkdir()
    script = sql_dir / "0001_example.sql"
    script.write_text("CREATE TABLE sample (id INTEGER); INSERT INTO sample VALUES (1); INVALID SQL;", encoding="utf-8")
    with pytest.raises(sqlite3.DatabaseError):
        migrate(db, sql_dir)
    assert db.execute("SELECT name FROM sqlite_master WHERE name='sample'").fetchall() == []
    assert db.execute("SELECT version FROM schema_migrations").fetchall() == []
    assert db.execute("PRAGMA foreign_keys").fetchone() == (1,)
    script.write_text("CREATE TABLE sample (id INTEGER); INSERT INTO sample VALUES (1);", encoding="utf-8")
    assert migrate(db, sql_dir) == [1]
    assert db.execute("SELECT * FROM sample").fetchall() == [(1,)]


def test_foreign_key_violation_rolls_back_migration(db, tmp_path):
    sql_dir = tmp_path / "sql"
    sql_dir.mkdir()
    (sql_dir / "0001_invalid_fk.sql").write_text(
        "CREATE TABLE parent(id INTEGER PRIMARY KEY);"
        "CREATE TABLE child(parent_id INTEGER REFERENCES parent(id));"
        "INSERT INTO child VALUES (42);", encoding="utf-8",
    )
    with pytest.raises(sqlite3.IntegrityError):
        migrate(db, sql_dir)
    assert db.execute("SELECT name FROM sqlite_master WHERE name='child'").fetchall() == []
    assert db.execute("SELECT version FROM schema_migrations").fetchall() == []
    assert db.execute("PRAGMA foreign_keys").fetchone() == (1,)


def test_migration_cannot_commit_callers_pending_transaction(db):
    db.execute("CREATE TABLE unrelated(id INTEGER)")
    db.execute("BEGIN")
    db.execute("INSERT INTO unrelated VALUES (1)")
    with pytest.raises(ValueError, match="transaction"):
        migrate(db)
    assert db.in_transaction
    db.rollback()
    assert db.execute("SELECT * FROM unrelated").fetchall() == []


def test_integer_units_and_per_user_idempotency_key_constraints(db):
    migrate(db)
    insert_user(db, "u1", role="manager", username="张三")
    insert_user(db, "u2", "李四", role="employee", username="李四")
    db.execute("INSERT INTO shops(id,name,status,created_at) VALUES ('s1','第一店','active',1)")
    db.execute("INSERT INTO shop_settings(shop_id,updated_at) VALUES ('s1',1)")
    assert db.execute("SELECT rate_bp,ad_morning_cents,version FROM shop_settings").fetchone() == (None, None, 0)
    for sql in [
        "UPDATE users SET rate_bp=1.5 WHERE id='u2'",
        "UPDATE users SET rate_bp=10001 WHERE id='u2'",
        "UPDATE users SET rate_bp=7000 WHERE id='u1'",
        "UPDATE shop_settings SET ad_morning_cents=-1",
        "UPDATE payroll_settings SET ad_morning_cents=0.5",
    ]:
        with pytest.raises(sqlite3.IntegrityError):
            db.execute(sql)
    for user_id in ["u1", "u2"]:
        db.execute("INSERT INTO idempotency_keys VALUES ('request',?,'/endpoint','hash',200,'{}',1)", (user_id,))
    with pytest.raises(sqlite3.IntegrityError):
        db.execute("INSERT INTO idempotency_keys VALUES ('request','u1','/other','hash',200,'{}',1)")


# The task card specifies both the key order and ASC/DESC direction. Checking
# SQLite's installed index metadata catches missing/misordered migration indexes.
M2_INDEXES = [
    ("schedules", "schedules_date_slot_status", [("date", 0), ("slot", 0), ("status", 0)]),
    ("schedules", "schedules_employee_date", [("employee_id", 0), ("date", 0)]),
    ("schedule_history", "schedule_history_schedule_id", [("schedule_id", 0), ("id", 1)]),
    ("schedule_history", "schedule_history_created_at", [("created_at", 1), ("id", 1)]),
    ("work_entries", "work_entries_shop_id", [("shop_id", 0), ("id", 1)]),
    ("grab_plans", "grab_plans_dates", [("start_date", 1), ("end_date", 1)]),
    ("grab_units", "grab_units_plan_round_employee", [("plan_id", 0), ("round_number", 0), ("employee_id", 0)]),
    ("grab_units", "grab_units_schedule_id", [("schedule_id", 0)]),
    ("grab_seats", "grab_seats_unit_retired", [("unit_id", 0), ("retired", 0)]),
    ("grab_seats", "grab_seats_schedule_shop_retired", [("schedule_id", 0), ("shop_id", 0), ("retired", 0)]),
    ("grab_events", "grab_events_plan_id", [("plan_id", 0), ("id", 1)]),
    ("shift_requests", "shift_requests_status_source", [("status", 0), ("source_id", 0)]),
    ("shift_requests", "shift_requests_status_target", [("status", 0), ("target_id", 0)]),
    ("shift_requests", "shift_requests_applicant_created_at", [("applicant_id", 0), ("created_at", 1)]),
    ("shift_requests", "shift_requests_recipient_created_at", [("recipient_id", 0), ("created_at", 1)]),
    ("shift_requests", "shift_requests_created_at", [("created_at", 1), ("id", 1)]),
    ("shift_request_events", "shift_request_events_request_id", [("request_id", 0), ("id", 0)]),
]


@pytest.mark.parametrize("table,index,keys", M2_INDEXES, ids=[item[1] for item in M2_INDEXES])
def test_m2_query_indexes_have_required_columns_and_sort_order(db, table, index, keys):
    migrate(db)
    assert index in {row[1] for row in db.execute(f'PRAGMA index_list("{table}")')}
    installed_keys = [
        (row[2], row[3])
        for row in db.execute(f'PRAGMA index_xinfo("{index}")')
        if row[5] == 1
    ]
    assert installed_keys == keys


def seed_m2_referenced_rows(db, starting_version):
    """Exercise every indexed table using real FK-linked legacy/M1 records."""
    insert_user(db, "manager", "店长甲", "boss" if starting_version == 1 else "manager", "店长甲")
    insert_user(db, "employee-a", "员工甲", "employee", "员工甲")
    insert_user(db, "employee-b", "员工乙", "employee", "员工乙")
    db.execute("INSERT INTO shops(id,name,status,created_at) VALUES ('shop-a','第一店','active',1)")
    db.executemany(
        "INSERT INTO schedules(id,date,slot,employee_id,shop_ids_json,status,version,work_started,created_at,updated_at) "
        "VALUES (?,?,?,?,?,'active',4,0,1,2)",
        [
            ("shift-a", "2026-12-10", "morning", "employee-a", '["shop-a"]'),
            ("shift-b", "2026-12-11", "afternoon", "employee-b", '["shop-a"]'),
        ],
    )
    db.execute(
        "INSERT INTO schedule_history(schedule_id,actor_id,action,reason,before_json,after_json,created_at) "
        "VALUES ('shift-a','manager','update','调整排班','{}','{}',2)"
    )
    db.execute(
        "INSERT INTO work_entries(shift_id,shop_id,employee_id,entered_at) "
        "VALUES ('shift-a','shop-a','employee-a',3)"
    )
    db.execute(
        "INSERT INTO grab_plans(id,name,start_date,end_date,rounds_json,cells_json,version,closed,created_at) "
        "VALUES ('plan-a','十二月计划','2026-12-10','2026-12-11','[]','[]',2,0,1)"
    )
    db.execute(
        "INSERT INTO grab_units(id,plan_id,employee_id,date,slot,round_number,schedule_id,shop_ids_json,created_at) "
        "VALUES (7,'plan-a','employee-a','2026-12-10','morning',2,'shift-a','[\"shop-a\"]',2)"
    )
    db.executemany(
        "INSERT INTO grab_seats(unit_id,shop_id,schedule_id,employee_id,charge_quota,retired) "
        "VALUES (7,'shop-a','shift-a','employee-a',?,?)",
        [(1, 0), (0, 1)],
    )
    db.execute(
        "INSERT INTO grab_events(plan_id,actor_id,action,reason,before_json,after_json,created_at) "
        "VALUES ('plan-a','employee-a','claim','抢班',NULL,'{}',2)"
    )
    db.execute(
        "INSERT INTO shift_requests(id,kind,applicant_id,recipient_id,source_id,target_id,source_version,target_version,"
        "source_shops_json,target_shops_json,snapshot_json,status,reason,response_reason,version,created_at,resolved_at) "
        "VALUES ('request-a','swap','employee-a','employee-b','shift-a','shift-b',4,4,"
        "'[\"shop-a\"]','[\"shop-a\"]','{}','pending','申请换班',NULL,1,3,NULL)"
    )
    db.execute(
        "INSERT INTO shift_request_events(request_id,actor_id,action,reason,details_json,created_at) "
        "VALUES ('request-a','employee-a','create','申请换班','{}',3)"
    )


@pytest.mark.parametrize("starting_version,applied", [(1, [2, 3]), (2, [3])])
def test_m2_upgrade_preserves_related_data_and_existing_constraints(db, starting_version, applied):
    assert migrate(db, target_version=starting_version) == list(range(1, starting_version + 1))
    seed_m2_referenced_rows(db, starting_version)
    tables = {table for table, _, _ in M2_INDEXES}
    before = {table: db.execute(f'SELECT * FROM "{table}" ORDER BY id').fetchall() for table in tables}
    table_definitions = {
        table: db.execute("SELECT sql FROM sqlite_master WHERE type='table' AND name=?", (table,)).fetchone()
        for table in tables
    }

    assert migrate(db, target_version=3) == applied
    assert migrate(db, target_version=3) == []
    for table in tables:
        assert db.execute(f'SELECT * FROM "{table}" ORDER BY id').fetchall() == before[table]
        assert db.execute("SELECT sql FROM sqlite_master WHERE type='table' AND name=?", (table,)).fetchone() == table_definitions[table]
    assert db.execute("PRAGMA foreign_key_check").fetchall() == []
    assert db.execute("PRAGMA foreign_keys").fetchone() == (1,)
    # The indexes complement, rather than replace, original consistency guards.
    with pytest.raises(sqlite3.IntegrityError, match="UNIQUE"):
        db.execute(
            "INSERT INTO schedules(id,date,slot,employee_id,shop_ids_json,created_at,updated_at) "
            "VALUES ('duplicate','2026-12-10','morning','employee-a','[]',4,4)"
        )
    with pytest.raises(sqlite3.IntegrityError, match="UNIQUE"):
        db.execute(
            "INSERT INTO work_entries(shift_id,shop_id,employee_id,entered_at) "
            "VALUES ('shift-a','shop-a','employee-a',4)"
        )


def test_seat_round_migration_backfills_and_freezes_legacy_insert_round(db):
    migrate(db, target_version=3)
    seed_m2_referenced_rows(db, 3)
    previous = db.execute('SELECT * FROM grab_seats ORDER BY id').fetchall()
    assert migrate(db, target_version=6) == [4, 5, 6]
    assert migrate(db, target_version=6) == []
    upgraded = db.execute('SELECT * FROM grab_seats ORDER BY id').fetchall()
    assert [row[:-1] for row in upgraded] == previous
    assert [row[-1] for row in upgraded] == [2, 2]
    # The old domain INSERT still works and freezes the unit round at insertion.
    db.execute("INSERT INTO grab_seats(unit_id,shop_id,schedule_id,employee_id) VALUES (7,'shop-a','shift-a','employee-a')")
    db.execute('UPDATE grab_units SET round_number=3 WHERE id=7')
    assert db.execute('SELECT claim_round_number FROM grab_seats ORDER BY id').fetchall() == [(2,), (2,), (2,)]
    db.execute("INSERT INTO grab_seats(unit_id,shop_id,schedule_id,employee_id,claim_round_number) VALUES (7,'shop-a','shift-a','employee-a',1)")
    assert db.execute('SELECT claim_round_number FROM grab_seats ORDER BY id DESC LIMIT 1').fetchone() == (1,)
    assert db.execute('PRAGMA foreign_key_check').fetchall() == []
    for invalid in (0, 4, 1.5):
        with pytest.raises(sqlite3.IntegrityError):
            db.execute("INSERT INTO grab_seats(unit_id,shop_id,schedule_id,employee_id,claim_round_number) VALUES (7,'shop-a','shift-a','employee-a',?)", (invalid,))


M3_INDEXES = [
    ("work_entries", "work_entries_shop_employee_id", [("shop_id", 0), ("employee_id", 0), ("id", 1)]),
    ("work_entries", "work_entries_entered_at", [("entered_at", 1), ("id", 1)]),
    ("proof_files", "proof_files_context_hash", [("shift_id", 0), ("shop_id", 0), ("phase", 0), ("uploader_id", 0), ("content_hash", 0)]),
    ("proof_files", "proof_files_content_hash", [("content_hash", 0)]),
    ("proofs", "proofs_submitter_submitted", [("submitter_id", 0), ("first_submitted_at", 1), ("id", 0)]),
    ("proofs", "proofs_shop_submitted", [("shop_id", 0), ("first_submitted_at", 1), ("id", 0)]),
    ("proof_versions", "proof_versions_proof_id", [("proof_id", 0), ("id", 1)]),
    ("business_entries", "business_entries_source_shift", [("source_shift_id", 0), ("first_submitted_at", 1), ("id", 0)]),
    ("business_entries", "business_entries_target_shift", [("target_shift_id", 0), ("first_submitted_at", 1), ("id", 0)]),
    ("business_entries", "business_entries_submitter", [("submitter_id", 0), ("first_submitted_at", 1), ("id", 0)]),
    ("business_entries", "business_entries_shop_submitted", [("shop_id", 0), ("first_submitted_at", 1), ("id", 0)]),
    ("business_versions", "business_versions_entry_id", [("entry_id", 0), ("id", 1)]),
    ("chat_files", "chat_files_shop_uploader_hash", [("shop_id", 0), ("uploader_id", 0), ("content_hash", 0)]),
    ("chat_messages", "chat_messages_date_id", [("date", 0), ("id", 1)]),
]


@pytest.mark.parametrize("table,index,keys", M3_INDEXES, ids=[item[1] for item in M3_INDEXES])
def test_m3_query_indexes_have_required_columns_and_sort_order(db, table, index, keys):
    migrate(db)
    assert index in {row[1] for row in db.execute(f'PRAGMA index_list("{table}")')}
    assert [
        (row[2], row[3]) for row in db.execute(f'PRAGMA index_xinfo("{index}")') if row[5] == 1
    ] == keys


def seed_m3_referenced_rows(db, starting_version):
    seed_m2_referenced_rows(db, starting_version)
    db.execute(
        "INSERT INTO proof_files VALUES ('proof-file','shift-a','shop-a','start',"
        "'employee-a',?,'image/png','png',123,3)", ("a" * 64,),
    )
    db.execute(
        "INSERT INTO proofs VALUES ('proof-a','shift-a','shop-a','start','employee-a',"
        "'proof-file','[]','上班凭证',3,3,1)"
    )
    db.execute(
        "INSERT INTO proof_versions(proof_id,actor_id,reason,before_json,after_json,created_at) "
        "VALUES ('proof-a','employee-a','首次提交',NULL,'{}',3)"
    )
    db.execute(
        "INSERT INTO business_entries VALUES ('business-entry-a','shift-a','shift-b','shop-a',"
        "'employee-a','refund',12345,'2026-12-10T06:30:00+08:00','[\"proof-file\"]',"
        "'原班代录并归属另一员工',3,3,1,'pending')"
    )
    db.execute("INSERT INTO business_attribution VALUES ('business-entry-a','window',1)")
    db.execute(
        "INSERT INTO business_versions(entry_id,actor_id,reason,before_json,after_json,created_at) "
        "VALUES ('business-entry-a','employee-a','首次提交',NULL,'{}',3)"
    )
    db.execute(
        "INSERT INTO chat_files VALUES ('chat-file','shop-a','employee-a',?,'image/webp','webp',456,3)",
        ("b" * 64,),
    )
    db.execute(
        "INSERT INTO chat_messages(shop_id,sender_id,text,files_json,date,created_at) "
        "VALUES ('shop-a','employee-a','分店业务交接','[\"chat-file\"]','2026-12-10',3)"
    )


@pytest.mark.parametrize("starting_version", [1, 2, 3, 4])
def test_m3_upgrade_preserves_related_data_and_table_definitions(db, starting_version):
    assert migrate(db, target_version=starting_version) == list(range(1, starting_version + 1))
    seed_m3_referenced_rows(db, starting_version)
    tables = {table for table, _, _ in M3_INDEXES} | {"business_attribution", "schedules"}
    before = {table: db.execute(f'SELECT * FROM "{table}" ORDER BY rowid').fetchall() for table in tables}
    definitions = {
        table: db.execute("SELECT sql FROM sqlite_master WHERE type='table' AND name=?", (table,)).fetchone()
        for table in tables
    }
    assert migrate(db, target_version=6) == list(range(starting_version + 1, 7))
    assert migrate(db, target_version=6) == []
    for table in tables:
        assert db.execute(f'SELECT * FROM "{table}" ORDER BY rowid').fetchall() == before[table]
        assert db.execute("SELECT sql FROM sqlite_master WHERE type='table' AND name=?", (table,)).fetchone() == definitions[table]
    assert db.execute("PRAGMA foreign_key_check").fetchall() == []
    assert db.execute("PRAGMA foreign_keys").fetchone() == (1,)
    indexes = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='index'")}
    assert {index for _, index, _ in M3_INDEXES} <= indexes


M4_TABLES = {
    "formulas", "formula_events", "payroll_shop_inputs", "payroll_shop_snapshots",
    "adjustments", "adjustment_events",
}
M4_INDEXES = [
    ("formulas", "formulas_single_default", [("is_default", 0)]),
    ("formula_events", "formula_events_formula_id", [("formula_id", 0), ("id", 1)]),
    ("payroll_shop_snapshots", "payroll_shop_snapshots_shift_latest", [("shift_id", 0), ("is_latest", 0), ("revision", 1)]),
    ("payroll_shop_snapshots", "payroll_shop_snapshots_emp_date_latest", [("employee_id", 0), ("date", 0), ("is_latest", 0)]),
    ("payroll_shop_snapshots", "payroll_shop_snapshots_shop_date_latest", [("shop_id", 0), ("date", 0), ("is_latest", 0)]),
    ("adjustments", "adjustments_emp_month", [("employee_id", 0), ("month", 0), ("voided", 0), ("date", 1), ("id", 0)]),
    ("adjustments", "adjustments_shop_month", [("shop_id", 0), ("month", 0), ("voided", 0), ("date", 1), ("id", 0)]),
    ("adjustments", "adjustments_month_date", [("month", 0), ("date", 1), ("id", 0)]),
    ("adjustment_events", "adjustment_events_adj_id", [("adjustment_id", 0), ("id", 1)]),
    ("review_events", "review_events_entity_id", [("entity_type", 0), ("entity_id", 0), ("id", 1)]),
    ("payroll_events", "payroll_events_kind_target", [("kind", 0), ("target_id", 0), ("id", 1)]),
    ("wage_statements", "wage_statements_emp_month_rev", [("employee_id", 0), ("month", 0), ("revision", 1)]),
    ("wage_statements", "wage_statements_month_emp", [("month", 0), ("employee_id", 0), ("revision", 1)]),
    ("wage_payments", "wage_payments_statement_id", [("statement_id", 0), ("id", 1)]),
    ("settlement_events", "settlement_events_statement_id", [("statement_id", 0), ("id", 1)]),
    ("wages", "wages_emp_month", [("employee_id", 0), ("month", 0)]),
]


def test_m4_creates_core_tables_and_seeds_default_formula_without_an_actor(db):
    migrate(db)
    assert M4_TABLES <= {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    assert db.execute(
        "SELECT id,version,name,expr,note,status,is_default,parent_formula_id,created_by,archived_at FROM formulas"
    ).fetchall() == [(
        "formula_v1", 1, "标准提成公式 v1",
        "ROUND((上下班 - 退款 + 转账 + 佣金 - 存款 - 成本 - 售后) * 提成比例 - 投流费, 2)",
        "系统内置默认公式（按班次与门店逐店核算、逐店扣减投流费）", "active", 1, None, None, None,
    )]
    created_at = db.execute("SELECT created_at FROM formulas").fetchone()[0]
    assert isinstance(created_at, int) and created_at > 0
    assert migrate(db) == []
    assert db.execute("SELECT created_at FROM formulas").fetchone() == (created_at,)
    assert db.execute("PRAGMA foreign_key_check").fetchall() == []


@pytest.mark.parametrize("table,index,keys", M4_INDEXES, ids=[item[1] for item in M4_INDEXES])
def test_m4_query_indexes_have_required_columns_and_sort_order(db, table, index, keys):
    migrate(db)
    assert index in {row[1] for row in db.execute(f'PRAGMA index_list("{table}")')}
    assert [
        (row[2], row[3]) for row in db.execute(f'PRAGMA index_xinfo("{index}")') if row[5] == 1
    ] == keys


def test_m4_default_is_unique_active_and_can_be_replaced_without_losing_history(db):
    migrate(db)
    assert "formulas" in {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    db.execute("INSERT INTO formulas(id,version,name,expr,created_at) VALUES ('formula_v2',2,'第二版','0',2)")
    db.execute("INSERT INTO formulas(id,version,name,expr,created_at) VALUES ('formula_v3',3,'第三版','1',3)")
    with pytest.raises(sqlite3.IntegrityError, match="UNIQUE"):
        db.execute("UPDATE formulas SET is_default=1 WHERE id='formula_v2'")
    with pytest.raises(sqlite3.IntegrityError, match="CHECK"):
        db.execute("UPDATE formulas SET status='archived' WHERE id='formula_v1'")
    with pytest.raises(sqlite3.IntegrityError, match="UNIQUE"):
        db.execute("UPDATE formulas SET version=1 WHERE id='formula_v2'")
    db.execute("UPDATE formulas SET is_default=0 WHERE id='formula_v1'")
    db.execute("UPDATE formulas SET is_default=1 WHERE id='formula_v2'")
    db.execute("UPDATE formulas SET status='archived',archived_at=4 WHERE id='formula_v1'")
    assert migrate(db) == []
    assert db.execute("SELECT id FROM formulas WHERE is_default=1").fetchall() == [("formula_v2",)]
    assert db.execute("SELECT COUNT(*) FROM formulas").fetchone() == (3,)


def test_m4_upgrade_preserves_all_existing_tables_and_linked_payroll_history(db):
    migrate(db, target_version=5)
    seed_m3_referenced_rows(db, 5)
    db.execute("INSERT INTO payroll_rates VALUES ('employee-a',7000,2,2)")
    db.execute("INSERT INTO payroll_defaults VALUES ('morning',2000,2,2)")
    db.execute("INSERT INTO payroll_inputs VALUES ('shift-a',7000,2000,2,'manager',2)")
    db.execute("INSERT INTO payroll_booking VALUES ('shift-a','shop-a')")
    db.execute(
        "INSERT INTO payroll_snapshots(shift_id,employee_id,date,slot,revision,source_hash,input_version,"
        "amount_cents,snapshot_json,actor_id,reason,created_at) VALUES "
        "('shift-a','employee-a','2026-12-10','morning',1,'legacy-hash',2,68000,'{}','manager','核算',3)"
    )
    db.execute(
        "INSERT INTO review_events(entity_type,entity_id,actor_id,reason,after_json,created_at) "
        "VALUES ('shop','shift-a:shop-a','manager','核对','{}',3)"
    )
    db.execute(
        "INSERT INTO payroll_events(kind,target_id,actor_id,reason,after_json,created_at) "
        "VALUES ('snapshot','shift-a','manager','算薪','{}',3)"
    )
    db.execute(
        "INSERT INTO wage_statements(id,employee_id,month,revision,kind,amount_cents,target_total_cents,"
        "source_hash,snapshot_json,actor_id,reason,created_at,published_at,version) VALUES "
        "(1,'employee-a','2026-12',1,'original',68000,68000,'legacy-hash','{}','manager','月结',4,5,2)"
    )
    db.execute("INSERT INTO wages VALUES ('statement_1','employee-a','2026-12',68000,'{\"statementId\":1}')")
    db.execute(
        "INSERT INTO wage_payments(statement_id,amount_cents,paid_on,method,actor_id,note,created_at) "
        "VALUES (1,10000,'2026-12-11','bank','manager','部分发放',6)"
    )
    db.execute(
        "INSERT INTO settlement_events(statement_id,action,actor_id,reason,after_json,created_at) "
        "VALUES (1,'publish','manager','公布','{}',5)"
    )
    definitions = dict(db.execute(
        "SELECT name,sql FROM sqlite_master WHERE type='table' AND name NOT IN ('schema_migrations','sqlite_sequence')"
    ))
    before = {table: db.execute(f'SELECT * FROM "{table}" ORDER BY rowid').fetchall() for table in definitions}
    assert migrate(db, target_version=6) == [6]
    assert migrate(db, target_version=6) == []
    for table, definition in definitions.items():
        assert db.execute("SELECT sql FROM sqlite_master WHERE type='table' AND name=?", (table,)).fetchone() == (definition,)
        assert db.execute(f'SELECT * FROM "{table}" ORDER BY rowid').fetchall() == before[table]
    assert db.execute("PRAGMA foreign_key_check").fetchall() == []
    assert db.execute("PRAGMA foreign_keys").fetchone() == (1,)


@pytest.mark.parametrize("assignment", [
    "version=0", "version=1.5", "name=''", "name='" + "名" * 81 + "'",
    "expr=''", "expr='" + "0" * 1001 + "'", "note='" + "注" * 2001 + "'",
    "status='deleted'", "is_default=2", "created_by='missing-user'", "parent_formula_id='missing-formula'",
])
def test_m4_formula_constraints_reject_invalid_versions_text_states_and_references(db, assignment):
    migrate(db)
    assert "formulas" in {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    with pytest.raises(sqlite3.IntegrityError):
        db.execute(f"UPDATE formulas SET {assignment} WHERE id='formula_v1'")


def seed_m4_rows(db):
    seed_m2_referenced_rows(db, 6)
    db.execute(
        "INSERT INTO payroll_shop_inputs(shift_id,shop_id,rate_bp,ad_cents,formula_id,actor_id,updated_at) "
        "VALUES ('shift-a','shop-a',7000,2000,'formula_v1','manager',3)"
    )
    db.execute(
        "INSERT INTO payroll_shop_snapshots(shift_id,shop_id,employee_id,date,slot,revision,source_hash,"
        "shop_source_hash,input_version,rate_bp,ad_cents,formula_id,formula_version,formula_expr_snapshot,"
        "commute_cents,refund_cents,transfer_cents,commission_cents,deposit_cents,cost_cents,after_sales_cents,"
        "unrounded_yuan,amount_cents,snapshot_json,actor_id,reason,created_at) VALUES "
        "('shift-a','shop-a','employee-a','2026-12-10','morning',1,'hash','shop-hash',0,7000,2000,"
        "'formula_v1',1,'上下班 * 提成比例 - 投流费',-1000,0,0,0,0,0,0,'-27.00',-2700,'{}','manager','核算',3)"
    )
    db.execute(
        "INSERT INTO adjustments(id,shop_id,employee_id,emp_name_snapshot,date,month,type,nature,"
        "amount_cents,actor_id,created_at,updated_at) VALUES "
        "('adj-a','shop-a','employee-a','员工甲','2026-12-10','2026-12','临时奖惩','bonus',10000,'manager',3,3)"
    )
    db.execute(
        "INSERT INTO formula_events(formula_id,action,actor_id,reason,after_json,created_at) "
        "VALUES ('formula_v1','set_default','manager','设为默认','{}',3)"
    )
    db.execute(
        "INSERT INTO adjustment_events(adjustment_id,action,actor_id,reason,after_json,created_at) "
        "VALUES ('adj-a','create','manager','奖励','{}',3)"
    )


@pytest.mark.parametrize("table,assignment", [
    ("payroll_shop_inputs", "rate_bp=-1"), ("payroll_shop_inputs", "rate_bp=10001"),
    ("payroll_shop_inputs", "rate_bp=7000.5"), ("payroll_shop_inputs", "ad_cents=-1"),
    ("payroll_shop_inputs", "ad_cents=0.5"), ("payroll_shop_inputs", "version=0"),
    ("payroll_shop_inputs", "version=1.5"), ("payroll_shop_inputs", "formula_id='missing'"),
    ("payroll_shop_snapshots", "slot='invalid'"), ("payroll_shop_snapshots", "revision=0"),
    ("payroll_shop_snapshots", "revision=1.5"), ("payroll_shop_snapshots", "is_latest=2"),
    ("payroll_shop_snapshots", "input_version=-1"), ("payroll_shop_snapshots", "input_version=0.5"),
    ("payroll_shop_snapshots", "rate_bp=10001"), ("payroll_shop_snapshots", "ad_cents=-1"),
    ("payroll_shop_snapshots", "formula_version=0"), ("payroll_shop_snapshots", "formula_version=1.5"),
    *[("payroll_shop_snapshots", f"{column}=-1") for column in (
        "refund_cents", "transfer_cents", "commission_cents", "deposit_cents", "cost_cents", "after_sales_cents",
    )],
    ("adjustments", "month='2026-11'"), ("adjustments", "type='未知奖惩'"),
    ("adjustments", "nature='other'"), ("adjustments", "amount_cents=0"),
    ("adjustments", "amount_cents=-1"), ("adjustments", "amount_cents=0.5"),
    ("adjustments", "version=0"), ("adjustments", "version=1.5"),
    ("adjustments", "is_historical=2"), ("adjustments", "legacy_locked=2"),
    ("adjustments", "voided=2"), ("adjustments", "note='" + "注" * 2001 + "'"),
    ("formula_events", "action='update'"), ("formula_events", "actor_id='missing'"),
    ("adjustment_events", "action='delete'"), ("adjustment_events", "adjustment_id='missing'"),
])
def test_m4_payroll_adjustment_and_event_constraints_reject_invalid_values(db, table, assignment):
    migrate(db)
    assert M4_TABLES <= {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    seed_m4_rows(db)
    with pytest.raises(sqlite3.IntegrityError):
        db.execute(f'UPDATE "{table}" SET {assignment}')


def test_m4_isolates_shop_inputs_and_allows_negative_snapshots_but_not_duplicate_revisions(db):
    migrate(db)
    assert M4_TABLES <= {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    seed_m4_rows(db)
    assert db.execute("SELECT version FROM payroll_shop_inputs").fetchone() == (1,)
    assert db.execute("SELECT COUNT(*) FROM payroll_inputs").fetchone() == (0,)
    assert db.execute("SELECT input_version,commute_cents,amount_cents,is_latest FROM payroll_shop_snapshots").fetchone() == (0, -1000, -2700, 1)
    assert db.execute("SELECT is_historical,legacy_locked,version,voided FROM adjustments").fetchone() == (0, 0, 1, 0)
    with pytest.raises(sqlite3.IntegrityError, match="UNIQUE"):
        db.execute("INSERT INTO payroll_shop_inputs SELECT * FROM payroll_shop_inputs")
    columns = [row[1] for row in db.execute("PRAGMA table_info(payroll_shop_snapshots)") if row[1] != "id"]
    names = ",".join(columns)
    with pytest.raises(sqlite3.IntegrityError, match="UNIQUE"):
        db.execute(f"INSERT INTO payroll_shop_snapshots({names}) SELECT {names} FROM payroll_shop_snapshots")
    assert db.execute("PRAGMA foreign_key_check").fetchall() == []
