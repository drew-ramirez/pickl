from __future__ import annotations

from typing import TYPE_CHECKING, cast

import discord
from discord import app_commands
from discord.ext import commands

from pickl_bot.api.client import PicklApiError
from pickl_bot.api.models import ProfileData
from pickl_bot.responses import (
    interaction_context,
    respond_private_error,
    safe_discord_text,
)

if TYPE_CHECKING:
    from pickl_bot.bot import PicklBot


def profile_embed(profile: ProfileData) -> discord.Embed:
    embed = discord.Embed(
        title=safe_discord_text(profile.display_name, limit=256),
        description=f"[Open scoped dashboard]({profile.dashboard_url})",
        colour=0x6101FF,
    )
    fields = [
        ("Games", str(profile.stats.games)),
        ("Record", f"{profile.stats.wins}-{profile.stats.losses}"),
        ("Win rate", profile.stats.win_rate),
        ("KDA", profile.stats.kda),
        ("DPM", profile.stats.damage_per_min),
        ("GPM", profile.stats.gold_per_min),
        ("CS/min", profile.stats.cs_per_min),
        ("Vision", profile.stats.vision_score_per_game),
        ("Signature champion", profile.stats.signature_champion),
    ]
    if profile.rank:
        fields.append(("Rank", profile.rank))
    if profile.roles:
        fields.append(("Roles", " / ".join(profile.roles)))
    for name, value in fields:
        embed.add_field(name=name, value=safe_discord_text(value), inline=True)
    return embed


class ProfileCog(commands.Cog):
    def __init__(self, bot: PicklBot) -> None:
        self.bot = bot

    @app_commands.command(name="profile", description="Post collection-scoped player stats")
    @app_commands.guild_only()
    @app_commands.describe(
        player="Player Riot ID or exact alias",
        scope="Game scope (defaults to all collection games)",
    )
    async def profile(
        self,
        interaction: discord.Interaction,
        player: str,
        scope: str = "all",
    ) -> None:
        await interaction.response.defer(ephemeral=True, thinking=True)
        try:
            payload = interaction_context(interaction)
            payload.update({"player": player, "scope": scope or "all"})
            result = await self.bot.api.profile(payload)
            await interaction.followup.send(
                embed=profile_embed(result),
                ephemeral=False,
                allowed_mentions=discord.AllowedMentions.none(),
            )
            await interaction.edit_original_response(content="Profile posted.")
        except PicklApiError as error:
            await respond_private_error(interaction, error)
        except discord.HTTPException:
            await respond_private_error(interaction, "Discord could not post that profile.")

    async def _autocomplete(
        self,
        interaction: discord.Interaction,
        *,
        focused: str,
        query: str,
    ) -> list[app_commands.Choice[str]]:
        try:
            payload = interaction_context(interaction)
            payload.update({"focused": focused, "query": query})
            result = await self.bot.api.profile_options(payload)
        except PicklApiError:
            return []
        return [
            app_commands.Choice(name=choice.name, value=choice.value)
            for choice in result.choices[:25]
        ]

    @profile.autocomplete("player")
    async def player_autocomplete(
        self, interaction: discord.Interaction, current: str
    ) -> list[app_commands.Choice[str]]:
        return await self._autocomplete(
            interaction,
            focused="player",
            query=current,
        )

    @profile.autocomplete("scope")
    async def scope_autocomplete(
        self, interaction: discord.Interaction, current: str
    ) -> list[app_commands.Choice[str]]:
        return await self._autocomplete(
            interaction,
            focused="scope",
            query=current,
        )


async def setup(bot: commands.Bot) -> None:
    await bot.add_cog(ProfileCog(cast("PicklBot", bot)))
