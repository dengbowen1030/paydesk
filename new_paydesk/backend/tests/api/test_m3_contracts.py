"""Public M3 metadata and privacy guarantees consumed by the Round 2 frontend."""
import json
from copy import deepcopy
from pathlib import Path

import pytest

from app.main import create_app
from test_openapi import M3_PATHS, assert_public_property_names


@pytest.fixture(scope="module")
def document():
    return create_app().openapi()


def test_live_m3_paths_and_schemas_preserve_locked_contract(document):
    locked = json.loads((Path(__file__).resolve().parents[2] / "openapi" / "m3.json").read_text(encoding="utf-8"))
    # M4 adds paths/models and extends shared error examples. Every historical
    # request, response, field, dependency and operation ID must still match.
    added_codes = set(document["x-error-codes"]) - set(locked["x-error-codes"])
    assert len(added_codes) == 25
    def without_annotations(value):
        if isinstance(value, dict):
            return {key: without_annotations(item) for key,item in value.items() if key not in {'description','deprecated'}}
        if isinstance(value,list):
            return [without_annotations(item) for item in value]
        return value

    for path, operations in locked["paths"].items():
        current = deepcopy(document["paths"][path])
        for method,operation in current.items():
            operation["responses"]={key:value for key,value in operation["responses"].items() if key in operations[method]["responses"]}
            for response in operation["responses"].values():
                description = response.get("description", "")
                response["description"] = " / ".join(
                    code for code in description.split(" / ") if code not in added_codes
                )
                examples = response.get("content", {}).get("application/json", {}).get("examples", {})
                for code in added_codes:
                    examples.pop(code, None)
        assert without_annotations(current) == without_annotations(operations), path
    for name, model in locked["components"]["schemas"].items():
        current = deepcopy(document["components"]["schemas"][name])
        if name == "ErrorCode":
            current["enum"] = [code for code in current["enum"] if code not in added_codes]
        if name == "ShopCheckinItem":
            assert set(current["properties"]) - set(model["properties"]) == {"checkedOut", "exitedAt"}
            checked = current["properties"].pop("checkedOut")
            exited = current["properties"].pop("exitedAt")
            assert checked["type"] == "boolean" and checked["default"] is False
            assert exited["anyOf"] == model["properties"]["enteredAt"]["anyOf"]
            assert exited.get("default") is None
        if name in {"GrabCellInput", "EmployeeGrabCell", "ManagerGrabCell"}:
            # Only the per-shop capacity changed. Round quotas retain their full range.
            capacity = current["properties"]["capacity"]
            original = model["properties"]["capacity"]
            assert capacity["maximum"] == 1 and original["maximum"] == 1000
            capacity["maximum"] = original["maximum"]
        if name == "BusinessType":
            assert current["enum"] == [*model["enum"], "salaryTransfer"]
            current["enum"] = model["enum"]
        if name in {"BusinessEntryItem", "SaveBusinessEntryRequest",
                    "Body_upload_business_image_api_v1_business_entries_upload_post"}:
            assert "isAfterShiftSupplement" not in current["required"]
            supplement = current["properties"].pop("isAfterShiftSupplement")
            assert supplement["type"] == "boolean" and supplement.get("default", False) is False
        if name in {"BusinessEntryItem", "SaveBusinessEntryRequest"}:
            assert "reviewOnBehalfOfEmployeeId" not in current["required"]
            delegate = current["properties"].pop("reviewOnBehalfOfEmployeeId")
            identifier = {key: value for key, value in model["properties"]["sourceShiftId"].items() if key != "title"}
            assert delegate["anyOf"] == [identifier, {"type": "null"}]
            assert "salaryDirection" not in current["required"]
            assert current["properties"].pop("salaryDirection")["anyOf"] == [
                {"$ref": "#/components/schemas/SalaryDirection"}, {"type": "null"}
            ]
        if name == "BusinessEntryItem":
            assert "canWithdraw" not in current["required"]
            permission = current["properties"].pop("canWithdraw")
            assert permission["type"] == "boolean" and permission["default"] is False
        if name in {"BusinessEntryItem", "GrabEventItem"}:
            def field_type(schema, field):
                spec = locked["components"]["schemas"][schema]["properties"][field]
                return {k: v for k, v in without_annotations(spec).items() if k != "title"}

            additions = {
                "rejectionReason": {"type": "string"},
                "rejectedAt": field_type("BusinessEntryItem", "firstSubmittedAt"),
                "withdrawnAt": field_type("BusinessEntryItem", "firstSubmittedAt"),
                "salaryPeer": {"$ref": "#/components/schemas/SalaryPeer"},
                "withdrawalReason": {"type": "string"},
            } if name == "BusinessEntryItem" else {
                "date": field_type("ManagerGrabCell", "date"),
                "slot": {"$ref": "#/components/schemas/ShiftKey"},
                "shopIds": {"type": "array", "items": field_type("ManagerGrabCell", "shopId")},
            }
            assert set(current["properties"]) - set(model["properties"]) == set(additions)
            assert not set(additions).intersection(current.get("required", []))
            for field, spec in additions.items():
                extension = current["properties"].pop(field)
                assert without_annotations(extension["anyOf"]) == [spec, {"type": "null"}]
        if name == "AttributionMode":
            # Normal business can pick recent shifts. Transfers select a peer directly.
            assert current["enum"] == [*model["enum"], "recent", "employee"]
            current["enum"] = model["enum"]
        if name == "BusinessTargetsResponse":
            assert set(current["properties"]) - set(model["properties"]) == {
                "recentEmployeeTargets", "salaryEmployeeTargets", "reviewShiftTargets",
            }
            assert "reviewShiftTargets" not in current.get("required", [])
            shifts = current["properties"].pop("reviewShiftTargets")
            assert shifts["type"] == "array" and shifts["items"] == {"$ref": "#/components/schemas/ShiftBrief"}
            assert "salaryEmployeeTargets" not in current.get("required", [])
            peers = current["properties"].pop("salaryEmployeeTargets")
            assert peers["type"] == "array"
            assert peers["items"] == {"$ref": "#/components/schemas/SalaryPeer"}
            assert "recentEmployeeTargets" not in current.get("required", [])
            recent = current["properties"].pop("recentEmployeeTargets")
            assert recent["type"] == "array"
            assert recent["items"] == {"$ref": "#/components/schemas/BusinessEmployeeTarget"}
        # The current password policy intentionally changed only the minimum
        # from 10 to 8; preserve every other frozen property and constraint.
        password_fields = {
            "ChangePasswordRequest": ("newPassword", "newPasswordConfirm"),
            "CreateUserRequest": ("initialPassword",),
            "RegisterRequest": ("password", "passwordConfirm"),
            "SetupManagerRequest": ("password", "passwordConfirm"),
        }.get(name, ())
        for field in password_fields:
            value, original = current["properties"][field], model["properties"][field]
            if name == "CreateUserRequest":
                value, original = value["anyOf"][0], original["anyOf"][0]
            assert value["minLength"] == 8 and original["minLength"] == 10
            value["minLength"] = original["minLength"]
        if name in {'ManagerScheduleItem','ManagerHandoffShiftItem'}:
            additions=set(current['properties'])-set(model['properties'])
            assert additions=={'historicalCompletionStatus','historicalFutureCount','historicalIncompleteCount','historicalPaymentStatus','historicalPublicationStatus'}
            assert not additions.intersection(current.get('required',[]))
            for key in additions:
                current['properties'].pop(key)
        if name == 'SaveBusinessEntryRequest':
            assert 'targetShiftId' not in current['required']
            assert {'type':'null'} in current['properties']['targetShiftId']['anyOf']
            current['properties']['targetShiftId'] = model['properties']['targetShiftId']
            assert 'occurredAt' not in current['required']
            assert {'type':'null'} in current['properties']['occurredAt']['anyOf']
            current['required'] = model['required']
            current['properties']['occurredAt'] = model['properties']['occurredAt']
        assert without_annotations(current) == without_annotations(model), name
    assert document["components"]["securitySchemes"] == locked["components"]["securitySchemes"]
    assert {code: document["x-error-codes"][code] for code in locked["x-error-codes"]} == locked["x-error-codes"]


IDEMPOTENT_WRITES = {
    ("/handoff/check-in", "post"), ("/proofs/save-batch", "post"),
    ("/business-entries/{entryId}/withdraw", "post"),
    ("/business-entries/{entryId}", "put"), ("/chat/messages", "post"),
}
UPLOAD_FIELDS = {
    "/proofs/upload": {"shiftId", "shopId", "phase", "file"},
    "/business-entries/upload": {"entryId", "sourceShiftId", "shopId", "file"},
    "/chat/upload": {"shopId", "file"},
}
ERROR_CODES = {
    "SHOP_WINDOW_FORBIDDEN": 403, "ARTIFACT_EDIT_EXPIRED": 403,
    "WORK_ENTRY_OUT_OF_WINDOW": 409, "PROOF_CONFLICT": 409,
    "BUSINESS_CONFLICT": 409, "CHAT_READ_ONLY": 409, "INVALID_IMAGE": 422,
}


def test_exact_m3_inventory_and_required_transport_headers(document):
    assert sum(map(len, M3_PATHS.values())) == 18
    found = set()
    for path, methods in M3_PATHS.items():
        for method in methods:
            operation = document["paths"]["/api/v1" + path][method]
            assert {"PayDeskSession": []} in operation["security"]
            parameters = {item["name"]: item for item in operation.get("parameters", [])}
            if method in {"post", "put"}:
                assert parameters["X-CSRF-Token"]["required"] is True
            if "X-Request-Id" in parameters:
                found.add((path, method))
                assert parameters["X-Request-Id"]["required"] is True
                assert parameters["X-Request-Id"]["in"] == "header"
    assert found == IDEMPOTENT_WRITES


@pytest.mark.parametrize("path,fields", UPLOAD_FIELDS.items())
def test_upload_form_contract_is_complete_and_has_no_body_request_id(document, path, fields):
    operation = document["paths"]["/api/v1" + path]["post"]
    assert "201" in operation["responses"]
    body = operation["requestBody"]
    assert body["required"] is True
    assert set(body["content"]) == {"multipart/form-data"}
    reference = body["content"]["multipart/form-data"]["schema"]["$ref"].split("/")[-1]
    form = document["components"]["schemas"][reference]
    optional = {"isAfterShiftSupplement"} if path == "/business-entries/upload" else set()
    assert set(form["properties"]) == fields | optional
    assert set(form["required"]) == fields
    file_schema = form["properties"]["file"]
    assert file_schema["type"] == "string"
    # FastAPI 0.165 uses the OpenAPI 3.1 binary media annotation for UploadFile.
    assert file_schema["contentMediaType"] == "application/octet-stream"
    for name in fields - {"file", "phase"}:
        field = form["properties"][name]
        assert field["minLength"] == (16 if name == "entryId" else 1)
        assert field["maxLength"] == (80 if name == "entryId" else 128)


@pytest.mark.parametrize("path", [
    "/proofs/files/{fileId}", "/business-entries/files/{fileId}", "/chat/files/{fileId}",
])
def test_protected_images_are_binary_and_never_cacheable_json(document, path):
    response = document["paths"]["/api/v1" + path]["get"]["responses"]["200"]
    assert set(response["content"]) == {"image/png", "image/jpeg", "image/webp"}
    for content in response["content"].values():
        assert content["schema"] == {"type": "string", "format": "binary"}
    assert response["headers"]["Cache-Control"]["schema"]["const"] == "private, no-store"
    assert response["headers"]["X-Content-Type-Options"]["schema"]["const"] == "nosniff"


@pytest.mark.parametrize("code,status", ERROR_CODES.items())
def test_stable_m3_error_statuses(document, code, status):
    from app.core.errors import AppError, ERROR_STATUS, ErrorCode

    assert document["x-error-codes"][code] == status
    assert ERROR_STATUS[ErrorCode(code)] == status
    assert AppError(code, status, "业务错误").code.value == code


@pytest.mark.parametrize("path", ["/handoff/workspace", "/handoff/records"])
def test_handoff_role_discriminators_keep_employee_response_separate(document, path):
    response = document["paths"]["/api/v1" + path]["get"]["responses"]["200"]["content"]["application/json"]["schema"]
    assert response["discriminator"]["propertyName"] == "role"
    assert set(response["discriminator"]["mapping"]) == {"manager", "employee"}


def test_public_schema_uses_camel_case_integer_money_and_no_body_request_id(document):
    schemas = document["components"]["schemas"]
    assert_public_property_names(schemas)

    def assert_integer_money(value):
        if "$ref" in value:
            assert_integer_money(schemas[value["$ref"].split("/")[-1]])
        elif "anyOf" in value:
            for choice in value["anyOf"]:
                assert_integer_money(choice)
        elif value.get("type") == "object":
            for child in value.get("properties", {}).values():
                assert_integer_money(child)
            if isinstance(value.get("additionalProperties"), dict):
                assert_integer_money(value["additionalProperties"])
        else:
            assert value.get("type") in {"integer", "null"}, value

    assert "email" not in json.dumps(schemas).lower()
    assert schemas["Role"]["enum"] == ["manager", "employee"]
    for name, schema in schemas.items():
        properties = schema.get("properties", {})
        assert "requestId" not in properties, name
        for field, value in properties.items():
            assert field != "amount", (name, field)
            if field.endswith("Cents"):
                assert_integer_money(value)


def test_m3_business_money_and_employee_briefs_are_explicitly_safe(document):
    schemas = document["components"]["schemas"]
    for name in ("SaveBusinessEntryRequest", "BusinessEntryItem"):
        amount = schemas[name]["properties"]["amountCents"]
        assert amount["type"] == "integer"
        assert amount["exclusiveMinimum"] == 0
        assert amount["maximum"] == 99_999_999_999
    assert schemas["BusinessType"]["enum"] == ["refund", "transfer", "usedDeposit", "deposit", "cost", "afterSales", "salaryTransfer"]
    assert schemas["SalaryDirection"]["enum"] == ["senderPlus", "senderMinus"]
    assert set(schemas["WithdrawBusinessEntryRequest"]["required"]) == {"version", "reason"}
    assert schemas["AttributionMode"]["enum"] == ["window", "manual", "recent", "employee"]
    assert set(schemas["SalaryPeer"]["properties"]) == {"employeeId", "employeeName"}
    recent_target = schemas["BusinessEmployeeTarget"]
    assert set(recent_target["properties"]) == {"employeeId", "employeeName", "targetShiftId"}
    assert set(recent_target["required"]) == {"employeeId", "employeeName", "targetShiftId"}
    assert set(schemas["ShiftBrief"]["properties"]) == {
        "id", "date", "slot", "employeeId", "employeeName", "shopIds", "shopNames", "status", "startsAt", "endsAt",
    }
    assert set(schemas["EmployeeHandoffShiftItem"]["properties"]) == (
        set(schemas["EmployeeScheduleItem"]["properties"]) | {"startedShopIds", "canStartWork"}
    )
    assert schemas["ManagerHandoffShiftItem"]["properties"]["canStartWork"]["const"] is False
