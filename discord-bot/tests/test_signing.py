from __future__ import annotations

from pickl_bot.api.signing import create_signature, signing_payload


def test_signing_payload_matches_contract() -> None:
    body = b'{"guildId":"123"}'
    payload = signing_payload(
        method="post",
        pathname="/api/internal/discord/v1/inhouse/access",
        timestamp="1720000000",
        request_id="request-123",
        body=body,
    )
    assert payload.startswith(b"POST\n/api/internal/discord/v1/inhouse/access\n")
    assert payload.endswith(b"76531e3ec13b4eb349ffb8f94872c17e433931bdb9014258176c089cff80ea16")


def test_signature_is_versioned_and_body_sensitive() -> None:
    common = {
        "secret": "x" * 32,
        "method": "POST",
        "pathname": "/test",
        "timestamp": "1720000000",
        "request_id": "request-123",
    }
    first = create_signature(**common, body=b"{}")
    second = create_signature(**common, body=b"{ }")
    assert first.startswith("v1=")
    assert first != second


def test_signature_matches_typescript_vector() -> None:
    assert (
        create_signature(
            secret="x" * 32,
            method="POST",
            pathname="/api/internal/discord/v1/inhouse/access",
            timestamp="1720000000",
            request_id="request-12345678",
            body=b'{"guildId":"100"}',
        )
        == "v1=b5b80b3219769e72b9012478f4a21afd17d3504bb91904d04bef6235dc3eb60c"
    )
