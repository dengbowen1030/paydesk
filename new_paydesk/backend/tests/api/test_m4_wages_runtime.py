from concurrent.futures import ThreadPoolExecutor
import json

from m4_helpers import M4World
from m2_helpers import assert_error


def test_wage_difference_refresh_zero_and_frozen_publication(client, monkeypatch):
    w = M4World(client, monkeypatch)
    # Adjustment-only wages are valid; an empty employee-month is not.
    base = w.adjustment(100000).json()["adjustment"]
    confirmed = w.confirm()
    assert confirmed.status_code == 200, confirmed.text
    original = confirmed.json()["statement"]
    assert original["amountCents"] == 100000
    published = w.call("m0", "POST", f"/wages/statements/{original['id']}/publish", {"version": 1, "reason": "公布"})
    assert published.status_code == 200, published.text
    frozen = w.sql("SELECT amount_cents,target_total_cents,snapshot_json FROM wage_statements WHERE id=?", (original["id"],))[0]
    extra = w.adjustment(10000).json()["adjustment"]
    first = w.confirm().json()["statement"]
    assert first["amountCents"] == 10000
    update = {"shopId": "A", "employeeId": "e0", "date": "2026-12-02", "type": "临时奖惩", "nature": "bonus", "amountCents": 20000, "version": 1, "reason": "更正"}
    assert w.call("m0", "PATCH", f"/adjustments/{extra['id']}", update).status_code == 200
    stale = w.wage_detail()
    assert stale["pendingIsStale"]
    assert len(w.sql("SELECT * FROM wage_statements WHERE published_at IS NULL AND cancelled_at IS NULL")) == 1
    assert_error(w.call("m0", "POST", f"/wages/statements/{first['id']}/publish", {"version": 1, "reason": "旧单"}), "WAGE_STATEMENT_STALE")
    refreshed = w.confirm().json()
    assert refreshed["outcome"] == "refreshed_difference"
    assert refreshed["statement"]["amountCents"] == 20000
    assert refreshed["cancelledStatementId"] == first["id"]
    assert w.call("m0", "POST", f"/adjustments/{extra['id']}/void", {"version": 2, "reason": "撤销奖扣"}).status_code == 200
    zero = w.confirm().json()
    assert zero["outcome"] == "cancelled_zero_difference" and zero["statement"] is None
    assert w.sql("SELECT amount_cents,target_total_cents,snapshot_json FROM wage_statements WHERE id=?", (original["id"],))[0] == frozen
    assert not w.sql("SELECT * FROM wage_statements WHERE kind='difference' AND amount_cents=0")
    own = w.call("e0", "GET", "/wages").json()
    assert own["role"] == "employee" and own["items"][0]["totalAmountCents"] == 100000
    assert set(own["items"][0]) == {"month", "totalAmountCents", "lastPublishedAt"}
    assert w.call("e1", "GET", "/wages").json()["items"] == []


def test_payment_limits_void_and_negative_recovery(client, monkeypatch):
    w = M4World(client, monkeypatch)
    base = w.adjustment(100000).json()["adjustment"]
    original = w.confirm().json()["statement"]
    body = {"version": 1, "amountCents": 40000, "paidOn": w.date, "method": "bank", "reason": "发放"}
    assert_error(w.call("m0", "POST", f"/wages/statements/{original['id']}/payments", body), "WAGE_PAYMENT_INVALID")
    pub = w.call("m0", "POST", f"/wages/statements/{original['id']}/publish", {"version": 1, "reason": "公布"}).json()["statement"]
    body["version"] = pub["version"]
    paid = w.call("m0", "POST", f"/wages/statements/{pub['id']}/payments", body)
    assert paid.status_code == 201, paid.text
    statement = paid.json()["statement"]
    assert statement["paidCents"] == 40000 and statement["remainingCents"] == 60000
    assert_error(w.call("m0", "POST", f"/wages/statements/{pub['id']}/payments", {**body, "version": statement["version"], "amountCents": 60001}), "WAGE_PAYMENT_EXCEEDED")
    voided = w.call("m0", "POST", f"/wages/statements/{pub['id']}/payments/{statement['payments'][0]['id']}/void", {"version": statement["version"], "reason": "作废流水"})
    assert voided.status_code == 200, voided.text
    assert voided.json()["statement"]["paidCents"] == 0
    assert w.call("m0", "POST", f"/adjustments/{base['id']}/void", {"version": 1, "reason": "撤回奖金"}).status_code == 200
    # A published month may legitimately become zero after voiding its final source.
    negative = w.confirm().json()["statement"]
    assert negative["amountCents"] == -100000 and negative["recoveryRequired"]
    negative = w.call("m0", "POST", f"/wages/statements/{negative['id']}/publish", {"version": 1, "reason": "公布负差额"}).json()["statement"]
    assert_error(w.call("m0", "POST", f"/wages/statements/{negative['id']}/payments", {**body, "version": negative["version"]}), "WAGE_PAYMENT_INVALID")
