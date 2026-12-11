"""Stable logical submit fingerprints, including resource identity."""
import hashlib


def test_request_hash_uses_normalized_model_and_canonical_json():
    from app.services.m2_common import request_hash
    from app.schemas.grab_plans import ClaimGrabShiftRequest

    body = ClaimGrabShiftRequest.model_validate({
        "version": 1, "date": "2027-01-01", "slot": "morning", "shopIds": ["甲", "乙"],
    })
    expected = hashlib.sha256(
        '{"body":{"date":"2027-01-01","shopIds":["甲","乙"],"slot":"morning","version":1},"plan_id":"plan-a"}'.encode()
    ).hexdigest()
    assert request_hash(body, plan_id="plan-a") == expected
    assert request_hash({"slot": "morning", "shopIds": ["甲", "乙"], "date": "2027-01-01", "version": 1}, plan_id="plan-a") == expected
    assert request_hash(body, plan_id="plan-b") != expected
    assert request_hash(body.model_copy(update={"version": 2}), plan_id="plan-a") != expected


def test_now_iso_has_beijing_offset_and_epoch_ms_is_current():
    import time
    from datetime import datetime
    from app.services.m2_common import epoch_ms, now_iso

    start = time.time()
    stamp, milliseconds = now_iso(), epoch_ms()
    end = time.time()
    assert stamp.endswith("+08:00")
    assert start - 1 <= datetime.fromisoformat(stamp).timestamp() <= end
    assert int(start * 1000) <= milliseconds <= int(end * 1000)
