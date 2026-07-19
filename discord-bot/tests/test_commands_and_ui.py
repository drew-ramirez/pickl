from __future__ import annotations

import re
from types import SimpleNamespace
from typing import cast
from unittest.mock import AsyncMock

import discord
import pytest
from pydantic import SecretStr

from pickl_bot.api.models import ConfirmedPreviewData, PreviewData
from pickl_bot.bot import PicklBot
from pickl_bot.cogs.setup import has_manage_guild_permission
from pickl_bot.config import BotConfig
from pickl_bot.ui.inhouse import (
    InhouseActionButton,
    InhouseLobbyModal,
    InhousePreviewView,
    _preview_embed,
)


def config() -> BotConfig:
    return BotConfig(
        discord_bot_token=SecretStr("token"),
        api_base_url="https://pickl.test",
        internal_api_secret=SecretStr("x" * 32),
        health_host="127.0.0.1",
        health_port=0,
    )


@pytest.mark.asyncio
async def test_command_tree_and_intents() -> None:
    bot = PicklBot(config())
    try:
        await bot.setup_hook()
        assert {command.name for command in bot.tree.get_commands()} == {
            "pickl",
            "inhouse",
            "profile",
        }
        assert bot.intents.guilds is True
        assert bot.intents.members is False
        assert bot.intents.message_content is False
    finally:
        await bot.close()


def test_manage_guild_permission_bit() -> None:
    assert has_manage_guild_permission(32) is True
    assert has_manage_guild_permission(0) is False


@pytest.mark.asyncio
async def test_dynamic_button_reconstructs_after_restart() -> None:
    match = re.fullmatch(
        InhouseActionButton.__discord_ui_compiled_template__,
        "inhouse:confirm:abcdefgh",
    )
    assert match is not None
    original = discord.ui.Button[discord.ui.View](custom_id="inhouse:confirm:abcdefgh")
    reconstructed = await InhouseActionButton.from_custom_id(
        cast(discord.Interaction, None), original, match
    )
    assert reconstructed.action == "confirm"
    assert reconstructed.public_id == "abcdefgh"


def test_modal_and_persistent_preview_components() -> None:
    modal = InhouseLobbyModal()
    assert modal.lobby.max_length == 4_000
    view = InhousePreviewView("abcdefgh")
    assert {
        item.item.custom_id for item in view.children if isinstance(item, InhouseActionButton)
    } == {
        "inhouse:confirm:abcdefgh",
        "inhouse:cancel:abcdefgh",
    }


def test_preview_copy_does_not_promise_player_imports() -> None:
    preview = PreviewData.model_validate(
        {
            "publicId": "abcdefgh",
            "participantCount": 6,
            "roster": [f"Player {index}" for index in range(6)],
            "expiresAt": "2026-07-18T18:00:00.000Z",
        }
    )

    assert _preview_embed(preview).description == "6 players are ready for the draft."


@pytest.mark.asyncio
async def test_confirm_resolves_ephemeral_defer_before_public_draft_post() -> None:
    events: list[tuple[str, object]] = []

    async def defer(**kwargs: object) -> None:
        events.append(("defer", kwargs))

    async def edit_original_response(**kwargs: object) -> None:
        events.append(("edit", kwargs))

    async def send_followup(**kwargs: object) -> None:
        events.append(("followup", kwargs))

    confirmed = ConfirmedPreviewData.model_validate(
        {
            "publicId": "abcdefgh",
            "participantCount": 6,
            "roster": [f"Player {index}" for index in range(6)],
            "expiresAt": "2026-07-18T18:00:00.000Z",
            "draftUrl": "https://pickl.test/d/abcdefgh",
            "alreadyActive": False,
        }
    )
    api = SimpleNamespace(confirm_inhouse_preview=AsyncMock(return_value=confirmed))
    interaction = SimpleNamespace(
        id=300,
        guild_id=100,
        user=SimpleNamespace(id=200),
        client=SimpleNamespace(api=api),
        response=SimpleNamespace(defer=defer),
        followup=SimpleNamespace(send=send_followup),
        edit_original_response=edit_original_response,
    )

    await InhouseActionButton("confirm", "abcdefgh").callback(
        cast(discord.Interaction, interaction)
    )

    assert [event[0] for event in events] == ["defer", "edit", "followup", "edit"]
    assert events[1][1]["content"] == "Publishing in-house draft..."
    public_post = events[2][1]
    assert public_post["ephemeral"] is False
    assert public_post["view"].children[0].url == "https://pickl.test/d/abcdefgh"
    assert events[3][1]["content"] == "In-house draft posted."


@pytest.mark.asyncio
async def test_repeated_confirm_returns_the_existing_draft_link_privately() -> None:
    confirmed = ConfirmedPreviewData.model_validate(
        {
            "publicId": "abcdefgh",
            "participantCount": 6,
            "roster": [f"Player {index}" for index in range(6)],
            "expiresAt": "2026-07-18T18:00:00.000Z",
            "draftUrl": "https://pickl.test/d/abcdefgh",
            "alreadyActive": True,
        }
    )
    edit_original_response = AsyncMock()
    api = SimpleNamespace(confirm_inhouse_preview=AsyncMock(return_value=confirmed))
    interaction = SimpleNamespace(
        id=300,
        guild_id=100,
        user=SimpleNamespace(id=200),
        client=SimpleNamespace(api=api),
        response=SimpleNamespace(defer=AsyncMock()),
        followup=SimpleNamespace(send=AsyncMock()),
        edit_original_response=edit_original_response,
    )

    await InhouseActionButton("confirm", "abcdefgh").callback(
        cast(discord.Interaction, interaction)
    )

    interaction.followup.send.assert_not_awaited()
    response = edit_original_response.await_args.kwargs
    assert response["content"] == "This in-house was already confirmed."
    assert response["view"].children[0].url == "https://pickl.test/d/abcdefgh"
