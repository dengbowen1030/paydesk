"""Authenticated responses and trusted-proxy ambiguity regressions."""
import pytest
from starlette.requests import Request

from app.core.security import client_ip


@pytest.mark.parametrize("path", [
    "/api/v1/users",
    "/api/v1/audit-logs",
    "/api/v1/shops",
    "/api/v1/settings/payroll-defaults",
])
def test_authenticated_reads_forbid_caching(client, manager, path):
    response = client.get(path)

    assert response.status_code == 200, response.text
    assert response.headers.get("Cache-Control") == "no-store"


def test_authenticated_write_forbids_caching(client, manager):
    response = client.post("/api/v1/shops", json={"name": "缓存回归门店", "version": 0})

    assert response.status_code == 201, response.text
    assert response.headers.get("Cache-Control") == "no-store"


@pytest.mark.parametrize("peer,values,expected", [
    ("127.0.0.1", ["192.0.2.1", "192.0.2.2"], "127.0.0.1"),
    ("::1", ["2001:db8::1", "2001:db8::2"], "::1"),
    ("127.0.0.1", ["invalid", "192.0.2.1"], "127.0.0.1"),
    ("::1", ["2001:db8::1", "invalid"], "::1"),
    ("127.0.0.1", ["192.0.2.1"], "192.0.2.1"),
    ("::1", [" 2001:db8::1 "], "2001:db8::1"),
    ("127.0.0.1", ["192.0.2.1", "192.0.2.1"], "192.0.2.1"),
    ("127.0.0.1", ["192.0.2.1, 192.0.2.2"], "127.0.0.1"),
    ("::1", ["fe80::1%eth0"], "::1"),
    ("127.0.0.1", ["invalid"], "127.0.0.1"),
    ("127.0.0.1", [], "127.0.0.1"),
    ("198.51.100.1", ["192.0.2.1"], "198.51.100.1"),
])
def test_client_ip_rejects_ambiguous_forwarded_identity(peer, values, expected):
    request = Request({
        "type": "http",
        "client": (peer, 1234),
        "headers": [(b"x-real-ip", value.encode("ascii")) for value in values],
    })

    assert client_ip(request) == expected
