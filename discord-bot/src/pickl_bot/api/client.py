from __future__ import annotations

import json
import time
import uuid
from enum import Enum
from typing import Any, TypeVar

import httpx
from pydantic import BaseModel, ValidationError

from pickl_bot.api.models import (
    AccessData,
    ApiErrorData,
    ConfirmedPreviewData,
    DismissedPreviewData,
    OptionsData,
    PreviewData,
    ProfileData,
    SetupLinkData,
)
from pickl_bot.api.signing import create_signature

T = TypeVar("T", bound=BaseModel)


class ApiOperation(Enum):
    SAFE_READ = "safe_read"
    PROFILE = "profile"
    LOBBY = "lobby"
    MUTATION = "mutation"


_TIMEOUTS = {
    ApiOperation.SAFE_READ: httpx.Timeout(4.0, connect=2.0),
    ApiOperation.PROFILE: httpx.Timeout(12.0, connect=2.0),
    ApiOperation.LOBBY: httpx.Timeout(25.0, connect=2.0),
    ApiOperation.MUTATION: httpx.Timeout(10.0, connect=2.0),
}


class PicklApiError(RuntimeError):
    def __init__(self, code: str, message: str, *, retryable: bool = False) -> None:
        super().__init__(message)
        self.code = code
        self.retryable = retryable


class PicklApiClient:
    def __init__(
        self,
        base_url: str,
        secret: str,
        *,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._secret = secret
        self._client = httpx.AsyncClient(
            base_url=base_url.rstrip("/"),
            transport=transport,
            headers={"user-agent": "pickl-discord-bot/1.0"},
        )

    async def close(self) -> None:
        await self._client.aclose()

    async def api_reachable(self) -> bool:
        try:
            response = await self._client.get("/api/health/mongo", timeout=2.0)
            return response.status_code == 200
        except httpx.HTTPError:
            return False

    async def _post(
        self,
        path: str,
        payload: dict[str, Any],
        model: type[T],
        *,
        operation: ApiOperation,
    ) -> T:
        body = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        mutation = operation in {ApiOperation.LOBBY, ApiOperation.MUTATION}
        idempotent_mutation = mutation and bool(str(payload.get("interactionId", "")).strip())
        attempts = 2 if not mutation or idempotent_mutation else 1
        last_error: PicklApiError | None = None

        for attempt in range(attempts):
            timestamp = str(int(time.time()))
            request_id = str(uuid.uuid4())
            headers = {
                "content-type": "application/json",
                "x-pickl-service": "discord-bot",
                "x-pickl-timestamp": timestamp,
                "x-pickl-request-id": request_id,
                "x-pickl-signature": create_signature(
                    secret=self._secret,
                    method="POST",
                    pathname=path,
                    timestamp=timestamp,
                    request_id=request_id,
                    body=body,
                ),
            }
            try:
                response = await self._client.post(
                    path,
                    content=body,
                    headers=headers,
                    timeout=_TIMEOUTS[operation],
                )
            except (httpx.TimeoutException, httpx.NetworkError) as error:
                last_error = PicklApiError(
                    "service_unavailable",
                    "PickL is temporarily unavailable.",
                    retryable=True,
                )
                if attempt + 1 < attempts:
                    continue
                raise last_error from error

            try:
                decoded = response.json()
            except ValueError as error:
                last_error = PicklApiError(
                    "service_unavailable",
                    "PickL returned an invalid response.",
                    retryable=response.status_code >= 500,
                )
                if last_error.retryable and attempt + 1 < attempts:
                    continue
                raise last_error from error

            if response.is_error or "error" in decoded:
                try:
                    api_error = ApiErrorData.model_validate(decoded.get("error", {}))
                except ValidationError:
                    api_error = ApiErrorData(
                        code="service_unavailable",
                        message="PickL returned an invalid error response.",
                        retryable=response.status_code >= 500,
                    )
                last_error = PicklApiError(
                    api_error.code,
                    api_error.message,
                    retryable=api_error.retryable,
                )
                if api_error.retryable and attempt + 1 < attempts:
                    continue
                raise last_error

            try:
                return model.model_validate(decoded.get("data"))
            except ValidationError as error:
                raise PicklApiError(
                    "service_unavailable",
                    "PickL returned an invalid response.",
                ) from error

        raise last_error or PicklApiError("service_unavailable", "PickL is unavailable.")

    async def create_setup_link(self, payload: dict[str, Any]) -> SetupLinkData:
        return await self._post(
            "/api/internal/discord/v1/setup-links",
            payload,
            SetupLinkData,
            operation=ApiOperation.SAFE_READ,
        )

    async def check_inhouse_access(self, payload: dict[str, Any]) -> AccessData:
        return await self._post(
            "/api/internal/discord/v1/inhouse/access",
            payload,
            AccessData,
            operation=ApiOperation.SAFE_READ,
        )

    async def create_inhouse_preview(self, payload: dict[str, Any]) -> PreviewData:
        return await self._post(
            "/api/internal/discord/v1/inhouse/previews",
            payload,
            PreviewData,
            operation=ApiOperation.LOBBY,
        )

    async def confirm_inhouse_preview(
        self, public_id: str, payload: dict[str, Any]
    ) -> ConfirmedPreviewData:
        return await self._post(
            f"/api/internal/discord/v1/inhouse/previews/{public_id}/confirm",
            payload,
            ConfirmedPreviewData,
            operation=ApiOperation.MUTATION,
        )

    async def dismiss_inhouse_preview(
        self, public_id: str, payload: dict[str, Any]
    ) -> DismissedPreviewData:
        return await self._post(
            f"/api/internal/discord/v1/inhouse/previews/{public_id}/dismiss",
            payload,
            DismissedPreviewData,
            operation=ApiOperation.MUTATION,
        )

    async def profile_options(self, payload: dict[str, Any]) -> OptionsData:
        return await self._post(
            "/api/internal/discord/v1/profile/options",
            payload,
            OptionsData,
            operation=ApiOperation.SAFE_READ,
        )

    async def profile(self, payload: dict[str, Any]) -> ProfileData:
        return await self._post(
            "/api/internal/discord/v1/profiles",
            payload,
            ProfileData,
            operation=ApiOperation.PROFILE,
        )
