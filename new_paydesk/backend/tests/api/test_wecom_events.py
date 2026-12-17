"""Exercise notification transitions via isolated SQLite and a fake WeCom transport."""
import json
from uuid import uuid4

from fastapi.testclient import TestClient
import pytest

from app.core.config import Settings
from app.main import create_app
from app.services import wecom
from m3_helpers import image_bytes
from m4_helpers import M4World


@pytest.fixture
def world(tmp_path, monkeypatch):
    sent = []
    monkeypatch.setattr(wecom, "start_worker", lambda app: None)
    monkeypatch.setattr(wecom, "send_message", lambda url, payload: sent.append(payload))
    settings = Settings(
        db_path=tmp_path / "events.sqlite3",
        wecom_webhook_url="https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=synthetic-test-key",
    )
    with TestClient(create_app(settings)) as client:
        w = M4World(client, monkeypatch, employees=3)
        w.sent = sent
        w.worker = wecom.WecomWorker(client.app)
        yield w


def configure(world):
    routes = {"refund": "env", "salary_transfer": "env", "review_extras": "env", "daily_summary": "env", "alert": None}
    world.sql("UPDATE wecom_config SET routes_json=? WHERE id=1", (json.dumps(routes),))


def rows(world):
    return world.sql("SELECT * FROM wecom_outbox ORDER BY rowid")


def content(row):
    assert "私密" not in row["payload_json"] and "synthetic-test-key" not in row["payload_json"]
    messages = json.loads(row["payload_json"])["messages"]
    if row["kind"] in {"review_extras", "salary_transfer"}:
        assert len(messages) == 1 and "fileId" not in row["payload_json"]
    return messages[0]["markdown"]["content"]


def write(world, actor, method, path, body, key=None):
    response = world.call(actor, method, path, body, key)
    assert response.status_code == 200, response.text
    return response.json()


def salary_body(world, shift):
    entry_id = uuid4().hex
    upload = world.upload("e0", "business-entries", shift=shift, entry_id=entry_id)
    assert upload.status_code == 201, upload.text
    return "/business-entries/" + entry_id, {
        "version": 0, "sourceShiftId": shift["id"], "shopId": "A", "type": "salaryTransfer",
        "amountCents": 1300, "salaryDirection": "senderPlus", "targetEmployeeId": "e1",
        "attributionMode": "employee", "note": "私密备注", "fileIds": [upload.json()["fileId"]],
    }


def extras_body():
    return {
        "version": 1, "action": "draft", "reason": "私密原因", "proofVersions": {"start": 1, "end": 1},
        "startShippedCents": 91919, "startTradedCents": 200, "startExtraCents": 1000,
        "startExtraItems": [{"name": "补差", "amountCents": 500}, {"name": "手续费", "amountCents": -250}],
        "endShippedCents": 121212, "endTradedCents": 300, "endExtraCents": -25, "endExtraItems": [],
    }


def test_legacy_webhook_does_not_opt_in_to_salary_and_extras(world):
    shift = world.ready()
    path, body = salary_body(world, shift)
    write(world, "e0", "PUT", path, body)
    write(world, "m0", "POST", path + "/review", {"version": 1, "action": "confirm", "reason": "确认"})
    write(world, "m0", "PUT", f"/shifts/{shift['id']}/reviews/shops/A", extras_body())
    assert rows(world) == []


def test_refund_edits_replace_pending_delivery_and_only_resend_changed_images(world):
    shift = world.enter()
    entry = world.business(shift)
    path = "/business-entries/" + entry["id"]
    body = world.business_body(shift, shift, entry["fileIds"][0], version=1, reason="私密原因", amount=4412)
    write(world, "e0", "PUT", path, body, "refund-update-once")
    write(world, "e0", "PUT", path, body, "refund-update-once")
    assert [row["status"] for row in rows(world)] == ["cancelled", "pending"]
    for _ in range(3):
        world.worker.tick(now=world.now)
    assert [message["msgtype"] for message in world.sent] == ["markdown", "image"]
    assert "44.12" in world.sent[0]["markdown"]["content"]
    body.update(version=2, note="私密备注")
    write(world, "e0", "PUT", path, body)
    assert len(rows(world)) == 2
    body.update(version=3, amountCents=4321)
    write(world, "e0", "PUT", path, body)
    changed = rows(world)[-1]
    assert "退款更正" in content(changed) and "原退款金额：44.12" in content(changed)
    assert "现退款金额：43.21" in content(changed)
    assert len(json.loads(changed["payload_json"])["messages"]) == 1
    world.worker.tick(now=world.now)
    image = world.upload("e0", "business-entries", shift=shift, entry_id=entry["id"], payload=image_bytes(color="blue"))
    body.update(version=4, fileIds=[image.json()["fileId"]])
    write(world, "e0", "PUT", path, body)
    changed = rows(world)[-1]
    assert "截图已更新" in content(changed)
    assert json.loads(changed["payload_json"])["messages"][1:] == [{"fileId": image.json()["fileId"]}]
    body.update(version=5, type="transfer")
    write(world, "e0", "PUT", path, body)
    assert rows(world)[-2]["status"] == "cancelled"
    assert "改为转账" in content(rows(world)[-1])
    assert "fileId" not in rows(world)[-1]["payload_json"]
    body.update(version=6, type="refund")
    write(world, "e0", "PUT", path, body)
    assert "改为退款" in content(rows(world)[-1])
    assert image.json()["fileId"] in rows(world)[-1]["payload_json"]


def test_refund_changed_to_nonrefund_before_delivery_is_silent(world):
    shift = world.enter()
    entry = world.business(shift)
    body = world.business_body(shift, shift, entry["fileIds"][0], version=1, reason="改分类", kind="cost")
    write(world, "e0", "PUT", "/business-entries/" + entry["id"], body)
    world.worker.tick(now=world.now)
    assert [row["status"] for row in rows(world)] == ["cancelled"]
    assert not world.sent


def test_refund_withdrawal_during_first_send_enqueues_only_a_correction(world, monkeypatch):
    entry = world.business(world.enter())
    path = "/business-entries/" + entry["id"] + "/withdraw"
    with monkeypatch.context() as temporary:
        def send(url, message):
            world.sent.append(message)
            write(world, "e0", "POST", path, {"version": 1, "reason": "私密撤回原因"})
        temporary.setattr(wecom, "send_message", send)
        world.worker.tick(now=world.now)
    world.worker.tick(now=world.now)
    original, correction = rows(world)
    assert original["status"] == "cancelled" and correction["status"] == "sent"
    assert "退款已撤回" in content(correction) and "30.25" in content(correction)
    assert [message["msgtype"] for message in world.sent] == ["markdown", "markdown"]


def test_an_incomplete_historical_outbox_payload_cannot_block_corrections(world):
    shift = world.enter()
    entry = world.business(shift)
    world.sql("UPDATE wecom_outbox SET payload_json='{}',message_index=1,status='partial'")
    body = world.business_body(shift, shift, entry["fileIds"][0], version=1, reason="更正", amount=1700)
    write(world, "e0", "PUT", "/business-entries/" + entry["id"], body)
    old, correction = rows(world)
    assert old["status"] == "cancelled" and old["payload_json"] == "{}"
    assert "现退款金额：17.00" in content(correction)
    assert entry["fileIds"][0] in correction["payload_json"]


def test_refund_correction_uses_last_delivered_version_and_only_missing_images(world):
    shift = world.enter()
    entry_id = uuid4().hex
    path = "/business-entries/" + entry_id
    files = [world.upload("e0", "business-entries", shift=shift, entry_id=entry_id,
                          payload=image_bytes(color=color)).json()["fileId"] for color in ("blue", "red")]
    body = world.business_body(shift, shift, files[0], amount=1300)
    body["fileIds"] = files
    write(world, "e0", "PUT", path, body)
    world.worker.tick(now=world.now)
    world.worker.tick(now=world.now)
    assert [msg["msgtype"] for msg in world.sent] == ["markdown", "image"]
    for version, amount in ((1, 1400), (2, 1500)):
        write(world, "e0", "PUT", path, dict(body, version=version, amountCents=amount, reason="更正"))
    prior, skipped, current = rows(world)
    assert prior["status"] == skipped["status"] == "cancelled"
    assert "原退款金额：13.00" in content(current) and "现退款金额：15.00" in content(current)
    assert "14.00" not in content(current)
    assert json.loads(current["payload_json"])["messages"][1:] == [{"fileId": files[1]}]
    world.worker.tick(now=world.now)
    world.worker.tick(now=world.now)
    assert world.sent[-1] == wecom.prepare_image(image_bytes(color="red"))


@pytest.mark.parametrize("status,progress,stop", [("failed", 0, "withdraw"), ("partial", 1, "convert")])
def test_failed_refund_update_cannot_be_retried_after_withdrawal_or_conversion(world, status, progress, stop):
    shift = world.enter()
    entry = world.business(shift)
    path = "/business-entries/" + entry["id"]
    body = world.business_body(shift, shift, entry["fileIds"][0], version=1, reason="更正", amount=2300)
    write(world, "e0", "PUT", path, body)
    world.sql("UPDATE wecom_outbox SET status=?,message_index=?,last_error='此前发送失败' WHERE kind='refund_update'",
              (status, progress))
    if stop == "withdraw":
        write(world, "e0", "POST", path + "/withdraw", {"version": 2, "reason": "撤回"})
    else:
        write(world, "e0", "PUT", path, dict(body, version=2, type="transfer"))
    events = rows(world)
    assert [row["status"] for row in events[:2]] == ["cancelled", "cancelled"]
    assert events[1]["message_index"] == progress and "此前发送失败" in events[1]["last_error"]
    if progress:
        assert len(events) == 3 and "改为转账" in content(events[-1])
    else:
        assert len(events) == 2


def test_salary_status_direction_and_resubmission_are_versioned_without_private_data(world):
    configure(world)
    shift = world.enter()
    path, body = salary_body(world, shift)
    write(world, "e0", "PUT", path, body, "salary-notice-once")
    write(world, "e0", "PUT", path, body, "salary-notice-once")
    initial = content(rows(world)[0])
    assert "待核对" in initial and "e0 +13.00" in initial and "e1 -13.00" in initial
    assert shift["id"] not in initial and path.split("/")[-1] not in initial
    review = path + "/review"
    action = {"action": "reject", "version": 1, "reason": "私密退回原因"}
    write(world, "m0", "POST", review, action)
    write(world, "m0", "POST", review, dict(action, action="reset", version=2))
    write(world, "m0", "POST", review, dict(action, version=3))
    body.update(version=4, salaryDirection="senderMinus", reason="私密修改")
    write(world, "e0", "PUT", path, body)
    approved = dict(action, action="confirm", version=5)
    write(world, "m0", "POST", review, approved, "salary-approve-once")
    write(world, "m0", "POST", review, approved, "salary-approve-once")
    assert world.call("m0", "POST", review, approved).status_code == 409
    write(world, "m0", "POST", review, dict(action, action="reset", version=6))
    write(world, "e0", "POST", path + "/withdraw", {"version": 7, "reason": "私密撤回原因"})
    events = rows(world)
    assert len(events) == len({row["event_key"] for row in events}) == 8
    assert {row["kind"] for row in events} == {"salary_transfer"}
    assert len({row["subject"] for row in events}) == 1
    expected = ["已提交", "已退回", "已撤销退回", "已退回", "已重新提交", "核对通过", "已撤销核对", "已撤回"]
    assert all(state in content(event) for state, event in zip(expected, events))
    assert "e0 -13.00" in content(events[5]) and "e1 +13.00" in content(events[5])
    assert not world.sql("SELECT * FROM wage_adjustments")


def test_pending_salary_retry_orders_approval_without_blocking_unrelated_extras(world, monkeypatch):
    configure(world)
    shift = world.ready()
    path, body = salary_body(world, shift)
    write(world, "e0", "PUT", path, body)
    with monkeypatch.context() as temporary:
        def fail(url, message):
            raise OSError("temporary")
        temporary.setattr(wecom, "send_message", fail)
        world.worker.tick(now=world.now)
    write(world, "m0", "POST", path + "/review", {"action": "confirm", "version": 1, "reason": "通过"})
    write(world, "m0", "PUT", f"/shifts/{shift['id']}/reviews/shops/A", extras_body())
    world.worker.tick(now=world.now)
    assert len(world.sent) == 1 and "额外金额" in world.sent[0]["markdown"]["content"]
    world.worker.tick(now=world.now + 60)
    world.worker.tick(now=world.now + 60)
    assert len(world.sent) == 3 and "待核对" in world.sent[1]["markdown"]["content"]
    assert "核对通过" in world.sent[2]["markdown"]["content"]


def test_extras_follow_saved_drafts_confirmation_proof_invalidation_and_clear(world):
    configure(world)
    shift = world.ready()
    path = f"/shifts/{shift['id']}/reviews/shops/A"
    assert not rows(world)
    body = extras_body()
    # First return the previously checked, ordinary review to draft without extras.
    assert world.review(shift, action="draft").status_code == 200
    body.update(version=2)
    write(world, "m0", "PUT", path, body, "extras-draft-once")
    write(world, "m0", "PUT", path, body, "extras-draft-once")
    draft = content(rows(world)[0])
    assert "保存草稿" in draft and "上班额外：+12.50" in draft and "下班额外：-0.25" in draft
    assert "补差" in draft and "手续费" in draft and "919.19" not in draft and "1212.12" not in draft
    write(world, "m0", "PUT", path, dict(body, version=3, startShippedCents=12345))
    assert len(rows(world)) == 1
    write(world, "m0", "PUT", path, dict(body, version=4, action="confirm"))
    write(world, "m0", "PUT", path, dict(body, version=5))
    write(world, "m0", "PUT", path, dict(body, version=6, action="confirm"))
    start = world.sql("SELECT main_file FROM proofs WHERE phase='start'")[0]
    proof = world.proof_body(shift, start["main_file"], version=1, reason="私密凭证更正")
    write(world, "e0", "POST", "/proofs/save-batch", proof)
    body.update(version=8, proofVersions={"start": 2, "end": 1}, startExtraCents=None, endExtraCents=None,
                startExtraItems=[])
    write(world, "m0", "PUT", path, body)
    write(world, "m0", "PUT", path, dict(body, version=9, startExtraCents=0))
    events = rows(world)
    assert len(events) == 7 and {event["kind"] for event in events} == {"review_extras"}
    assert len({event["subject"] for event in events}) == 1
    expected = ["保存草稿", "核对通过", "已撤销核对", "核对通过", "核对失效", "已清空", "上班额外：0.00"]
    assert all(state in content(event) for state, event in zip(expected, events))


def test_long_extras_preserve_totals_without_mentions_or_oversized_messages(world):
    configure(world)
    shift = world.ready()
    body = extras_body()
    body["startExtraItems"] = [{"name": "<@all>\n" + "名" * 40, "amountCents": -100} for _ in range(100)]
    write(world, "m0", "PUT", f"/shifts/{shift['id']}/reviews/shops/A", body)
    text = content(rows(world)[0])
    assert len(text.encode("utf-8")) <= 4096
    assert "<@all>" not in text and "另有" in text
    assert "上班额外：-90.00" in text and "下班额外：-0.25" in text


def test_failed_review_rolls_back_salary_and_queue_together(world, monkeypatch):
    from app.api.v1 import m4_common

    configure(world)
    path, body = salary_body(world, world.enter())
    write(world, "e0", "PUT", path, body)
    before = rows(world)

    def fail(*args, **kwargs):
        assert args[0].execute("SELECT count(*) FROM wecom_outbox").fetchone()[0] == 2
        raise RuntimeError("late test failure")

    monkeypatch.setattr(m4_common, "remember", fail)
    with pytest.raises(RuntimeError, match="late test failure"):
        world.call("m0", "POST", path + "/review", {"action": "confirm", "reason": "通过", "version": 1})
    assert rows(world) == before
    assert not world.sql("SELECT * FROM salary_transfer_postings")
