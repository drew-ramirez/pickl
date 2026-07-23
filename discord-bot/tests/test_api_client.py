from __future__ import annotations

import json

import httpx
import pytest

from pickl_bot.api.client import PicklApiClient, PicklApiError


@pytest.mark.asyncio
async def test_safe_read_retries_once_with_a_fresh_request_id() -> None:
    requests: list[httpx.Request] = []

    async def handler(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        if len(requests) == 1:
            raise httpx.ConnectError("offline", request=request)
        return httpx.Response(
            200,
            json={
                "data": {
                    "setupUrl": "https://pickl.test/integrations/discord/setup?token=test",
                    "expiresAt": "2026-01-01T00:00:00.000Z",
                }
            },
        )

    client = PicklApiClient(
        "https://pickl.test",
        "x" * 32,
        transport=httpx.MockTransport(handler),
    )
    try:
        result = await client.create_setup_link(
            {
                "guildId": "1",
                "discordUserId": "2",
                "interactionId": "3",
                "permissions": "32",
            }
        )
    finally:
        await client.close()

    assert result.setup_url.startswith("https://pickl.test/")
    assert len(requests) == 2
    assert requests[0].headers["x-pickl-request-id"] != requests[1].headers["x-pickl-request-id"]


@pytest.mark.asyncio
async def test_mutation_retry_preserves_discord_interaction_id() -> None:
    requests: list[httpx.Request] = []

    async def handler(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        if len(requests) == 1:
            return httpx.Response(
                503,
                json={
                    "error": {
                        "code": "service_unavailable",
                        "message": "temporarily unavailable",
                        "retryable": True,
                    }
                },
            )
        return httpx.Response(
            200,
            json={
                "data": {
                    "publicId": "abcdefgh",
                    "participantCount": 6,
                    "roster": [f"Player {index}" for index in range(6)],
                    "expiresAt": "2026-01-01T00:00:00.000Z",
                }
            },
        )

    client = PicklApiClient(
        "https://pickl.test",
        "x" * 32,
        transport=httpx.MockTransport(handler),
    )
    payload = {
        "guildId": "1",
        "discordUserId": "2",
        "interactionId": "333",
        "lobby": "players",
    }
    try:
        await client.create_inhouse_preview(payload)
    finally:
        await client.close()

    assert len(requests) == 2
    assert [json.loads(request.content)["interactionId"] for request in requests] == [
        "333",
        "333",
    ]
    assert requests[0].headers["x-pickl-request-id"] != requests[1].headers["x-pickl-request-id"]


@pytest.mark.asyncio
async def test_api_errors_map_to_stable_exception() -> None:
    async def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            404,
            json={
                "error": {
                    "code": "guild_not_bound",
                    "message": "not bound",
                    "retryable": False,
                }
            },
        )

    client = PicklApiClient(
        "https://pickl.test",
        "x" * 32,
        transport=httpx.MockTransport(handler),
    )
    try:
        with pytest.raises(PicklApiError) as raised:
            await client.check_inhouse_access(
                {"guildId": "1", "discordUserId": "2", "interactionId": "3"}
            )
    finally:
        await client.close()
    assert raised.value.code == "guild_not_bound"
    assert raised.value.retryable is False
