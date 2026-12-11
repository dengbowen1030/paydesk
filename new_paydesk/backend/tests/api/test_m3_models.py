"""M3 request invariants and response privacy independent of R2 business code."""
import importlib
import importlib.util

import pytest
from pydantic import ValidationError


def model(module, name):
    path = "app.schemas." + module
    assert importlib.util.find_spec(path) is not None, f"Missing M3 schema module: {path}"
    return getattr(importlib.import_module(path), name)


def valid_business():
    return {"version": 0, "sourceShiftId": "shift-1", "shopId": "shop-1", "type": "refund",
            "amountCents": 1234, "occurredAt": "2026-12-02T01:02:03Z", "attributionMode": "manual",
            "targetShiftId": "shift-2", "fileIds": ["file-1"]}


def valid_proof():
    return {"shopId": "shop-1", "version": 0, "mainFileId": "main", "extraFileIds": []}


@pytest.mark.parametrize("amount", [0, -1, 1.25, 1.0, True, "123", 100_000_000_000])
def test_business_amount_is_strict_positive_integer_cents(amount):
    schema = model("business", "SaveBusinessEntryRequest")
    with pytest.raises(ValidationError):
        schema(**{**valid_business(), "amountCents": amount})


@pytest.mark.parametrize("kind", ["refund", "transfer", "usedDeposit", "deposit", "cost", "afterSales"])
def test_business_all_six_types_preserve_cents_and_normalize_beijing(kind):
    result = model("business", "SaveBusinessEntryRequest")(**{**valid_business(), "type": kind})
    public = result.model_dump(mode="json")
    assert public["amountCents"] == 1234
    assert "amount" not in public
    assert public["occurredAt"] == "2026-12-02T09:02:03+08:00"


@pytest.mark.parametrize("update", [
    {"version": True}, {"version": -1}, {"version": 1}, {"version": 1, "reason": " \t"},
    {"reason": "x" * 501}, {"note": "x" * 2001}, {"fileIds": []},
    {"fileIds": ["x", "x"]}, {"fileIds": ["a", "b", "c", "d"]},
    {"occurredAt": "2026-12-02T01:00:00"}, {"occurredAt": "2026-02-30T01:00:00Z"},
    {"attributionMode": "window"}, {"attributionMode": "window", "targetEmployeeId": ""},
    {"requestId": "req-in-body-forbidden"},
])
def test_business_request_rejects_invalid_edits_attribution_and_images(update):
    with pytest.raises(ValidationError):
        model("business", "SaveBusinessEntryRequest")(**{**valid_business(), **update})


def test_business_window_and_edit_requirements_allow_valid_inputs():
    result = model("business", "SaveBusinessEntryRequest")(**{
        **valid_business(), "version": 1, "reason": "更正金额", "attributionMode": "window",
        "targetEmployeeId": "employee-2", "amountCents": 99_999_999_999,
    })
    assert result.version == 1
    assert result.target_employee_id == "employee-2"


@pytest.mark.parametrize("occurred_at,expected", [
    ("2026-12-02T06:30+08:00", "2026-12-02T06:30:00+08:00"),
    ("2026-12-02T06:30Z", "2026-12-02T14:30:00+08:00"),
    ("2026-12-02T23:30-05:00", "2026-12-03T12:30:00+08:00"),
    ("2026-12-02T00:30+14:00", "2026-12-01T18:30:00+08:00"),
    ("2026-12-02T06:30+0800", "2026-12-02T06:30:00+08:00"),
    ("2026-12-02T06:30+08", "2026-12-02T06:30:00+08:00"),
])
def test_business_aware_iso_minute_precision_and_date_boundaries(occurred_at, expected):
    result = model("business", "SaveBusinessEntryRequest")(**{**valid_business(), "occurredAt": occurred_at})
    assert result.occurred_at == expected


@pytest.mark.parametrize("occurred_at", [
    "2026-12-02T06:30", "2026-12-02", "2026-12-02T25:30Z", "2026-12-02T06:30+25:00",
    "9999-12-31T23:59:59Z", "0001-01-01T00:00:00+14:00",
])
def test_business_invalid_or_unrepresentable_beijing_times_are_validation_errors(occurred_at):
    with pytest.raises(ValidationError):
        model("business", "SaveBusinessEntryRequest")(**{**valid_business(), "occurredAt": occurred_at})


@pytest.mark.parametrize("update", [
    {"version": True}, {"version": "0"}, {"version": -1}, {"version": 1},
    {"version": 1, "reason": " "}, {"reason": "x" * 501}, {"note": "x" * 2001},
    {"extraFileIds": ["main"]}, {"extraFileIds": ["a", "a"]},
    {"extraFileIds": ["a", "b", "c", "d"]},
])
def test_proof_request_rejects_invalid_edit_and_duplicate_images(update):
    with pytest.raises(ValidationError):
        model("proofs", "SaveProofShopItem")(**{**valid_proof(), **update})


def test_proof_batch_enforces_nonempty_bounded_distinct_shops():
    schema = model("proofs", "SaveProofBatchRequest")
    for items in ([], [valid_proof()] * 2, [{**valid_proof(), "shopId": f"shop-{i}"} for i in range(51)]):
        with pytest.raises(ValidationError):
            schema(shiftId="shift-1", phase="start", items=items)
    result = schema(shiftId="shift-1", phase="end", items=[valid_proof()])
    assert result.items[0].main_file_id == "main"


def test_check_in_requires_distinct_nonempty_bounded_shop_ids():
    schema = model("handoff", "WorkCheckInRequest")
    for ids in ([], ["a", "a"], [""], [f"shop-{i}" for i in range(101)]):
        with pytest.raises(ValidationError):
            schema(shiftId="shift-1", shopIds=ids)
    assert schema(shiftId="shift-1", shopIds=["a", "b"]).shop_ids == ["a", "b"]


def test_employee_outside_window_cannot_serialize_recent_employee_names():
    schema = model("handoff", "EmployeeShopWindowItem")
    payload = {"shopId": "s", "shopName": "店铺", "shopStatus": "active", "inRecentWindow": False,
               "recentEmployees": []}
    assert schema(**payload).model_dump()["recentEmployees"] == []
    with pytest.raises(ValidationError):
        schema(**{**payload, "recentEmployees": [{"employeeId": "e", "employeeName": "同事", "position": 1}]})


def test_recent_window_positions_and_manager_access_are_constrained():
    for position in (0, 5, True):
        with pytest.raises(ValidationError):
            model("handoff", "RecentWindowMember")(employeeId="e", employeeName="员工", position=position)
    with pytest.raises(ValidationError):
        model("handoff", "ManagerShopWindowItem")(shopId="s", shopName="店铺", shopStatus="active",
                                                   inRecentWindow=False, recentEmployees=[])


@pytest.mark.parametrize("update", [
    {"text": " "}, {"text": "x" * 2001}, {"text": "", "fileIds": ["a", "a"]},
    {"text": "", "fileIds": ["a", "b", "c", "d"]}, {"text": "ok", "requestId": "not-in-body"},
])
def test_chat_requires_text_or_distinct_images(update):
    with pytest.raises(ValidationError):
        model("chat", "SendChatMessageRequest")(**{"shopId": "s", **update})


def test_chat_accepts_text_only_and_image_only_without_shared_defaults():
    schema = model("chat", "SendChatMessageRequest")
    first = schema(shopId="s", text="交接完成")
    second = schema(shopId="s", text="下一班")
    first.file_ids.append("a")
    assert second.file_ids == []
    assert schema(shopId="s", fileIds=["a"]).text == ""


def test_uploaded_metadata_constraints_reject_invalid_hash_sizes_and_content_types():
    schema = model("proofs", "UploadedFileResponse")
    payload = {"fileId": "f", "contentType": "image/png", "sizeBytes": 1, "contentHash": "a" * 64}
    assert schema(**payload).size_bytes == 1
    for update in ({"contentType": "image/gif"}, {"sizeBytes": 0}, {"sizeBytes": 8_388_609},
                   {"sizeBytes": True}, {"contentHash": "z" * 64}, {"contentHash": "a" * 63}):
        with pytest.raises(ValidationError):
            schema(**{**payload, **update})
