from __future__ import annotations

import re
from typing import TYPE_CHECKING, cast

import discord

from pickl_bot.api.client import PicklApiError
from pickl_bot.api.models import ConfirmedPreviewData, PreviewData
from pickl_bot.responses import interaction_context, respond_private_error, safe_discord_text

if TYPE_CHECKING:
    from pickl_bot.bot import PicklBot


def _preview_embed(preview: PreviewData) -> discord.Embed:
    roster = "\n".join(
        f"{index}. {safe_discord_text(name, limit=80)}"
        for index, name in enumerate(preview.roster, start=1)
    )
    embed = discord.Embed(
        title="Confirm in-house roster",
        description=f"{preview.participant_count} players are ready for the draft.",
        colour=0x6101FF,
    )
    embed.add_field(name="Roster", value=roster[:1024], inline=False)
    return embed


def _confirmed_embed(preview: ConfirmedPreviewData) -> discord.Embed:
    roster = "\n".join(safe_discord_text(name, limit=80) for name in preview.roster)
    embed = discord.Embed(
        title="In-house draft ready",
        description=(
            f"{preview.participant_count} players are ready. "
            "Open the roster and make your own teams."
        ),
        colour=0x6101FF,
    )
    embed.add_field(name="Roster", value=roster[:1024], inline=False)
    return embed


def _draft_link_view(draft_url: str) -> discord.ui.View:
    view = discord.ui.View(timeout=None)
    view.add_item(discord.ui.Button(label="Open draft", url=draft_url))
    return view


class InhouseActionButton(
    discord.ui.DynamicItem[discord.ui.Button[discord.ui.View]],
    template=r"inhouse:(?P<action>confirm|cancel):(?P<public_id>[A-Za-z0-9_-]{8,32})",
):
    def __init__(self, action: str, public_id: str) -> None:
        self.action = action
        self.public_id = public_id
        super().__init__(
            discord.ui.Button(
                style=(
                    discord.ButtonStyle.success
                    if action == "confirm"
                    else discord.ButtonStyle.secondary
                ),
                label="Confirm" if action == "confirm" else "Cancel",
                custom_id=f"inhouse:{action}:{public_id}",
            )
        )

    @classmethod
    async def from_custom_id(
        cls,
        interaction: discord.Interaction,
        item: discord.ui.Item[discord.ui.View],
        match: re.Match[str],
    ) -> InhouseActionButton:
        del interaction, item
        return cls(match.group("action"), match.group("public_id"))

    async def callback(self, interaction: discord.Interaction) -> None:
        bot = cast("PicklBot", interaction.client)
        try:
            payload = interaction_context(interaction)
        except PicklApiError as error:
            await respond_private_error(interaction, error)
            return
        await interaction.response.defer(ephemeral=True, thinking=True)
        try:
            if self.action == "cancel":
                dismissed = await bot.api.dismiss_inhouse_preview(self.public_id, payload)
                message = (
                    "This in-house was already confirmed."
                    if dismissed.state == "active"
                    else "In-house creation canceled."
                )
                await interaction.edit_original_response(content=message, embed=None, view=None)
                return

            confirmed = await bot.api.confirm_inhouse_preview(self.public_id, payload)
            if confirmed.already_active:
                await interaction.edit_original_response(
                    content="This in-house was already confirmed.",
                    embed=None,
                    view=_draft_link_view(confirmed.draft_url),
                )
                return
            await interaction.edit_original_response(
                content="Publishing in-house draft...", embed=None, view=None
            )
            try:
                await interaction.followup.send(
                    embed=_confirmed_embed(confirmed),
                    view=_draft_link_view(confirmed.draft_url),
                    ephemeral=False,
                    allowed_mentions=discord.AllowedMentions.none(),
                )
            except discord.HTTPException:
                await interaction.edit_original_response(
                    content=(
                        "The draft was created, but I couldn't post it publicly. "
                        "Open the existing draft below."
                    ),
                    embed=None,
                    view=_draft_link_view(confirmed.draft_url),
                )
                return
            await interaction.edit_original_response(
                content="In-house draft posted.", embed=None, view=None
            )
        except PicklApiError as error:
            await respond_private_error(interaction, error)


class InhousePreviewView(discord.ui.View):
    def __init__(self, public_id: str) -> None:
        super().__init__(timeout=None)
        self.add_item(InhouseActionButton("confirm", public_id))
        self.add_item(InhouseActionButton("cancel", public_id))


class InhouseLobbyModal(discord.ui.Modal, title="Create an in-house"):
    lobby = discord.ui.TextInput[discord.ui.Modal](
        label="Lobby players",
        placeholder="Paste joined-lobby messages or one player per line",
        style=discord.TextStyle.paragraph,
        min_length=3,
        max_length=4_000,
        required=True,
    )

    async def on_submit(self, interaction: discord.Interaction) -> None:
        bot = cast("PicklBot", interaction.client)
        await interaction.response.defer(ephemeral=True, thinking=True)
        try:
            payload = interaction_context(interaction)
            payload.update(
                {
                    "lobby": str(self.lobby.value),
                    "actorName": interaction.user.display_name,
                }
            )
            preview = await bot.api.create_inhouse_preview(payload)
            await interaction.edit_original_response(
                content=None,
                embed=_preview_embed(preview),
                view=InhousePreviewView(preview.public_id),
            )
        except PicklApiError as error:
            await respond_private_error(interaction, error)
