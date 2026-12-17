"""M5 recovery invariants against isolated real HTTP, SQLite and image files."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
import hashlib
import io
import json
from pathlib import Path
import sqlite3
import threading
import time
from collections import namedtuple
from uuid import uuid4
import zipfile

from fastapi import Request
from fastapi.testclient import TestClient
import pytest

from app.core.config import Settings
from app.core.db import connect_db, request_db
from app.core.locks import write_tx
from app.core.migrate import migrate
from app.core.security import issue_session
from app.main import create_app
from app.services import backup_service as backup
from m1_helpers import setup, login
from m2_helpers import M2World, assert_error
from m3_helpers import M3World, image_bytes


def make_backup(world, key=None, kind="full"):
    response = world.call("m0", "POST", "/backups", {"kind": kind, "reason": "备份测试"}, key)
    assert response.status_code == 202, response.text
    identifier = response.json()["job"]["id"]
    detail = world.call("m0", "GET", "/backups/" + identifier)
    assert detail.status_code == 200, detail.text
    assert detail.json()["job"]["status"] == "succeeded", detail.text
    return identifier


def package(world, identifier):
    response = world.call("m0", "POST", f"/backups/{identifier}/download")
    assert response.status_code == 200, response.text
    return response.content


def preview(world, content, key=None):
    return world.client.post("/api/v1/backups/restore/preview", content=content,
        headers={**world.headers["m0"], "X-Request-Id": key or uuid4().hex, "Content-Type": "application/zip"})


def add_original(world):
    raw = b'{ "version": 5, "note": "keep bytes" }\n'
    checksum = hashlib.sha256(raw).hexdigest()
    directory = world.client.app.state.settings.origin_dir
    directory.mkdir(exist_ok=True)
    (directory / (checksum + ".json")).write_bytes(raw)
    canonical = '{}'
    canonical_hash = hashlib.sha256(canonical.encode()).hexdigest()
    world.sql("""INSERT INTO m5_imports(id,source_kind,raw_sha256,normalized_sha256,name,original_path,source_version,
        normalized_json,preview_json,status,actor_id,created_at) VALUES('sample','json',?,?,'sample.json',?,5,?,'{}','prepared','m0',1)""",
        (checksum, canonical_hash, checksum + '.json', canonical))
    world.sql("""INSERT INTO m5_imports(id,source_kind,normalized_sha256,name,normalized_json,preview_json,status,actor_id,created_at)
        VALUES('manual','manual','manual-id','manual','{}','{}','prepared','m0',1)""")
    return raw, checksum


def test_full_snapshot_originals_sessions_and_read_only_diagnostics(client, monkeypatch):
    world = M3World(client, monkeypatch, employees=1)
    shift = world.enter()
    world.proof(shift)
    raw, checksum = add_original(world)
    before_sessions = world.sql('SELECT COUNT(*) n FROM sessions')[0]['n']
    identifier = make_backup(world)
    assert world.sql('SELECT COUNT(*) n FROM sessions')[0]['n'] == before_sessions
    content = package(world, identifier)
    with zipfile.ZipFile(io.BytesIO(content)) as archive:
        manifest = json.loads(archive.read('manifest.json'))
        assert manifest['version'] == 2
        assert archive.read('import-originals/' + checksum + '.json') == raw
        assert len([name for name in archive.namelist() if name.startswith('proof-files/')]) == 1
        assert manifest['tables']['sessions'] == 0
    checked = preview(world, content)
    assert checked.status_code == 200, checked.text
    assert checked.json()['canApply'] is True
    before_audit = world.sql('SELECT COUNT(*) n FROM audit_logs')[0]['n']
    report = world.call('m0', 'POST', '/diagnostics')
    assert report.status_code == 200, report.text
    assert report.json()['ok'] is True and report.json()['readOnly'] is True
    assert report.json()['fileCount'] == 2
    assert world.sql('SELECT COUNT(*) n FROM audit_logs')[0]['n'] == before_audit
    status = world.call('m0', 'GET', '/backups').json()
    assert status['offsite']['status'] == 'not_configured'
    assert status['recoverableAt'] is not None
    assert {'OFFSITE_NOT_CONFIGURED', 'NOTIFICATION_NOT_CONFIGURED'} <= {a['code'] for a in status['alerts']}


def test_backup_and_preview_retries_are_idempotent(client):
    world = M2World(client, employees=0)
    key = uuid4().hex
    identifier = make_backup(world, key)
    assert make_backup(world, key) == identifier
    assert world.sql('SELECT COUNT(*) n FROM backup_jobs')[0]['n'] == 1
    assert_error(world.call('m0', 'POST', '/backups', {'kind':'snapshot','reason':'不同内容'}, key), 'VERSION_CONFLICT')
    blob = package(world, identifier)
    key = uuid4().hex
    first = preview(world, blob, key)
    second = preview(world, blob, key)
    assert first.status_code == second.status_code == 200
    assert first.json() == second.json()
    assert world.sql('SELECT COUNT(*) n FROM restore_previews')[0]['n'] == 1


@pytest.mark.parametrize('damage', ['hash','traversal','missing','duplicate'])
def test_bad_restore_package_never_changes_active_database(client, damage):
    world = M2World(client, employees=0)
    identifier = make_backup(world)
    with zipfile.ZipFile(io.BytesIO(package(world, identifier))) as archive:
        files = {name: archive.read(name) for name in archive.namelist()}
    if damage == 'hash':
        files['database.sqlite3'] = files['database.sqlite3'][:-1] + bytes([files['database.sqlite3'][-1] ^ 1])
    elif damage == 'traversal':
        files['../outside.txt'] = b'bad'
    elif damage == 'missing':
        del files['database.sqlite3']
    output = io.BytesIO()
    with zipfile.ZipFile(output,'w') as archive:
        for name, data in files.items():
            archive.writestr(name,data)
        if damage == 'duplicate':
            archive.writestr('manifest.json', files['manifest.json'])
    active = client.app.state.settings.db_path
    response = preview(world, output.getvalue())
    assert_error(response, 'BACKUP_INVALID', 422)
    assert client.app.state.settings.db_path == active
    assert not (active.parent/'active-data.json').exists()


@pytest.mark.parametrize(("version", "modified"), [
    (10, None), (11, None), (12, None), (13, None), (14, None), (15, None), (16, None),
    (10, "checksum"), (10, "older"), (10, "future"), (10, "schema"), (10, "name"),
    (11, "missing"), (12, "view"), (13, "schema"), (13, "peer_column"), (14, "schema"),
    (14, "items_column"), (15, "schema"), (16, "schema"),
])
def test_restore_prior_schema_migrates_only_verified_staged_copy(client, tmp_path, version, modified):
    world = M2World(client, employees=0)
    source = tmp_path / f"v{version}.sqlite3"
    start_items = end_items = "[]"
    expected_totals = (120, 350)
    with closing(connect_db(source)) as db:
        migrate(db, target_version=version)
        db.execute("""INSERT INTO users(id,username,name,password_hash,role,status,created_at)
                      VALUES('e1','历史员工','历史员工','fixture','employee','approved',1)""")
        db.execute("INSERT INTO shops(id,name,created_at) VALUES('s1','测试店',1)")
        db.execute("""INSERT INTO schedules(id,date,slot,employee_id,shop_ids_json,work_started,created_at,updated_at)
                      VALUES('before','2026-12-01','morning','e1','["s1"]',1,1,1)""")
        db.execute("""INSERT INTO work_entries(shift_id,shop_id,employee_id,entered_at)
                      VALUES('before','s1','e1',60)""")
        if version >= 11:
            db.execute("UPDATE work_entries SET exited_at=180")
        db.execute("""INSERT INTO review_shops VALUES ('before','s1',120,350,'{}','pending',1,180,'e1')""")
        db.execute("""INSERT INTO review_shop_amounts
                      (shift_id,shop_id,start_shipped_cents,start_traded_cents,end_shipped_cents,end_traded_cents)
                      VALUES ('before','s1',100,20,300,50)""")
        if version >= 12:
            db.execute("""INSERT INTO users(id,username,name,password_hash,role,status,created_at)
                          VALUES('e2','接班员工','接班员工','fixture','employee','approved',1)""")
            if version < 14:
                db.execute("""INSERT INTO schedules(id,date,slot,employee_id,shop_ids_json,created_at,updated_at)
                              VALUES('peer-shift','2026-11-30','evening','e2','["s1"]',1,1)""")
            db.execute("""INSERT INTO business_entries VALUES (
                         'change','before',?,'s1','e1','salaryTransfer',1300,
                         '2026-12-01T06:10:00+08:00','[]','',90,100,2,'confirmed')""",
                       ("peer-shift" if version < 14 else "before",))
            db.execute("INSERT INTO business_entry_changes(entry_id,salary_direction) VALUES('change','senderPlus')")
            if version >= 14:
                db.execute("UPDATE business_entry_changes SET salary_peer_id='e2' WHERE entry_id='change'")
            db.execute("""INSERT INTO salary_transfer_postings
                          (entry_id,approval_version,shop_id,date,sender_id,peer_id,sender_name,peer_name,
                           sender_cents,approved_by,approved_at)
                          VALUES ('change',2,'s1','2026-12-01','e1','e2','历史员工','接班员工',1300,'e1',100)""")
        if version >= 13:
            db.execute("UPDATE review_shop_amounts SET start_extra_cents=-20,end_extra_cents=40")
            expected_totals = (100, 390)
        if version >= 15:
            start_items = '[{"name":"补差","amountCents":80},{"name":"退款","amountCents":-35}]'
            end_items = '[{"name":"手续费","amountCents":-60}]'
            db.execute("UPDATE review_shop_amounts SET start_extra_items_json=?,end_extra_items_json=?",
                       (start_items, end_items))
            expected_totals = (145, 330)
        db.execute("UPDATE review_shops SET start_cents=?,end_cents=?", expected_totals)
        if modified == "checksum":
            db.execute("UPDATE schema_migrations SET checksum='invalid' WHERE version=10")
        elif modified == "older":
            db.execute("DELETE FROM schema_migrations WHERE version=10")
        elif modified == "future":
            db.execute("INSERT INTO schema_migrations VALUES(17,'0017_future.sql','unrecognized',1)")
        elif modified == "missing":
            db.execute("DELETE FROM schema_migrations WHERE version=9")
        elif modified == "schema":
            db.execute("DROP INDEX work_entries_entered_at")
        elif modified == "view":
            db.execute("DROP VIEW active_business_entries")
        elif modified == "peer_column":
            db.execute("ALTER TABLE business_entry_changes ADD COLUMN salary_peer_id TEXT")
        elif modified == "items_column":
            db.execute("ALTER TABLE review_shop_amounts ADD COLUMN start_extra_items_json TEXT")
        elif modified == "name":
            db.execute("UPDATE schema_migrations SET name='other.sql' WHERE version=10")
        counts = backup.table_counts(db)
    original_hash = backup.digest(source)
    manifest = {"version": backup.FORMAT_VERSION, "snapshotAt": backup.iso(100), "tables": counts,
                "files": {"database.sqlite3": {"size": source.stat().st_size, "sha256": original_hash}}}
    package_file = io.BytesIO()
    with zipfile.ZipFile(package_file, "w") as archive:
        archive.write(source, "database.sqlite3")
        archive.writestr("manifest.json", json.dumps(manifest))
    result = preview(world, package_file.getvalue())
    assert client.app.state.settings.db_path == world.path
    if modified:
        assert_error(result, "BACKUP_INVALID", 422)
        return
    assert result.status_code == 200 and result.json()["canApply"], result.text
    applied = world.call("m0", "POST", f"/backups/restore/{result.json()['id']}/apply",
                         {"version": 1, "reason": "恢复升级前备份"})
    assert applied.status_code == 200, applied.text
    active = client.app.state.settings.db_path
    assert active != world.path and backup.digest(source) == original_hash
    with closing(connect_db(active)) as db:
        assert db.execute("SELECT MAX(version) FROM schema_migrations").fetchone()[0] == 16
        assert tuple(db.execute("SELECT entered_at,exited_at FROM work_entries").fetchone()) == (60, None if version == 10 else 180)
        assert tuple(db.execute("SELECT start_cents,end_cents FROM review_shops").fetchone()) == expected_totals
        assert tuple(db.execute("SELECT * FROM review_shop_amounts").fetchone()) == (
            "before", "s1", 100, 20, 300, 50, -20 if version >= 13 else None, 40 if version >= 13 else None,
            start_items, end_items)
        if version >= 12:
            assert tuple(db.execute("SELECT salary_direction,salary_peer_id FROM business_entry_changes").fetchone()) == (
                "senderPlus", "e2")
            assert tuple(db.execute("SELECT target_shift_id,review_shift_id FROM active_business_entries").fetchone()) == (
                "peer-shift" if version < 14 else "before", "before")
            wages = db.execute("SELECT employee_id,nature,amount_cents FROM wage_adjustments ORDER BY employee_id")
            assert [tuple(row) for row in wages] == [("e1", "bonus", 1300), ("e2", "deduction", 1300)]
        else:
            assert not db.execute("SELECT * FROM active_business_entries").fetchall()
            assert not db.execute("SELECT * FROM wage_adjustments").fetchall()
        assert not db.execute("PRAGMA foreign_key_check").fetchall()
        assert migrate(db) == []


def test_restore_switch_and_restart_uses_original_db_root(tmp_path):
    initial = Settings(data_dir=tmp_path/'different-data', db_path=tmp_path/'actual'/'chosen.sqlite3')
    with TestClient(create_app(initial)) as client:
        assert setup(client).status_code == 201
        headers = dict(client.headers)
        create = client.post('/api/v1/backups', json={'kind':'full','reason':'恢复测试'}, headers={'X-Request-Id':uuid4().hex})
        assert create.status_code == 202, create.text
        identifier = create.json()['job']['id']
        blob = client.post(f'/api/v1/backups/{identifier}/download').content
        with closing(connect_db(initial.db_path)) as conn, write_tx(conn):
            conn.execute("INSERT INTO shops(id,name,created_at) VALUES('after','备份后创建',1)")
        checked = client.post('/api/v1/backups/restore/preview', content=blob,
            headers={'Content-Type':'application/zip','X-Request-Id':uuid4().hex})
        assert checked.status_code == 200, checked.text
        response = client.post('/api/v1/backups/restore/'+checked.json()['id']+'/apply',
            json={'version':1,'reason':'恢复已校验备份'}, headers={'X-Request-Id':uuid4().hex})
        assert response.status_code == 200, response.text
        assert response.json()['requiresRelogin'] and response.json()['rollbackAvailable']
        active = client.app.state.settings.db_path
        assert active != initial.db_path
        assert active.is_file() and initial.db_path.is_file()
        assert (initial.db_path.parent/'active-data.json').is_file()
        assert not (initial.data_dir/'active-data.json').exists()
        with closing(connect_db(active)) as conn:
            assert conn.execute("SELECT 1 FROM shops WHERE id='after'").fetchone() is None
            assert conn.execute('SELECT COUNT(*) FROM sessions').fetchone()[0] == 0
        assert client.get('/api/v1/auth/me').status_code == 401
        assert login(client,'首位店长').status_code == 200
    with TestClient(create_app(initial)) as restarted:
        assert restarted.app.state.settings.db_path == active
        assert login(restarted,'首位店长').status_code == 200


def test_upload_during_backup_and_restore_are_consistent(client, monkeypatch):
    world = M3World(client, monkeypatch, employees=1)
    world.at('2026-12-02T23:10:00+08:00')
    shift = world.enter(slot='overnight')
    first = world.upload('e0','proofs',shift=shift,payload=image_bytes(color='red'))
    assert first.status_code == 201
    compression = threading.Event()
    continue_compression = threading.Event()
    original_write = zipfile.ZipFile.write
    def paused_write(archive, filename, arcname=None, *args, **kwargs):
        if arcname == 'database.sqlite3':
            compression.set()
            assert continue_compression.wait(10)
        return original_write(archive, filename, arcname, *args, **kwargs)
    monkeypatch.setattr(zipfile.ZipFile, 'write', paused_write)
    with ThreadPoolExecutor(max_workers=2) as pool:
        future = pool.submit(make_backup, world)
        assert compression.wait(10)
        uploaded = world.upload('e0','proofs',shift=shift,payload=image_bytes(color='blue'))
        assert uploaded.status_code == 201, uploaded.text
        busy = world.call('m0','POST','/backups',{'kind':'snapshot','reason':'并发触发'})
        assert_error(busy,'BACKUP_BUSY')
        continue_compression.set()
        identifier = future.result(timeout=10)
    checked = preview(world, package(world,identifier))
    assert checked.status_code == 200, checked.text
    row = world.sql('SELECT staged_dir FROM restore_previews WHERE id=?',(checked.json()['id'],))[0]
    staged = client.app.state.backup_runtime.root / row['staged_dir']
    with closing(backup.readonly_db(staged/'database.sqlite3')) as conn:
        assert conn.execute('SELECT COUNT(*) FROM proof_files').fetchone()[0] == 1
        refs = backup.file_references(conn, staged)
    assert len(refs) == 1
    assert all(backup.digest(path) == meta['sha256'] for path,meta in refs.values())
    # Open the recovered generation as its own service and run the real
    # read-only diagnostic endpoint, beyond checking archive file hashes.
    with TestClient(create_app(Settings(db_path=staged/'database.sqlite3'))) as recovered:
        with closing(connect_db(staged/'database.sqlite3')) as conn, write_tx(conn):
            session = issue_session(conn,'m0')
        diagnostic = recovered.post('/api/v1/diagnostics',headers={
            'Cookie':'paydesk_session='+session.token,'X-CSRF-Token':session.csrf_token})
        assert diagnostic.status_code==200,diagnostic.text
        assert diagnostic.json()['ok'] is True and diagnostic.json()['fileCount']==1
    runtime = client.app.state.backup_runtime
    print({'writeLockSeconds':runtime.last_lock_seconds,'restoreValidationSeconds':runtime.last_restore_seconds})


def test_maintenance_drains_open_connections_before_switch(tmp_path):
    app = create_app(Settings(db_path=tmp_path/'original.sqlite3'))
    opened, finish = threading.Event(), threading.Event()
    @app.get('/api/v1/test-open-connection')
    def slow_reader(request: Request):
        with request_db(request) as conn:
            opened.set()
            assert finish.wait(10)
            with write_tx(conn):
                conn.execute("INSERT INTO shops(id,name,created_at) VALUES('late','排空前完成的写入',1)")
        return {'ok':True}
    with TestClient(app) as client:
        world = M2World(client,employees=0)
        checked = preview(world,package(world,make_backup(world)))
        assert checked.status_code == 200
        with ThreadPoolExecutor(max_workers=2) as pool:
            waiting = pool.submit(client.get,'/api/v1/test-open-connection')
            assert opened.wait(5)
            restoring = pool.submit(world.call,'m0','POST','/backups/restore/'+checked.json()['id']+'/apply',{'version':1,'reason':'维护恢复'})
            deadline = time.monotonic()+5
            while not app.state.maintenance_gate.maintaining and time.monotonic()<deadline:
                threading.Event().wait(0.01)
            assert app.state.maintenance_gate.maintaining
            assert client.get('/api/v1/health').status_code == 503
            finish.set()
            assert waiting.result(timeout=5).status_code == 200
            result = restoring.result(timeout=5)
            assert result.status_code == 200,result.text
        with closing(connect_db(tmp_path/'original.sqlite3')) as conn:
            assert conn.execute("SELECT 1 FROM shops WHERE id='late'").fetchone() is not None
        with closing(connect_db(app.state.settings.db_path)) as conn:
            assert conn.execute("SELECT 1 FROM shops WHERE id='late'").fetchone() is None


def test_retention_preserves_latest_and_prunes_old_packages(client, monkeypatch):
    world = M2World(client,employees=0)
    timestamp = backup.now()
    monkeypatch.setattr(backup,'now',lambda:timestamp)
    first = make_backup(world)
    first_row = world.sql('SELECT * FROM backup_jobs WHERE id=?',(first,))[0]
    root = client.app.state.backup_runtime.root
    monkeypatch.setattr(backup,'now',lambda:timestamp+15*86400)
    second = make_backup(world)
    assert not (root/first_row['archive_path']).exists()
    assert not (root/first_row['snapshot_path']).exists()
    assert world.call('m0','GET','/backups/'+second).json()['job']['downloadable']
    assert len(list((root/'packages').glob('*.zip'))) == 1
    assert len(list((root/'snapshots').glob('*.sqlite3'))) == 1


def test_offsite_incremental_objects_can_form_valid_recovery_package(tmp_path):
    app = create_app(Settings(db_path=tmp_path/'live'/'db.sqlite3',offsite_dir=tmp_path/'remote'))
    with TestClient(app) as client:
        world = M2World(client,employees=0)
        raw,checksum = add_original(world)
        identifier = make_backup(world,kind='snapshot')
        status = world.call('m0','GET','/backups').json()
        assert status['offsite']['status']=='succeeded'
        objects = list((tmp_path/'remote'/'objects').iterdir())
        assert any(path.name==checksum and path.read_bytes()==raw for path in objects)
        recovered_zip = tmp_path/'offsite.zip'
        backup.assemble_offsite_archive(tmp_path/'remote',identifier,recovered_zip)
        checked = preview(world,recovered_zip.read_bytes())
        assert checked.status_code==200,checked.text
        second = make_backup(world,kind='snapshot')
        assert len(list((tmp_path/'remote'/'objects').iterdir())) == len(objects)+1
        assert second != identifier


def test_internal_trigger_and_replay_share_service(tmp_path):
    app=create_app(Settings(db_path=tmp_path/'live.sqlite3',backup_internal_token='internal-test-token'))
    with TestClient(app,client=('127.0.0.1',12345)) as client:
        headers={'X-Backup-Token':'internal-test-token','X-Request-Id':uuid4().hex}
        first=client.post('/api/v1/internal/backups',headers=headers)
        second=client.post('/api/v1/internal/backups',headers=headers)
        assert first.status_code==second.status_code==202
        assert first.json()['job']['id']==second.json()['job']['id']
        assert second.json()['job']['status']=='succeeded'
        with closing(connect_db(app.state.settings.db_path)) as conn:
            assert conn.execute('SELECT COUNT(*) FROM backup_jobs').fetchone()[0]==1


def test_restore_size_limit_and_auth_before_streaming(client, monkeypatch):
    world=M2World(client,employees=1)
    monkeypatch.setattr(backup,'MAX_UPLOAD_BYTES',1024)
    too_large=preview(world,b'x'*1025)
    assert_error(too_large,'BACKUP_INVALID',422)
    denied=client.post('/api/v1/backups/restore/preview',content=b'x'*2048,
        headers={**world.headers['e0'],'X-Request-Id':uuid4().hex,'Content-Type':'application/zip'})
    assert_error(denied,'FORBIDDEN',403)
    assert not list((client.app.state.backup_runtime.root/'restores').iterdir())


@pytest.mark.parametrize('percent,level,code',[(75,'warning','CAPACITY_75'),(85,'critical','CAPACITY_85')])
def test_capacity_thresholds_are_visible(client,monkeypatch,percent,level,code):
    world=M2World(client,employees=0)
    Disk=namedtuple('Disk','total used free')
    monkeypatch.setattr(backup.shutil,'disk_usage',lambda _:Disk(100_000,percent*1000,(100-percent)*1000))
    status=world.call('m0','GET','/backups')
    assert status.status_code==200,status.text
    assert status.json()['capacity']['level']==level
    assert code in {alert['code'] for alert in status.json()['alerts']}


def test_offsite_failure_is_reported_without_claiming_remote_success(tmp_path):
    settings=Settings(db_path=tmp_path/'live'/'db.sqlite3',offsite_dir=tmp_path/'live'/'bad-target')
    with TestClient(create_app(settings)) as client:
        world=M2World(client,employees=0)
        make_backup(world)
        status=world.call('m0','GET','/backups').json()
        assert status['offsite']['status']=='failed'
        assert status['offsite']['lastSuccessAt'] is None
        assert any(alert['code']=='OFFSITE_FAILED' and alert['level']=='critical' for alert in status['alerts'])


def test_restore_refuses_running_backup_and_diagnostic_detects_original_tampering(client):
    world=M2World(client,employees=0)
    raw,checksum=add_original(world)
    checked=preview(world,package(world,make_backup(world)))
    assert checked.status_code==200
    runtime=client.app.state.backup_runtime
    runtime.active_job='in-progress'
    try:
        result=world.call('m0','POST','/backups/restore/'+checked.json()['id']+'/apply',{'version':1,'reason':'作业冲突检查'})
        assert_error(result,'BACKUP_BUSY')
    finally:
        runtime.active_job=None
    (client.app.state.settings.origin_dir/(checksum+'.json')).write_bytes(raw+b'tampered')
    report=world.call('m0','POST','/diagnostics')
    assert report.status_code==200,report.text
    assert report.json()['ok'] is False
    assert any(item['code']=='FILE_HASH' for item in report.json()['findings'])
