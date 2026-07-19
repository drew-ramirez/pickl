from __future__ import annotations

import re

import discord

from pickl_bot.api.client import PicklApiError

_CONTROL_CHARACTERS = re.compile(r"[\x00-\x09\x0b-\x1f\x7f]")
_MARKDOWN_CHARACTERS = re.compile(r"([\\`*_{}\[\]()#+.!|>~\-])")

_ERROR_MESSAGES = {
    "guild_not_bound": "This server is not connected to PickL. Run `/pickl setup` first.",
    "collection_manager_required": "Collection manager permissions are required.",
    "invalid_lobby": "That lobby could not be imported. Check the player list and try again.",
    "riot_unavailable": "Riot lookup is temporarily unavailable. Try again shortly.",
    "player_not_found": "That player was not found. Choose an exact autocomplete option.",
    "player_ambiguous": "That name matches multiple players. Choose an exact autocomplete option.",
    "preview_expired": "That in-house preview expired or is no longer available.",
    "service_unavailable": "PickL is temporarily unavailable. Try again shortly.",
}


def safe_discord_text(value: object, *, limit: int = 1_024) -> str:
    cleaned = _CONTROL_CHARACTERS.sub("", str(value)).strip()
    escaped = _MARKDOWN_CHARACTERS.sub(r"\\\1", cleaned)
    return escaped.replace("@", "@\u200b")[:limit]


def friendly_error(error: PicklApiError) -> str:
    return _ERROR_MESSAGES.get(error.code, "The request could not be completed.")


async def respond_private_error(
    interaction: discord.Interaction, error: PicklApiError | str
) -> None:
    message = friendly_error(error) if isinstance(error, PicklApiError) else error
    if interaction.response.is_done():
        try:
            await interaction.edit_original_response(content=message, embed=None, view=None)
        except discord.HTTPException:
            await interaction.followup.send(
                message,
                ephemeral=True,
                allowed_mentions=discord.AllowedMentions.none(),
            )
    else:
        await interaction.response.send_message(
            message,
            ephemeral=True,
            allowed_mentions=discord.AllowedMentions.none(),
        )


def interaction_context(interaction: discord.Interaction) -> dict[str, str]:
    if interaction.guild_id is None:
        raise PicklApiError("invalid_request", "This command must be used in a server.")
    return {
        "guildId": str(interaction.guild_id),
        "discordUserId": str(interaction.user.id),
        "interactionId": str(interaction.id),
    }
