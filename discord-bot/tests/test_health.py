from __future__ import annotations

import httpx
import pytest

from pickl_bot.health import HealthServer


@pytest.mark.asyncio
async def test_health_and_readiness_are_independent() -> None:
    server = HealthServer(
        host="127.0.0.1",
        port=0,
        gateway_ready=lambda: False,
        api_ready=lambda: _ready(True),
    )
    await server.start()
    assert server.bound_port is not None
    try:
        async with httpx.AsyncClient() as client:
            health = await client.get(f"http://127.0.0.1:{server.bound_port}/healthz")
            ready = await client.get(f"http://127.0.0.1:{server.bound_port}/readyz")
    finally:
        await server.close()
    assert health.status_code == 200
    assert health.json()["ok"] is True
    assert ready.status_code == 503
    assert ready.json() == {"ok": False, "gateway": False, "api": True}


async def _ready(value: bool) -> bool:
    return value
