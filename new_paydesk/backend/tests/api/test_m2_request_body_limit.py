"""Reject oversized API bodies before JSON parsing or authentication."""
import asyncio
import json

import pytest
from starlette.responses import JSONResponse

from app.main import RequestBodyLimitMiddleware

from m1_helpers import PASSWORD, bootstrap, db_rows


LIMIT = 1_048_576
UPLOAD_LIMIT = 10 * 1024 * 1024
UPLOAD_PATHS = ["/api/v1/proofs/upload", "/api/v1/business-entries/upload", "/api/v1/chat/upload"]
MULTIPART = b"multipart/form-data; boundary=test-boundary"


def raw_request(application, chunks, *, headers=(), path="/api/v1/users", content_type=b"application/json"):
    """Send actual ASGI chunks without an HTTP client's Content-Length rewrite."""
    sent = []
    consumed = 0

    async def receive():
        nonlocal consumed
        if consumed == len(chunks):
            return {"type": "http.disconnect"}
        body = chunks[consumed]
        consumed += 1
        return {"type": "http.request", "body": body, "more_body": consumed < len(chunks)}

    async def send(message):
        sent.append(message)

    scope = {
        "type": "http", "asgi": {"version": "3.0", "spec_version": "2.4"},
        "http_version": "1.1", "method": "POST", "scheme": "http",
        "path": path, "raw_path": path.encode(), "query_string": b"",
        "root_path": "", "headers": [(b"content-type", content_type), *headers],
        "client": ("192.0.2.10", 12345), "server": ("testserver", 80),
    }
    asyncio.run(application(scope, receive, send))
    start = next(message for message in sent if message["type"] == "http.response.start")
    body = b"".join(message.get("body", b"") for message in sent if message["type"] == "http.response.body")
    return start["status"], json.loads(body), consumed, dict(start["headers"])


def assert_size_error(status, body):
    assert status == 422, body
    assert body == {"error": {
        "code": "VALIDATION_ERROR", "message": "请求体超出允许大小上限", "details": None,
    }}


def test_oversized_json_is_rejected_before_authentication(client):
    response = client.post(
        "/api/v1/users", content=b" " * LIMIT + b"{}",
        headers={"Content-Type": "application/json"},
    )
    assert_size_error(response.status_code, response.json())
    assert response.headers["Cache-Control"] == "no-store"
    assert db_rows(client, "SELECT * FROM users") == []


def test_oversized_content_length_is_rejected_without_reading(client):
    status, body, consumed, _ = raw_request(
        client.app, [b"{}"], headers=[(b"content-length", b"1048577")],
    )
    assert_size_error(status, body)
    assert consumed == 0


@pytest.mark.parametrize("headers", [
    [], [(b"transfer-encoding", b"chunked")], [(b"content-length", b"2")],
], ids=["no-content-length", "chunked", "understated-content-length"])
def test_streaming_limit_stops_at_first_oversized_chunk(client, headers):
    status, body, consumed, _ = raw_request(
        client.app, [b" " * (LIMIT // 2), b" " * (LIMIT // 2), b"{}", b" "], headers=headers,
    )
    assert_size_error(status, body)
    assert consumed == 3  # The final chunk must not be drained after rejection.


def test_oversized_utf8_body_is_rejected_before_json_syntax_validation(client):
    # Fewer than 1 Mi characters, but more than 1 MiB of invalid JSON bytes.
    payload = ("[" + "中" * (LIMIT // 3 + 1)).encode("utf-8")
    status, body, consumed, _ = raw_request(client.app, [payload, b"]"])
    assert_size_error(status, body)
    assert consumed == 1


def test_body_exactly_one_mib_reaches_business_handler(client):
    bootstrap(client)
    payload = json.dumps({"name": "边界店长", "password": PASSWORD, "passwordConfirm": PASSWORD}).encode()
    response = client.post(
        "/api/v1/setup/manager", content=payload + b" " * (LIMIT - len(payload)),
        headers={"Content-Type": "application/json"},
    )
    assert response.status_code == 201, response.text
    assert response.json()["user"]["name"] == "边界店长"
    assert len(db_rows(client, "SELECT * FROM users")) == 1


def test_small_chunked_json_retains_existing_authentication_behavior(client):
    status, body, consumed, _ = raw_request(client.app, [b"{", b"}"])
    assert status == 401, body
    assert body["error"]["code"] == "AUTH_REQUIRED"
    assert consumed == 2


def test_multipart_cannot_bypass_non_upload_route_size_limit(client):
    response = client.post(
        "/api/v1/users", content=b" " * (LIMIT + 1),
        headers={"Content-Type": "multipart/form-data; boundary=test-boundary"},
    )
    assert_size_error(response.status_code, response.json())


def test_non_api_body_retains_normal_not_found_response(client):
    status, body, _, _ = raw_request(
        client.app, [b" " * (LIMIT + 1)], path="/outside-api",
        headers=[(b"content-length", b"1048577")],
    )
    assert status == 404, body
    assert body["error"]["code"] == "NOT_FOUND"


async def count_forwarded_body(scope, receive, send):
    size = 0
    while True:
        message = await receive()
        size += len(message.get("body", b""))
        if not message.get("more_body", False):
            break
    await JSONResponse({"sizeBytes": size})(scope, receive, send)


@pytest.mark.parametrize("path", UPLOAD_PATHS)
def test_allowlisted_multipart_exactly_ten_mib_is_forwarded_intact(path):
    status, body, consumed, _ = raw_request(
        RequestBodyLimitMiddleware(count_forwarded_body), [b"x" * LIMIT] * 10,
        path=path, content_type=MULTIPART,
    )
    assert status == 200
    assert body == {"sizeBytes": UPLOAD_LIMIT}
    assert consumed == 10


@pytest.mark.parametrize("path", UPLOAD_PATHS)
@pytest.mark.parametrize("headers", [
    [], [(b"transfer-encoding", b"chunked")], [(b"content-length", b"2")],
    [(b"content-length", b"invalid")],
], ids=["no-content-length", "chunked", "understated-content-length", "invalid-content-length"])
def test_allowlisted_multipart_streaming_limit_stops_without_draining(client, path, headers):
    status, body, consumed, response_headers = raw_request(
        client.app, [b"x" * LIMIT] * 10 + [b"x", b"never-read"],
        path=path, content_type=MULTIPART, headers=headers,
    )
    assert_size_error(status, body)
    assert consumed == 11
    assert response_headers[b"cache-control"] == b"no-store"


@pytest.mark.parametrize("path", UPLOAD_PATHS)
def test_allowlisted_multipart_oversized_content_length_rejected_before_read(client, path):
    status, body, consumed, _ = raw_request(
        client.app, [b"never-read"], path=path, content_type=MULTIPART,
        headers=[(b"content-length", str(UPLOAD_LIMIT + 1).encode())],
    )
    assert_size_error(status, body)
    assert consumed == 0


@pytest.mark.parametrize("path", [
    "/api/v1/users", "/api/v1/proofs/save-batch", "/api/v1/chat/messages",
    "/api/v1/proofs/upload/", "/api/v1/proofs/upload-extra", "/api/v1/unknown/upload",
])
def test_non_allowlisted_multipart_streams_keep_one_mib_limit(client, path):
    status, body, consumed, _ = raw_request(
        client.app, [b"x" * LIMIT, b"x", b"never-read"], path=path, content_type=MULTIPART,
    )
    assert_size_error(status, body)
    assert consumed == 2


@pytest.mark.parametrize("path", UPLOAD_PATHS)
def test_allowlisted_path_without_multipart_keeps_one_mib_limit(client, path):
    status, body, consumed, _ = raw_request(client.app, [b"x" * LIMIT, b"x", b"never-read"], path=path)
    assert_size_error(status, body)
    assert consumed == 2
