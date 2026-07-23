from __future__ import annotations

import pytest
from pydantic import SecretStr, ValidationError

from pickl_bot.config import BotConfig


def test_config_requires_strong_internal_secret() -> None:
    with pytest.raises(ValidationError, match="at least 32"):
        BotConfig(
            discord_bot_token=SecretStr("token"),
            api_base_url="https://pickl.test",
            internal_api_secret=SecretStr("short"),
        )


def test_config_normalizes_api_url() -> None:
    config = BotConfig(
        discord_bot_token=SecretStr("token"),
        api_base_url="https://pickl.test/",
        internal_api_secret=SecretStr("x" * 32),
        health_port=0,
    )
    assert config.api_base_url == "https://pickl.test"
    assert config.health_port == 0
