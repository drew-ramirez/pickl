from __future__ import annotations

from collections.abc import Awaitable, Callable

from aiohttp import web


class HealthServer:
    def __init__(
        self,
        *,
        host: str,
        port: int,
        gateway_ready: Callable[[], bool],
        api_ready: Callable[[], Awaitable[bool]],
    ) -> None:
        self._host = host
        self._port = port
        self._gateway_ready = gateway_ready
        self._api_ready = api_ready
        self._runner: web.AppRunner | None = None
        self.bound_port: int | None = None

    async def start(self) -> None:
        app = web.Application()
        app.router.add_get("/healthz", self._health)
        app.router.add_get("/readyz", self._ready)
        self._runner = web.AppRunner(app, access_log=None)
        await self._runner.setup()
        site = web.TCPSite(self._runner, self._host, self._port)
        await site.start()
        server = site._server  # noqa: SLF001 - aiohttp exposes no public bound-port accessor
        sockets = getattr(server, "sockets", None)
        if sockets:
            self.bound_port = int(sockets[0].getsockname()[1])

    async def close(self) -> None:
        if self._runner:
            await self._runner.cleanup()
            self._runner = None

    async def _health(self, _request: web.Request) -> web.Response:
        return web.json_response({"ok": True, "process": "healthy"})

    async def _ready(self, _request: web.Request) -> web.Response:
        gateway = self._gateway_ready()
        api = await self._api_ready()
        ready = gateway and api
        return web.json_response(
            {"ok": ready, "gateway": gateway, "api": api},
            status=200 if ready else 503,
        )
