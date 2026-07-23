from __future__ import annotations

import os
from typing import Literal

from pydantic import BaseModel, Field, SecretStr, field_validator


class BotConfig(BaseModel):
    discord_bot_token: SecretStr
    api_base_url: str
    internal_api_secret: SecretStr
    development_guild_id: int | None = None
    sync_mode: Literal["none", "guild", "global"] = "none"
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"] = "INFO"
    health_host: str = "127.0.0.1"
    health_port: int = Field(default=8080, ge=0, le=65535)

    @field_validator("discord_bot_token")
    @classmethod
    def token_is_present(cls, value: SecretStr) -> SecretStr:
        if not value.get_secret_value().strip():
            raise ValueError("DISCORD_BOT_TOKEN is required")
        return value

    @field_validator("internal_api_secret")
    @classmethod
    def secret_is_strong(cls, value: SecretStr) -> SecretStr:
        if len(value.get_secret_value()) < 32:
            raise ValueError("PICKL_INTERNAL_API_SECRET must contain at least 32 characters")
        return value

    @field_validator("api_base_url")
    @classmethod
    def valid_api_base_url(cls, value: str) -> str:
        normalized = value.strip().rstrip("/")
        if not normalized.startswith(("http://", "https://")):
            raise ValueError("PICKL_API_BASE_URL must be an HTTP(S) URL")
        return normalized

    @classmethod
    def from_env(cls) -> BotConfig:
        guild_id = os.getenv("DISCORD_DEV_GUILD_ID", "").strip()
        return cls(
            discord_bot_token=SecretStr(os.getenv("DISCORD_BOT_TOKEN", "")),
            api_base_url=os.getenv("PICKL_API_BASE_URL", "http://pickl-web:3000"),
            internal_api_secret=SecretStr(os.getenv("PICKL_INTERNAL_API_SECRET", "")),
            development_guild_id=int(guild_id) if guild_id else None,
            sync_mode=os.getenv("DISCORD_SYNC_MODE", "none").strip().lower(),  # type: ignore[arg-type]
            log_level=os.getenv("LOG_LEVEL", "INFO").strip().upper(),  # type: ignore[arg-type]
            health_host=os.getenv("HEALTH_HOST", "127.0.0.1").strip(),
            health_port=int(os.getenv("HEALTH_PORT", "8080")),
        )
