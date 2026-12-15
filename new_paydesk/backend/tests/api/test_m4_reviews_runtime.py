import json
import pytest
from m4_helpers import M4World
from m2_helpers import assert_error


def test_review_draft_confirm_and_readiness(client, monkeypatch):
    w = M4World(client, monkeypatch)
    shift = w.enter(shops=["A", "B"])
    for shop in ("A", "B"):
        w.proof(shift, shop=shop)
        w.proof(shift, shop=shop, phase="end")
    draft = w.review(shift, action="draft")
    assert draft.status_code == 200, draft.text
    assert draft.json()["shops"][0]["status"] == "pending"
    first = w.review(shift).json()
    assert not first["ready"]
    assert first["shops"][0]["commuteDiffCents"] == 100000
    last = w.review(shift, "B").json()
    assert last["ready"]
    assert last["shops"][0]["version"] == 2
    overview = w.call("m0", "GET", f"/reviews/overview?date={w.date}&shopId=A").json()
    assert overview["todayBeijing"] == w.date
    assert overview["items"][0]["checkedShopCount"] == 2
    assert len(w.sql("SELECT * FROM review_events")) == 3


def test_overview_checks_each_shop_with_current_proofs_and_target_entries_only(client, monkeypatch):
    w = M4World(client, monkeypatch)
    target = w.ready(actor="e1", shops=["A", "B"])
    w.at("2026-12-02T13:10:00+08:00")
    source = w.ready(slot="afternoon")
    entry = w.business(source, target)
    path = f"/business-entries/{entry['id']}/review"

    def overview():
        result = w.call("m0", "GET", f"/reviews/overview?date={w.date}")
        assert result.status_code == 200, result.text
        by_id = {item["shift"]["id"]: item for item in result.json()["items"]}
        assert by_id[source["id"]]["ready"]
        assert by_id[source["id"]]["shopStatuses"] == [{"shopId": "A", "checked": True, "needsResubmit": False}]
        return by_id[target["id"]]

    row = overview()
    assert row["checkedShopCount"] == 2 and not row["ready"] and row["pendingBusinessCount"] == 1
    assert row["shopStatuses"] == [
        {"shopId": "A", "checked": False, "needsResubmit": False},
        {"shopId": "B", "checked": True, "needsResubmit": False},
    ]
    body = {"action": "reject", "version": entry["version"], "reason": "退回"}
    rejected = w.call("m0", "POST", path, body).json()["entry"]
    assert overview()["shopStatuses"] == [
        {"shopId": "A", "checked": False, "needsResubmit": True},
        {"shopId": "B", "checked": True, "needsResubmit": False},
    ]
    pending = w.call("m0", "POST", path, dict(body, action="reset", version=rejected["version"])).json()["entry"]
    assert overview()["shopStatuses"] == row["shopStatuses"]
    assert w.call("m0", "POST", path, dict(body, action="confirm", version=pending["version"])).status_code == 200
    assert overview()["ready"]
    assert w.revise_proof(target, "B").status_code == 200
    row = overview()
    assert not row["ready"] and row["checkedShopCount"] == 1 and row["confirmedBusinessCount"] == 1
    assert row["shopStatuses"] == [
        {"shopId": "A", "checked": True, "needsResubmit": False},
        {"shopId": "B", "checked": False, "needsResubmit": False},
    ]


def test_manager_can_withdraw_rejection_once_without_approving_or_restarting_edit_window(client, monkeypatch):
    w = M4World(client, monkeypatch)
    shift = w.ready()
    entry = w.business(shift)
    path = f"/business-entries/{entry['id']}/review"
    body = {"action": "reject", "version": entry["version"], "reason": "截图不完整"}
    rejected = w.call("m0", "POST", path, body).json()["entry"]
    undo = {"action": "reset", "version": rejected["version"], "reason": "撤回退回"}
    assert_error(w.call("e0", "POST", path, undo), "FORBIDDEN", 403)
    assert_error(w.call("m0", "POST", path, dict(undo, version=entry["version"])), "REVIEW_CONFLICT")
    assert_error(w.call("m0", "POST", path, dict(undo, action="confirm")), "REVIEW_CONFLICT")
    result = w.call("m0", "POST", path, undo, "withdraw-rejected-once")
    assert result.status_code == 200, result.text
    assert w.call("m0", "POST", path, undo, "withdraw-rejected-once").json() == result.json()
    pending = result.json()["entry"]
    assert pending["checkedStatus"] == "pending" and pending["rejectionReason"] is None
    assert pending["editExpiresAt"] == entry["editExpiresAt"]
    assert pending["version"] == rejected["version"] + 1
    assert_error(w.call("m0", "POST", path, dict(undo, version=pending["version"])), "REVIEW_CONFLICT")
    assert not w.payroll(shift)["readyForSnapshot"]
    assert [item["after"]["action"] for item in pending["reviewHistory"]] == ["reset", "reject"]
    assert pending["reviewHistory"][0]["before"]["rejectionReason"] == body["reason"]
    audit = w.sql("SELECT before_json FROM audit_logs WHERE action='review.business' ORDER BY id DESC")
    assert len(audit) == 2 and json.loads(audit[0]["before_json"])["rejectionReason"] == body["reason"]


@pytest.mark.parametrize("phase", ["start", "end"])
def test_review_requires_both_proofs(client, monkeypatch, phase):
    w = M4World(client, monkeypatch)
    shift = w.enter()
    w.proof(shift, phase=phase)
    assert_error(w.review(shift), "REVIEW_INCOMPLETE")
    assert not w.sql("SELECT * FROM review_shops")


def test_review_rejects_old_proof_version_and_business_state(client, monkeypatch):
    w = M4World(client, monkeypatch)
    shift = w.ready()
    proof = w.sql("SELECT * FROM proofs WHERE phase='start'")[0]
    changed = w.call("m0", "POST", "/proofs/save-batch", w.proof_body(shift, proof["main_file"], version=1, reason="修订"))
    assert changed.status_code == 200, changed.text
    detail = w.call("m0", "GET", f"/shifts/{shift['id']}/review").json()
    assert not detail["ready"] and detail["shops"][0]["proofChangedSinceReview"]
    assert_error(w.call("m0", "PUT", f"/shifts/{shift['id']}/reviews/shops/A", {
        "action": "confirm", "version": detail["shops"][0]["version"], "startCents": 10000, "endCents": 110000,
        "proofVersions": {"start": 1, "end": 1}, "reason": "旧图"}), "REVIEW_PROOF_STALE")
    assert w.review(shift).status_code == 200
    entry = w.business(shift)
    for action, state in (("confirm", "confirmed"), ("reset", "pending")):
        result = w.call("m0", "POST", f"/business-entries/{entry['id']}/review", {"action": action, "version": entry["version"], "reason": "核对业务"})
        assert result.status_code == 200, result.text
        entry = result.json()["entry"]
        assert entry["checkedStatus"] == state
        assert entry["isAttributedToShift"]
    assert len(entry["reviewHistory"]) == 2


def test_review_money_safety_and_nested_legacy_history(client, monkeypatch):
    w = M4World(client, monkeypatch)
    shift = w.enter()
    safe = 9007199254740991
    assert w.review(shift, action="draft", start=safe, end=safe).status_code == 200
    assert_error(w.review(shift, action="draft", start=safe + 1), "VALIDATION_ERROR", 422)
    assert w.sql("SELECT version FROM review_shops")[0]["version"] == 1
    w.sql("INSERT INTO review_events(entity_type,entity_id,actor_id,reason,before_json,after_json,created_at) VALUES('shop',?,'m0','旧数据',NULL,?,?)", (shift["id"] + "/A", json.dumps({"nested": {"amountCents": safe + 1}}), w.now))
    assert_error(w.call("m0", "GET", f"/shifts/{shift['id']}/review"), "VALIDATION_ERROR", 422)


def test_review_saves_amount_parts_without_inventing_legacy_details(client, monkeypatch):
    w = M4World(client, monkeypatch)
    shift = w.ready()
    path = f"/shifts/{shift['id']}/reviews/shops/A"
    previous = w.call("m0", "GET", f"/shifts/{shift['id']}/review").json()["shops"][0]
    assert previous["startCents"] == 10000 and previous["startShippedCents"] is None
    body = {"action": "draft", "version": previous["version"], "proofVersions": previous["currentProofVersions"],
            "startShippedCents": 29, "endShippedCents": 500, "endTradedCents": 0, "reason": "分项核对"}
    draft = w.call("m0", "PUT", path, body).json()["shops"][0]
    assert draft["startCents"] is None and draft["startShippedCents"] == 29 and draft["endCents"] == 500
    body.update(action="confirm", version=draft["version"])
    assert_error(w.call("m0", "PUT", path, body), "VALIDATION_ERROR", 422)
    body.update(startTradedCents=71)
    assert_error(w.call("m0", "PUT", path, dict(body, startCents=101)), "VALIDATION_ERROR", 422)
    assert_error(w.call("m0", "PUT", path, dict(body, startCents=0, startTradedCents=-29)), "VALIDATION_ERROR", 422)
    checked = w.call("m0", "PUT", path, body).json()["shops"][0]
    assert checked["startCents"] == 100 and checked["commuteDiffCents"] == 400
    assert checked["history"][0]["after"]["startTradedCents"] == 71
    assert w.payroll(shift)["shops"][0]["commuteCents"] == 400
    same = w.review(shift, start=100, end=500).json()["shops"][0]
    assert same["startShippedCents"] == 29 and same["endTradedCents"] == 0
    changed = w.review(shift, start=200, end=500).json()["shops"][0]
    assert changed["startShippedCents"] is changed["startTradedCents"] is None
    assert changed["endShippedCents"] == 500 and changed["endTradedCents"] == 0
    assert w.revise_proof(shift).status_code == 200
    invalid = w.call("m0", "GET", f"/shifts/{shift['id']}/review").json()["shops"][0]
    assert invalid["status"] == "pending" and invalid["history"][0]["after"]["endShippedCents"] == 500


def test_rejected_business_must_be_resubmitted_and_reviewed(client, monkeypatch):
    w = M4World(client, monkeypatch)
    target = w.ready(actor="e1")
    w.at("2026-12-02T13:10:00+08:00")
    shift = w.ready(slot="afternoon")
    entry = w.business(shift, target)
    path = f"/business-entries/{entry['id']}"
    body = {"action": "reject", "version": entry["version"], "reason": "截图不清晰"}
    assert_error(w.call("m0", "POST", path + "/review", dict(body, reason=" ")), "VALIDATION_ERROR", 422)
    rejected = w.call("m0", "POST", path + "/review", body).json()["entry"]
    assert rejected["checkedStatus"] == "pending" and rejected["rejectionReason"] == body["reason"]
    assert not w.payroll(target)["readyForSnapshot"]
    assert_error(w.snapshot(target), "PAYROLL_NOT_READY")
    approved = dict(body, action="confirm", version=rejected["version"])
    assert_error(w.call("m0", "POST", path + "/review", approved), "REVIEW_CONFLICT")
    def read_entry(actor, roster):
        return w.call(actor, "GET", f"/shifts/{roster['id']}/business-entries").json()["items"][0]
    assert read_entry("e0", shift)["rejectionReason"] == body["reason"]
    assert read_entry("e1", target)["rejectionReason"] is None
    revision = w.business_body(shift, target, entry["fileIds"][0], version=rejected["version"], reason="已核实", amount=3100)
    saved = w.call("e0", "PUT", path, revision).json()["entry"]
    assert saved["rejectionReason"] is None and saved["firstSubmittedAt"] == entry["firstSubmittedAt"]
    assert not w.payroll(target)["readyForSnapshot"]
    result = w.call("m0", "POST", path + "/review", dict(approved, version=saved["version"]))
    assert result.status_code == 200, result.text
    assert w.payroll(target)["readyForSnapshot"]


def test_rejection_cannot_restart_edit_window_or_clear_on_failed_correction(client, monkeypatch):
    w = M4World(client, monkeypatch)
    shift = w.ready()
    entry = w.business(shift)
    path = f"/business-entries/{entry['id']}"
    body = {"action": "reject", "version": entry["version"], "reason": "金额与凭证不符"}
    w.at(w.now + 86399)
    first = w.call("m0", "POST", path + "/review", body, "reject-business-replay")
    assert first.status_code == 200, first.text
    assert w.call("m0", "POST", path + "/review", body, "reject-business-replay").json() == first.json()
    rejected = first.json()["entry"]
    assert len(rejected["reviewHistory"]) == 1
    assert rejected["editExpiresAt"] == entry["editExpiresAt"]
    revision = w.business_body(shift, shift, entry["fileIds"][0], version=rejected["version"], reason="更正金额", amount=2000)
    w.at(w.now + 1)
    assert_error(w.call("e0", "PUT", path, revision), "ARTIFACT_EDIT_EXPIRED", 403)
    assert_error(w.call("m0", "PUT", path, dict(revision, version=entry["version"])), "VERSION_CONFLICT")
    still_rejected = w.call("e0", "GET", f"/shifts/{shift['id']}/business-entries").json()["items"][0]
    assert not still_rejected["canEdit"] and still_rejected["rejectionReason"] == body["reason"]
    corrected = w.call("m0", "PUT", path, revision).json()["entry"]
    assert corrected["checkedStatus"] == "pending" and corrected["rejectionReason"] is None
    assert corrected["editExpiresAt"] == entry["editExpiresAt"]
    assert not w.payroll(shift)["readyForSnapshot"]
