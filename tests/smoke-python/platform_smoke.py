"""Small local/staging HTTP smoke checks for RVCE Events."""

from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request


BASE_URL = os.environ.get("RVCE_BASE_URL", "http://127.0.0.1:3000").rstrip("/")


def request(path: str, *, data: dict | list | None = None) -> tuple[int, dict[str, str], bytes]:
    body = json.dumps(data).encode() if data is not None else None
    headers = {"Content-Type": "application/json"} if body else {}
    req = urllib.request.Request(f"{BASE_URL}{path}", data=body, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=10) as response:
            return response.status, dict(response.headers), response.read()
    except urllib.error.HTTPError as error:
        return error.code, dict(error.headers), error.read()


def main() -> int:
    checks: list[tuple[str, bool, str]] = []
    status, headers, body = request("/api/platform/event-list", data={})
    try:
        events = json.loads(body)
        valid_catalog = isinstance(events, list) and all(
            isinstance(event, dict) and {"id", "slug", "title", "status"}.issubset(event)
            for event in events
        )
    except (json.JSONDecodeError, UnicodeDecodeError):
        valid_catalog = False
    checks.append(("published event catalog", status == 200 and valid_catalog, f"HTTP {status}"))

    status, _, body = request("/api/platform/ledger-me", data={})
    try:
        unauthenticated_error = isinstance(json.loads(body), dict) and "error" in json.loads(body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        unauthenticated_error = False
    checks.append(("protected ledger requires authentication", status == 401 and unauthenticated_error, f"HTTP {status}"))

    status, headers, body = request("/api/transcript", data={})
    checks.append(("transcript endpoint requires authentication", status == 401, f"HTTP {status}"))

    status, _, _ = request("/api/platform/event-list", data=[])
    checks.append(("platform rejects non-object JSON", status == 400, f"HTTP {status}"))

    for name, passed, detail in checks:
        print(f"{'PASS' if passed else 'FAIL'} {name}: {detail}")
    return 0 if all(passed for _, passed, _ in checks) else 1


if __name__ == "__main__":
    sys.exit(main())
