from m4_helpers import M4World
from m2_helpers import assert_error


def test_two_shop_snapshots_freeze_and_explicit_inputs_dirty(client, monkeypatch):
    w = M4World(client, monkeypatch)
    shift = w.ready(shops=["A", "B"])
    result = w.snapshot(shift)
    assert result.status_code == 201, result.text
    first = result.json()
    assert first["totalSnapshotCents"] == 136000
    assert [s["latestSnapshot"]["calculation"]["amountCents"] for s in first["shops"]] == [68000, 68000]
    w.sql("UPDATE users SET rate_bp=9000 WHERE id='e0'")
    w.sql("UPDATE payroll_settings SET ad_morning_cents=4000")
    frozen = w.payroll(shift)
    assert not frozen["stale"] and frozen["totalPreviewCents"] == 136000
    changed = w.call("m0", "PUT", f"/shifts/{shift['id']}/payroll/inputs", {"items": [
        {"shopId": "A", "version": 0, "rateBp": 1000, "adCents": 20000, "formulaId": "formula_v1"}], "reason": "按店覆盖"})
    assert changed.status_code == 200, changed.text
    assert changed.json()["stale"]
    assert changed.json()["totalPreviewCents"] == 58000
    regenerated = w.snapshot(shift)
    assert regenerated.status_code == 201, regenerated.text
    assert regenerated.json()["latestRevision"] == 2
    assert regenerated.json()["totalSnapshotCents"] == 58000
    rows = w.sql("SELECT revision,is_latest,amount_cents FROM payroll_shop_snapshots ORDER BY revision,shop_id")
    assert [r["is_latest"] for r in rows] == [0, 0, 1, 1]
    assert [r["amount_cents"] for r in rows] == [68000, 68000, -10000, 68000]
    week = w.call("m0", "GET", "/schedules/week?date=2026-12-02").json()
    displayed = next(x for x in week["items"] if x["id"] == shift["id"])["wageDisplay"]
    assert displayed["amountCents"] == 58000 and not displayed["stale"]
    assert set(displayed) == {"bookingShopId", "amountCents", "stale"}


def test_snapshot_readiness_and_optimistic_tokens(client, monkeypatch):
    w = M4World(client, monkeypatch)
    shift = w.ready()
    old = w.payroll(shift)
    entry = w.business(shift)
    assert_error(w.snapshot(shift), "PAYROLL_NOT_READY")
    assert w.call("m0", "POST", f"/business-entries/{entry['id']}/review", {"action": "confirm", "version": 1, "reason": "确认"}).status_code == 200
    assert_error(w.call("m0", "POST", f"/shifts/{shift['id']}/payroll/snapshots", {
        "sourceHash": old["sourceHash"], "latestRevision": 0, "shopInputVersions": {"A": 0}, "reason": "旧来源"}), "VERSION_CONFLICT")
    assert w.snapshot(shift).status_code == 201
    proof = w.sql("SELECT * FROM proofs WHERE phase='start'")[0]
    assert w.call("m0", "POST", "/proofs/save-batch", w.proof_body(shift, proof["main_file"], version=1, reason="修订")).status_code == 200
    dirty = w.payroll(shift)
    assert dirty["stale"] and not dirty["readyForSnapshot"]
