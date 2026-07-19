from __future__ import annotations

from typing import TYPE_CHECKING, cast

import discord
from discord import app_commands
from discord.ext import commands

from pickl_bot.api.client import PicklApiError
from pickl_bot.responses import interaction_context, respond_private_error
from pickl_bot.ui.inhouse import InhouseLobbyModal

if TYPE_CHECKING:
    from pickl_bot.bot import PicklBot


class InhouseCog(commands.Cog):
    inhouse = app_commands.Group(
        name="inhouse",
        description="Create an in-house draft",
        guild_only=True,
    )

    def __init__(self, bot: PicklBot) -> None:
        self.bot = bot

    @inhouse.command(name="create", description="Paste a lobby and create a shared draft")
    async def create(self, interaction: discord.Interaction) -> None:
        try:
            await self.bot.api.check_inhouse_access(interaction_context(interaction))
        except PicklApiError as error:
            await respond_private_error(interaction, error)
            return
        await interaction.response.send_modal(InhouseLobbyModal())


async def setup(bot: commands.Bot) -> None:
    await bot.add_cog(InhouseCog(cast("PicklBot", bot)))
