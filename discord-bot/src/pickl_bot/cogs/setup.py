from __future__ import annotations

from typing import TYPE_CHECKING, cast

import discord
from discord import app_commands
from discord.ext import commands

from pickl_bot.api.client import PicklApiError
from pickl_bot.responses import interaction_context, respond_private_error

if TYPE_CHECKING:
    from pickl_bot.bot import PicklBot


def has_manage_guild_permission(permission_value: int) -> bool:
    return bool(permission_value & (1 << 5))


def can_manage_guild(interaction: discord.Interaction) -> bool:
    return interaction.guild_id is not None and has_manage_guild_permission(
        interaction.permissions.value
    )


class SetupCog(commands.Cog):
    pickl = app_commands.Group(
        name="pickl",
        description="Configure PickL for this server",
        guild_only=True,
        default_permissions=discord.Permissions(manage_guild=True),
    )

    def __init__(self, bot: PicklBot) -> None:
        self.bot = bot

    @pickl.command(name="setup", description="Connect this server to a PickL collection")
    async def setup(self, interaction: discord.Interaction) -> None:
        if interaction.guild_id is None:
            await respond_private_error(interaction, "Use this command inside a Discord server.")
            return
        if not can_manage_guild(interaction):
            await respond_private_error(
                interaction, "Discord Manage Server permission is required."
            )
            return
        try:
            payload = interaction_context(interaction)
            payload["permissions"] = str(interaction.permissions.value)
            result = await self.bot.api.create_setup_link(payload)
        except PicklApiError as error:
            await respond_private_error(interaction, error)
            return

        view = discord.ui.View(timeout=600)
        view.add_item(discord.ui.Button(label="Finish setup", url=result.setup_url))
        await interaction.response.send_message(
            "Choose the PickL collection to connect to this server.",
            ephemeral=True,
            view=view,
            allowed_mentions=discord.AllowedMentions.none(),
        )


async def setup(bot: commands.Bot) -> None:
    await bot.add_cog(SetupCog(cast("PicklBot", bot)))
