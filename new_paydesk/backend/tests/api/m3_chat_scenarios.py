"""Real HTTP and SQLite acceptance scenarios for the M3 chat transport."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
import io
import json
from uuid import uuid4

from PIL import Image

from m2_helpers import BEIJING, M2World, assert_error


def _image():
    buffer = io.BytesIO()
    Image.new("RGB", (4, 3), (12, 80, 190)).save(buffer, format="PNG")
    return buffer.getvalue()


def _grant(world, actor="e0", shops=("A",), *, legacy=False):
    rows = world.sql("SELECT id,shop_ids_json FROM schedules WHERE employee_id=? AND date=?", (actor, world.date))
    if rows:
        shift_id = rows[0]["id"]
        merged = sorted(set(json.loads(rows[0]["shop_ids_json"])) | set(shops))
        world.sql("UPDATE schedules SET shop_ids_json=? WHERE id=?", (json.dumps(merged), shift_id))
    else:
        schedule = world.legacy_schedule if legacy else world.schedule
        shift_id = schedule(actor=actor, shops=list(shops))["id"]
    for shop in shops:
        world.sql("INSERT INTO work_entries(shift_id,shop_id,employee_id,entered_at) VALUES(?,?,?,?)",
                  (shift_id, shop, actor, int(datetime.now(BEIJING).timestamp())))
    return shift_id


def _evict(world, shop="A"):
    for actor in ("e1", "e2", "e3", "e4"):
        _grant(world, actor, (shop,), legacy=True)


def _upload(world, actor="e0", shop="A", suffix=""):
    return world.client.post("/api/v1/chat/upload" + suffix, headers=world.headers[actor],
                             data={"shopId": shop}, files={"file": ("untrusted.txt", _image(), "text/plain")})


def _send(world, actor="e0", shop="A", text="消息", files=None, key=None, suffix=""):
    return world.call(actor, "POST", "/chat/messages" + suffix,
                      {"shopId": shop, "text": text, "fileIds": files or []}, key=key)


def test_distinct_employee_checkins_do_not_revoke_approved_chat_access(client):
    world=M2World(client)
    for shop in ('A','B'):
        assert _send(world,shop=shop).status_code==201
    _evict(world)
    assert world.call('e0','GET','/chat/messages?shopId=A').status_code==200
    assert _send(world).status_code==201
    assert _upload(world).status_code==201
    aggregate=world.call('e0','GET','/chat/messages?shopId=all').json()
    assert aggregate['accessibleShopIds']==['A','B','C']
    world.sql("UPDATE users SET status='disabled' WHERE id='e0'")
    for response in (world.call('e0','GET','/chat/messages?shopId=A'),_send(world),_upload(world)):
        assert_error(response,'ACCOUNT_NOT_APPROVED',403)


def test_account_disable_revokes_even_own_chat_image_access(client):
    world=M2World(client)
    uploaded=_upload(world)
    assert uploaded.status_code==201
    file_id=uploaded.json()['fileId']
    assert _send(world,files=[file_id]).status_code==201
    _evict(world)
    assert world.call('e0','GET',f'/chat/files/{file_id}').content==_image()
    world.sql("UPDATE users SET status='disabled' WHERE id='e0'")
    assert_error(world.call('e0','GET',f'/chat/files/{file_id}'),'ACCOUNT_NOT_APPROVED',403)
    assert world.call('m1','GET',f'/chat/files/{file_id}').content==_image()


def test_chat_sends_text_and_images_using_beijing_date_and_protected_reads(client, monkeypatch):
    from app.services import m3_common

    world = M2World(client)
    instant = int(datetime.fromisoformat("2026-12-01T16:01:00+00:00").timestamp())
    monkeypatch.setattr(m3_common, "now_epoch", lambda: instant)
    _grant(world)
    _grant(world, "e1", legacy=True)
    uploaded = _upload(world)
    assert uploaded.status_code == 201, uploaded.text
    file_id = uploaded.json()["fileId"]
    tables = ("business_entries", "proofs", "payroll_inputs", "payroll_snapshots", "schedules")
    before = {table: world.sql(f"SELECT * FROM {table}") for table in tables}
    sent = []
    for text, files in (("文字", []), ("", [file_id]), ("文字加图", [file_id])):
        response = _send(world, text=text, files=files)
        assert response.status_code == 201, response.text
        message = response.json()["message"]
        assert message["date"] == "2026-12-02"
        assert message["createdAt"] == "2026-12-02T00:01:00+08:00"
        assert message["senderRole"] == "employee"
        assert message["senderId"] == "e0" and message["shopName"] == "店A"
        assert message["text"] == text and message["fileIds"] == files
        sent.append(message)
    assert len({message["id"] for message in sent}) == 3
    listed = world.call("e1", "GET", "/chat/messages?shopId=A&date=2026-12-02")
    assert listed.status_code == 200, listed.text
    assert listed.json()["items"] == sent
    picture = world.call("e1", "GET", f"/chat/files/{file_id}")
    assert picture.status_code == 200 and picture.content == _image()
    assert picture.headers["Content-Type"] == "image/png"
    assert picture.headers["Cache-Control"] == "private, no-store"
    assert picture.headers["X-Content-Type-Options"] == "nosniff"
    assert {table: world.sql(f"SELECT * FROM {table}") for table in tables} == before
    audits = world.sql("SELECT * FROM audit_logs WHERE action='chat.send'")
    assert len(audits) == 3 and all(row["ip"] == "testclient" for row in audits)
    # Advancing across midnight between clock reads must not split one message
    # between its stored calendar date and its creation timestamp.
    before_midnight = int(datetime.fromisoformat("2026-12-02T23:59:59+08:00").timestamp())
    after_midnight = before_midnight + 1
    ticks = iter((before_midnight, after_midnight))
    monkeypatch.setattr(m3_common, "now_epoch", lambda: next(ticks, after_midnight))
    rollover = _send(world, text="午夜边界")
    assert rollover.status_code == 201, rollover.text
    message = rollover.json()["message"]
    assert message["date"] == "2026-12-02"
    assert message["createdAt"] == "2026-12-02T23:59:59+08:00"
    assert world.sql("SELECT date,created_at FROM chat_messages WHERE id=?", (message["id"],)) == [
        {"date": "2026-12-02", "created_at": before_midnight}]


def test_historical_chat_date_is_read_only_for_listing_sending_and_uploading(client):
    world = M2World(client)
    _grant(world)
    yesterday = (datetime.now(BEIJING).date() - timedelta(days=1)).isoformat()
    world.sql("INSERT INTO chat_messages(conversation_id,shop_id,sender_id,text,files_json,date,created_at) SELECT 'shop:'||shop_id,shop_id,sender_id,text,files_json,date,created_at FROM (SELECT ? shop_id,? sender_id,? text,? files_json,? date,? created_at)",
              ("A", "e0", "昨日留档", "[]", yesterday, 1))
    listed = world.call("e0", "GET", f"/chat/messages?shopId=A&date={yesterday}")
    assert listed.status_code == 200, listed.text
    assert listed.json()["isReadOnlyDate"] is True
    assert listed.json()["sendableShopIds"] == []
    assert [row["text"] for row in listed.json()["items"]] == ["昨日留档"]
    before = world.sql("SELECT * FROM chat_messages")
    for actor in ("e0", "m0"):
        for response in (_send(world, actor=actor, suffix=f"?date={yesterday}"),
                         _upload(world, actor=actor, suffix=f"?date={yesterday}")):
            assert_error(response, "CHAT_READ_ONLY", 409)
        empty_upload = world.client.post(f"/api/v1/chat/upload?date={yesterday}",
                                         headers=world.headers[actor], data={"shopId": "A"},
                                         files={"file": ("empty.png", b"", "image/png")})
        assert_error(empty_upload, "CHAT_READ_ONLY", 409)
        for bad in ("2026-02-30", "20261202", "not-a-date", ""):
            assert_error(_send(world, actor=actor, suffix=f"?date={bad}"), "VALIDATION_ERROR", 422)
            assert_error(_upload(world, actor=actor, suffix=f"?date={bad}"), "VALIDATION_ERROR", 422)
    assert world.sql("SELECT * FROM chat_messages") == before
    assert world.sql("SELECT * FROM chat_files") == []
    assert not client.app.state.settings.proof_dir.exists()


def test_inactive_shop_chat_is_read_only_for_employees_and_managers(client):
    world = M2World(client)
    _grant(world)
    upload = _upload(world)
    assert upload.status_code == 201, upload.text
    file_id = upload.json()["fileId"]
    assert _send(world, files=[file_id]).status_code == 201
    world.sql("UPDATE shops SET status='inactive' WHERE id='A'")
    for actor in ("e0", "m0", "m1", "m2"):
        shops = world.call(actor, "GET", "/chat/shops")
        assert shops.status_code == 200, shops.text
        assert next(row for row in shops.json()["items"] if row["shopId"] == "A")["canSend"] is False
        listing = world.call(actor, "GET", "/chat/messages?shopId=A")
        assert listing.status_code == 200, listing.text
        assert listing.json()["sendableShopIds"] == []
        assert len(listing.json()["items"]) == 1
        assert_error(_send(world, actor=actor), "CHAT_READ_ONLY", 409)
        assert_error(_upload(world, actor=actor), "CHAT_READ_ONLY", 409)
        assert world.call(actor, "GET", f"/chat/files/{file_id}").content == _image()
    assert len(world.sql("SELECT * FROM chat_messages")) == 1
    assert len(world.sql("SELECT * FROM chat_files")) == 1


def test_chat_before_after_cursor_pages_have_no_gaps_or_duplicates(client):
    world = M2World(client)
    _grant(world, shops=("A", "B"))
    today = datetime.now(BEIJING).date().isoformat()
    for index in range(205):
        world.sql("INSERT INTO chat_messages(conversation_id,shop_id,sender_id,text,files_json,date,created_at) SELECT 'shop:'||shop_id,shop_id,sender_id,text,files_json,date,created_at FROM (SELECT ? shop_id,? sender_id,? text,? files_json,? date,? created_at)",
                  ("A" if index % 2 else "B", "e0", f"消息 {index}", "[]", today, index + 1))
    pages = []
    suffix = ""
    while True:
        response = world.call("e0", "GET", "/chat/messages?shopId=all" + suffix)
        assert response.status_code == 200, response.text
        data = response.json()
        ids = [row["id"] for row in data["items"]]
        assert ids == sorted(ids) and len(ids) <= 100
        assert data["cursor"] == ids[-1] and data["oldestCursor"] == ids[0]
        pages.append(ids)
        if not data["hasMore"]:
            break
        suffix = f"&before={data['oldestCursor']}"
    assert [len(page) for page in pages] == [100, 100, 5]
    assert sorted(identifier for page in pages for identifier in page) == list(range(1, 206))
    collected, after = [1], 1
    while True:
        data = world.call("e0", "GET", f"/chat/messages?shopId=all&after={after}").json()
        ids = [row["id"] for row in data["items"]]
        assert ids == sorted(ids) and all(identifier > after for identifier in ids)
        collected.extend(ids)
        after = data["cursor"]
        if not data["hasMore"]:
            break
    assert collected == list(range(1, 206))
    empty = world.call("e0", "GET", "/chat/messages?shopId=all&after=205").json()
    assert empty["items"] == [] and empty["hasMore"] is False
    assert empty["cursor"] == 205 and empty["oldestCursor"] is None
    huge = 10 ** 40
    far_after = world.call("e0", "GET", f"/chat/messages?shopId=all&after={huge}")
    assert far_after.status_code == 200, far_after.text
    assert far_after.json()["items"] == [] and far_after.json()["cursor"] == huge
    far_before = world.call("e0", "GET", f"/chat/messages?shopId=all&before={huge}")
    assert far_before.status_code == 200, far_before.text
    assert [row["id"] for row in far_before.json()["items"]] == list(range(106, 206))
    assert_error(world.call("e0", "GET", "/chat/messages?shopId=A&before=2&after=1"), "VALIDATION_ERROR", 422)


def test_chat_keyword_search_and_all_view_never_expand_shop_permissions(client):
    world = M2World(client)
    _grant(world, shops=("A", "B"))
    world.sql("UPDATE users SET name='张三',username='张三' WHERE id='m0'")
    for shop, text in (("A", "中文退款"), ("B", "literal %_ <script>never-run</script>"), ("C", "中文秘密")):
        response = _send(world, actor="m0", shop=shop, text=text)
        assert response.status_code == 201, response.text
    for query, expected in (("中文", ["A", "C"]), ("%25_", ["B"]), ("张三", ["A", "B", "C"]), ("unmatched", [])):
        response = world.call("e0", "GET", f"/chat/messages?shopId=all&q={query}")
        assert response.status_code == 200, response.text
        data = response.json()
        assert data["accessibleShopIds"] == ["A", "B", "C"]
        assert [item["shopId"] for item in data["items"]] == expected
    literal = world.call("e0", "GET", "/chat/messages?shopId=B&q=%25_").json()["items"]
    assert literal[0]["text"] == "literal %_ <script>never-run</script>"
    manager = world.call("m2", "GET", "/chat/messages?shopId=all&q=中文").json()
    assert manager["accessibleShopIds"] == ["A", "B", "C"]
    assert [item["shopId"] for item in manager["items"]] == ["A", "C"]
    assert world.call("e0", "GET", "/chat/messages?shopId=C").status_code == 200
    assert_error(world.call("e0", "GET", "/chat/messages?shopId=missing"), "NOT_FOUND", 404)


def test_chat_request_id_concurrency_replays_one_message_and_rechecks_access(client):
    world = M2World(client)
    _grant(world)
    key = uuid4().hex
    with ThreadPoolExecutor(max_workers=8) as pool:
        responses = list(pool.map(lambda _: _send(world, text="并发唯一", key=key), range(12)))
    assert all(response.status_code == 201 for response in responses), [response.text for response in responses]
    expected = responses[0].json()
    assert all(response.json() == expected for response in responses)
    assert len(world.sql("SELECT * FROM chat_messages")) == 1
    assert len(world.sql("SELECT * FROM idempotency_keys WHERE user_id='e0' AND request_id=?", (key,))) == 1
    assert len(world.sql("SELECT * FROM audit_logs WHERE action='chat.send'")) == 1
    assert _send(world, text="并发唯一", key=key).json() == expected
    assert_error(_send(world, text="改变请求", key=key), "VERSION_CONFLICT", 409)
    _evict(world)
    assert _send(world,text="并发唯一",key=key).json()==expected
    world.sql("UPDATE users SET status='disabled' WHERE id='e0'")
    assert_error(_send(world,text="并发唯一",key=key),"ACCOUNT_NOT_APPROVED",403)
    world.sql("DELETE FROM sessions WHERE user_id='e0'")
    assert_error(_send(world, text="并发唯一", key=key), "AUTH_REQUIRED", 401)
    assert len(world.sql("SELECT * FROM chat_messages")) == 1
