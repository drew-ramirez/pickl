from __future__ import annotations

import hashlib
import hmac


def signing_payload(
    *, method: str, pathname: str, timestamp: str, request_id: str, body: bytes
) -> bytes:
    digest = hashlib.sha256(body).hexdigest()
    canonical = "\n".join((method.upper(), pathname, timestamp, request_id, digest))
    return canonical.encode("utf-8")


def create_signature(
    *,
    secret: str,
    method: str,
    pathname: str,
    timestamp: str,
    request_id: str,
    body: bytes,
) -> str:
    if len(secret) < 32:
        raise ValueError("internal API secret must contain at least 32 characters")
    digest = hmac.new(
        secret.encode("utf-8"),
        signing_payload(
            method=method,
            pathname=pathname,
            timestamp=timestamp,
            request_id=request_id,
            body=body,
        ),
        hashlib.sha256,
    ).hexdigest()
    return f"v1={digest}"
