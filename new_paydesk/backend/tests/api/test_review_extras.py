"""Signed proof extras affect the commute difference before commission is applied."""
import json

from m2_helpers import assert_error
from m4_helpers import M4World


def test_signed_extras_round_trip_through_review_history_payroll_and_frozen_wage(client, monkeypatch):
    w = M4World(client, monkeypatch)
    shift = w.ready()
    path = f"/shifts/{shift['id']}/reviews/shops/A"
    body = {
        "version": 1, "action": "confirm", "reason": "核对额外金额", "proofVersions": {"start": 1, "end": 1},
        "startShippedCents": 91525, "startTradedCents": 1600, "startExtraCents": 1000,
        "endShippedCents": 133625, "endTradedCents": 11300, "endExtraCents": -500,
    }
    result = w.call("m0", "PUT", path, body, "review-with-extra")
    assert result.status_code == 200, result.text
    assert w.call("m0", "PUT", path, body, "review-with-extra").json() == result.json()
    checked = w.call("m0", "GET", f"/shifts/{shift['id']}/review").json()["shops"][0]
    assert checked["startCents"] == 94125 and checked["endCents"] == 144425
    assert checked["commuteDiffCents"] == 50300
    assert checked["startExtraCents"] == 1000 and checked["endExtraCents"] == -500
    assert checked["history"][0]["before"]["startExtraCents"] is None
    assert checked["history"][0]["after"]["endExtraCents"] == -500
    payroll = w.payroll(shift)
    assert payroll["shops"][0]["previewCalculation"]["commuteCents"] == 50300
    assert payroll["totalPreviewCents"] == 33210  # 503 × 70% − 20
    assert w.snapshot(shift).status_code == 201
    assert w.wage_detail()["shiftCommissionCents"] == 33210

    # A legacy caller can submit the same totals without erasing their breakdown.
    legacy = w.review(shift, start=94125, end=144425, action="draft").json()["shops"][0]
    assert legacy["startExtraCents"] == 1000 and legacy["endExtraCents"] == -500
    body.update(version=legacy["version"], startExtraCents=-94000, endExtraCents=None)
    corrected = w.call("m0", "PUT", path, body).json()["shops"][0]
    assert corrected["startCents"] == -875 and corrected["endCents"] == 144925
    assert corrected["endExtraCents"] is None and corrected["commuteDiffCents"] == 145800
    audit = w.sql("SELECT before_json FROM audit_logs WHERE action='review.shop' ORDER BY id DESC")[0]
    assert json.loads(audit["before_json"])["endExtraCents"] == -500
    changed = w.payroll(shift)
    assert changed["stale"] and changed["totalSnapshotCents"] == 33210
    assert changed["shops"][0]["startCents"] == -875 and changed["totalPreviewCents"] == 100060


def test_extra_never_replaces_required_amounts_or_bypasses_money_validation(client, monkeypatch):
    w = M4World(client, monkeypatch)
    shift = w.ready()
    path = f"/shifts/{shift['id']}/reviews/shops/A"
    body = {
        "version": 1, "action": "draft", "reason": "补录额外金额", "proofVersions": {"start": 1, "end": 1},
        "startExtraCents": -1, "endShippedCents": 0, "endTradedCents": 0, "endExtraCents": 1,
    }
    draft = w.call("m0", "PUT", path, body).json()["shops"][0]
    assert draft["startExtraCents"] == -1 and draft["startCents"] is None
    assert draft["endCents"] == 1 and draft["commuteDiffCents"] is None
    assert_error(w.call("m0", "PUT", path, dict(body, version=2, startCents=-1)), "VALIDATION_ERROR", 422)
    body.update(action="confirm", version=2, startShippedCents=0, startTradedCents=0)
    limit = 9007199254740991
    for invalid in (
        {"startShippedCents": None}, {"startTradedCents": -1}, {"endShippedCents": -1},
        {"startCents": 0}, {"endCents": 2}, {"endExtraCents": 0.1}, {"endExtraCents": "1"},
        {"startExtraCents": -limit - 1}, {"endExtraCents": limit, "endShippedCents": 1},
        {"startExtraCents": -limit},  # Both totals are safe, but their difference overflows.
    ):
        assert_error(w.call("m0", "PUT", path, {**body, **invalid}), "VALIDATION_ERROR", 422)
    assert w.sql("SELECT version FROM review_shops")[0]["version"] == 2
    checked = w.call("m0", "PUT", path, dict(body, startExtraCents=0, endExtraCents=-1)).json()["shops"][0]
    assert checked["startExtraCents"] == 0 and checked["endCents"] == -1
    assert w.payroll(shift)["shops"][0]["commuteCents"] == -1


def test_named_extras_preserve_order_and_reach_history_commission_and_wages_once(client, monkeypatch):
    w = M4World(client, monkeypatch)
    shift = w.ready()
    path = f"/shifts/{shift['id']}/reviews/shops/A"
    start = [{"name": "补单", "amountCents": 305}, {"name": "抹零", "amountCents": -105},
             {"name": "补单", "amountCents": 0}]
    end = [{"name": "邮费", "amountCents": 700}, {"name": "冲正", "amountCents": -100}]
    body = {
        "version": 1, "action": "confirm", "reason": "核对项目", "proofVersions": {"start": 1, "end": 1},
        "startShippedCents": 91525, "startTradedCents": 1600, "startExtraCents": 1000,
        "endShippedCents": 133625, "endTradedCents": 11300, "endExtraCents": -500,
        "startExtraItems": [dict(start[0], name="  补单　"), *start[1:]], "endExtraItems": end,
        "startCents": 94325,  # End total is deliberately omitted and computed on the server.
    }
    assert_error(w.call("e0", "PUT", path, body), "FORBIDDEN", 403)
    assert_error(w.call("e0", "GET", f"/shifts/{shift['id']}/review"), "FORBIDDEN", 403)
    result = w.call("m0", "PUT", path, body, "confirm-item-list")
    assert result.status_code == 200, result.text
    assert w.call("m0", "PUT", path, body, "confirm-item-list").json() == result.json()
    checked = w.call("m0", "GET", f"/shifts/{shift['id']}/review").json()["shops"][0]
    assert checked["status"] == "checked" and checked["version"] == 2
    assert checked["startExtraItems"] == start and checked["endExtraItems"] == end
    assert checked["startExtraCents"] == 1000 and checked["endExtraCents"] == -500
    assert checked["startCents"] == 94325 and checked["endCents"] == 145025
    assert checked["commuteDiffCents"] == 50700
    assert checked["history"][0]["before"]["startExtraItems"] == []
    assert checked["history"][0]["after"]["startExtraItems"] == start
    assert checked["history"][0]["after"]["endExtraItems"] == end
    assert w.payroll(shift)["totalPreviewCents"] == 33490  # 507 × 70% − 20
    assert w.snapshot(shift).status_code == 201
    assert w.wage_detail()["shiftCommissionCents"] == 33490

    # Undo confirmation without losing either side. Then clear only the start list.
    reset = w.review(shift, start=94325, end=145025, action="draft").json()["shops"][0]
    assert reset["status"] == "pending" and reset["startExtraItems"] == start and reset["endExtraItems"] == end
    changed = dict(body, version=reset["version"], startExtraItems=[], startCents=94125)
    saved = w.call("m0", "PUT", path, changed).json()["shops"][0]
    assert saved["startExtraItems"] == [] and saved["endExtraItems"] == end
    assert saved["startExtraCents"] == 1000 and saved["commuteDiffCents"] == 50900
    assert saved["history"][0]["before"]["startExtraItems"] == start
    audit = w.sql("SELECT before_json FROM audit_logs WHERE action='review.shop' ORDER BY id DESC")[0]
    assert json.loads(audit["before_json"])["startExtraItems"] == start
    payroll = w.payroll(shift)
    assert payroll["stale"] and payroll["totalPreviewCents"] == 33630 and payroll["totalSnapshotCents"] == 33490


def test_old_three_field_client_cannot_drop_unseen_items_or_replay_a_clear(client, monkeypatch):
    w = M4World(client, monkeypatch)
    shift = w.ready()
    path = f"/shifts/{shift['id']}/reviews/shops/A"
    old = {
        "version": 1, "action": "confirm", "reason": "核对金额", "proofVersions": {"start": 1, "end": 1},
        "startShippedCents": 100, "startTradedCents": 50, "startExtraCents": -20,
        "endShippedCents": 200, "endTradedCents": 50, "endExtraCents": 0,
    }
    items = [{"name": "跨班退款", "amountCents": -200}]
    first = w.call("m0", "PUT", path, dict(old, startExtraItems=items)).json()["shops"][0]
    assert first["startCents"] == -70 and first["endExtraItems"] == []
    old.update(version=2, action="draft", startCents=130, endCents=250)
    request_id = "old-client-undo-review"
    saved = w.call("m0", "PUT", path, old, request_id)
    assert saved.status_code == 200, saved.text
    pending = saved.json()["shops"][0]
    assert pending["startExtraItems"] == items and pending["startCents"] == -70
    assert w.call("m0", "PUT", path, old, request_id).json() == saved.json()
    assert_error(w.call("m0", "PUT", path, dict(old, startExtraItems=[]), request_id), "VERSION_CONFLICT")
    old.update(version=3, action="confirm")
    assert_error(w.call("m0", "PUT", path, dict(old, startCents=131, startShippedCents=101)), "REVIEW_CONFLICT")
    assert_error(w.review(shift, start=130, end=250), "REVIEW_CONFLICT")
    checked = w.call("m0", "PUT", path, old).json()["shops"][0]
    assert checked["startExtraItems"] == items and checked["commuteDiffCents"] == 320


def test_named_extras_require_valid_items_and_safe_totals_even_in_drafts(client, monkeypatch):
    w = M4World(client, monkeypatch)
    shift = w.ready()
    path = f"/shifts/{shift['id']}/reviews/shops/A"
    item = {"name": "额" * 50, "amountCents": 1}
    body = {
        "version": 1, "action": "draft", "reason": "项目草稿", "proofVersions": {"start": 1, "end": 1},
        "startExtraItems": [dict(item, name=" " + item["name"] + " ")],
        "endShippedCents": 0, "endTradedCents": 0, "endExtraItems": [item],
    }
    pending = w.call("m0", "PUT", path, body).json()["shops"][0]
    assert pending["startExtraItems"] == [item] and pending["startCents"] is None
    assert pending["endCents"] == 1 and pending["commuteDiffCents"] is None
    body.update(version=2)
    limit = 9007199254740991
    for invalid in (
        None, {}, [{}], [{"name": "缺金额"}], [{"amountCents": 1}], [dict(item, name=" \t　")],
        [dict(item, name="额" * 51)], [dict(item, name=1)], [dict(item, other="unknown")],
        *([dict(item, amountCents=value)] for value in (None, True, 0.1, "1", limit + 1, -limit - 1)),
        [dict(item, amountCents=limit), item],
    ):
        assert_error(w.call("m0", "PUT", path, dict(body, startExtraItems=invalid)), "VALIDATION_ERROR", 422)
    for invalid in (
        {"startCents": 1}, {"action": "confirm"}, {"endCents": 0}, {"startExtraCents": limit},
        {"endShippedCents": limit}, {"startShippedCents": 0, "startTradedCents": 0,
                                     "startExtraItems": [dict(item, amountCents=-limit)]},
    ):
        assert_error(w.call("m0", "PUT", path, {**body, **invalid}), "VALIDATION_ERROR", 422)
    assert w.sql("SELECT version FROM review_shops")[0]["version"] == 2
    assert not w.payroll(shift)["readyForSnapshot"]
