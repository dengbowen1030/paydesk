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
